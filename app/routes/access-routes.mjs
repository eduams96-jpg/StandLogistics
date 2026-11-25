import { db, now, searchRecords, getRecord, upsertRecord, audit, atomicMutation } from '../db.mjs';
import { verifyPassword, hashPassword, newToken, tokenHash, newId } from '../security.mjs';
import { APP_VERSION_TAG } from '../version.mjs';

export async function handleAccessRoutes(ctx, { req, res, url, p, method }) {
  const {
    DESKTOP_MODE,
    loopback,
    jsonRes,
    bad,
    readJson,
    bearer,
    auth,
    requireAdmin,
    publicUser,
    loginGate,
    loginFailed,
    loginSucceeded,
    desktopLocalUser,
    issueSession,
    localUrls,
  } = ctx;
  if (p === '/api/health' && method === 'GET') {
    const cfg = getRecord('app_config', 'main');
    // Sem sessão e vindo da rede: só o mínimo para o cliente saber que o servidor responde.
    if (!loopback(req))
      return jsonRes(res, 200, { ok: true, version: APP_VERSION_TAG, authMode: 'login', time: now() });
    return jsonRes(res, 200, {
      ok: true,
      pid: process.pid,
      version: APP_VERSION_TAG,
      desktop: DESKTOP_MODE,
      authMode: DESKTOP_MODE ? 'desktop-local' : 'login',
      database: 'sqlite',
      storage: 'local-files',
      time: now(),
      network: localUrls(),
      bootstrapRequired: DESKTOP_MODE
        ? !cfg?.companyName
        : Number(db.prepare('SELECT count(*) n FROM users WHERE active=1').get().n || 0) === 0,
    });
  }
  if (p === '/api/auth/desktop' && method === 'POST') {
    if (!DESKTOP_MODE) return bad(res, 404, 'not_found');
    if (!loopback(req) || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
      return bad(res, 403, 'local_only');
    if (req.headers.origin && req.headers.origin !== url.origin)
      return bad(res, 403, 'local_origin_required');
    const row = desktopLocalUser();
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(row.id);
    const session = issueSession(row, { days: 3650 });
    return jsonRes(res, 200, {
      ok: true,
      token: session.token,
      expiresAt: session.expires,
      user: { ...publicUser(row), localMode: true },
      authMode: 'desktop-local',
    });
  }
  if (p === '/api/search' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    const q = String(url.searchParams.get('q') || '').trim(),
      limit = Number(url.searchParams.get('limit') || 60);
    if (q.length < 2) return jsonRes(res, 200, { ok: true, items: [] });
    const types = String(url.searchParams.get('types') || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    try {
      return jsonRes(res, 200, { ok: true, items: searchRecords(q, { types, limit }) });
    } catch (e) {
      return bad(res, 500, 'search_failed', { message: e.message });
    }
  }
  if (p === '/api/bootstrap/status' && method === 'GET') {
    const users = Number(db.prepare('SELECT count(*) n FROM users WHERE active=1').get().n || 0),
      cfg = getRecord('app_config', 'main');
    return jsonRes(res, 200, {
      ok: true,
      requiresSetup: DESKTOP_MODE ? !cfg?.companyName : users === 0,
      hasCompany: !!cfg?.companyName,
      version: APP_VERSION_TAG,
      authMode: DESKTOP_MODE ? 'desktop-local' : 'login',
    });
  }
  if (p === '/api/bootstrap/complete' && method === 'POST') {
    if (!loopback(req)) return bad(res, 403, 'local_only');
    if (Number(db.prepare('SELECT count(*) n FROM users').get().n || 0) !== 0)
      return bad(res, 409, 'bootstrap_already_completed');
    const b = await readJson(req),
      displayName = String(b.displayName || '').trim(),
      email = String(b.email || '')
        .trim()
        .toLowerCase(),
      password = String(b.password || ''),
      companyName = String(b.companyName || '').trim();
    if (!displayName || !email || !companyName) return bad(res, 400, 'bootstrap_fields_required');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad(res, 400, 'email_invalid');
    if (password.length < 10) return bad(res, 400, 'password_too_short');
    const id = newId('usr'),
      t = now(),
      country = String(b.country || 'Portugal'),
      currency = ['EUR', 'GBP', 'USD'].includes(String(b.currency)) ? String(b.currency) : 'EUR',
      startYear = Math.min(2100, Math.max(2020, Number(b.startYear) || new Date().getFullYear()));
    db.exec('BEGIN IMMEDIATE');
    try {
      if (Number(db.prepare('SELECT count(*) n FROM users').get().n || 0) !== 0)
        throw new Error('bootstrap_already_completed');
      db.prepare(
        'INSERT INTO users(id,email,display_name,role,password_hash,active,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',
      ).run(id, email, displayName, 'admin', hashPassword(password), 1, t, t);
      upsertRecord(
        'app_config',
        {
          id: 'main',
          companyName,
          defaultInternalCompany: String(b.defaultInternalCompany || companyName).trim() || companyName,
          country,
          currency,
          startYear,
          notes: String(b.notes || '').trim(),
          onboardingCompleted: false,
          bootstrapCompletedAt: t,
        },
        id,
        'bootstrap',
      );
      audit(id, 'system', 'bootstrap', 'first_run_setup', null, {
        displayName,
        email,
        companyName,
        country,
        currency,
        startYear,
      });
      db.exec('COMMIT');
    } catch (e) {
      try {
        db.exec('ROLLBACK');
      } catch {}
      return bad(
        res,
        e.message === 'bootstrap_already_completed' ? 409 : 500,
        e.message === 'bootstrap_already_completed' ? e.message : 'bootstrap_failed',
      );
    }
    const token = newToken(),
      sid = newId('ses'),
      expires = new Date(Date.now() + 14 * 864e5).toISOString();
    db.prepare(
      'INSERT INTO sessions(id,user_id,token_hash,expires_at,created_at,last_seen_at) VALUES(?,?,?,?,?,?)',
    ).run(sid, id, tokenHash(token), expires, t, t);
    return jsonRes(res, 201, {
      ok: true,
      token,
      user: { id, email, displayName, role: 'admin' },
      next: 'setup',
    });
  }
  if (p === '/api/auth/login' && method === 'POST') {
    const b = await readJson(req),
      email = String(b.email || ''),
      gate = loginGate(req, email);
    if (!gate.ok) {
      res.setHeader('Retry-After', String(gate.retryAfter));
      return bad(res, 429, 'too_many_login_attempts');
    }
    const row = db.prepare('SELECT * FROM users WHERE lower(email)=lower(?) AND active=1').get(email);
    if (!row || !verifyPassword(String(b.password || ''), row.password_hash)) {
      loginFailed(gate.key);
      return bad(res, 401, 'invalid_credentials');
    }
    loginSucceeded(gate.key);
    const token = newToken(),
      id = newId('ses'),
      t = now(),
      expires = new Date(Date.now() + 14 * 864e5).toISOString();
    db.prepare(
      'INSERT INTO sessions(id,user_id,token_hash,expires_at,created_at,last_seen_at) VALUES(?,?,?,?,?,?)',
    ).run(id, row.id, tokenHash(token), expires, t, t);
    return jsonRes(res, 200, {
      ok: true,
      token,
      user: { id: row.id, email: row.email, displayName: row.display_name, role: row.role },
    });
  }
  if (p === '/api/auth/me' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, { ok: true, user: u });
  }
  if (p === '/api/auth/logout' && method === 'POST') {
    const tok = bearer(req),
      u = auth(req, res);
    if (!u) return;
    db.prepare('DELETE FROM sessions WHERE token_hash=?').run(tokenHash(tok));
    return jsonRes(res, 200, { ok: true });
  }
  if (p === '/api/auth/password' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    const b = await readJson(req),
      row = db.prepare('SELECT password_hash FROM users WHERE id=?').get(u.id);
    if (!verifyPassword(String(b.current || ''), row.password_hash))
      return bad(res, 400, 'current_password_invalid');
    if (String(b.next || '').length < 10) return bad(res, 400, 'password_too_short');
    atomicMutation(() => {
      db.prepare('UPDATE users SET password_hash=?,updated_at=? WHERE id=?').run(
        hashPassword(String(b.next)),
        now(),
        u.id,
      );
      audit(u.id, 'user', u.id, 'change_password', null, { changed: true });
    }, 'change_password');
    return jsonRes(res, 200, { ok: true });
  }
  if (p === '/api/users' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    const items = db
      .prepare(
        'SELECT id,email,display_name,role,active,created_at,updated_at FROM users ORDER BY active DESC,display_name',
      )
      .all()
      .map(publicUser);
    return jsonRes(res, 200, { ok: true, items });
  }
  if (p === '/api/users' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    const b = await readJson(req),
      email = String(b.email || '').trim(),
      display = String(b.displayName || b.display_name || '').trim(),
      role = ['admin', 'editor', 'viewer'].includes(String(b.role)) ? String(b.role) : 'viewer',
      password = String(b.password || '');
    if (!email || !display) return bad(res, 400, 'email_and_name_required');
    if (password.length < 10) return bad(res, 400, 'password_too_short');
    if (db.prepare('SELECT 1 FROM users WHERE lower(email)=lower(?)').get(email))
      return bad(res, 409, 'email_exists');
    const id = newId('usr'),
      ts = now();
    let item;
    atomicMutation(() => {
      db.prepare(
        'INSERT INTO users(id,email,display_name,role,password_hash,active,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',
      ).run(id, email, display, role, hashPassword(password), 1, ts, ts);
      item = publicUser(
        db
          .prepare('SELECT id,email,display_name,role,active,created_at,updated_at FROM users WHERE id=?')
          .get(id),
      );
      audit(u.id, 'user', id, 'create_user', null, item);
    }, 'create_user');
    return jsonRes(res, 201, { ok: true, item });
  }
  let um = p.match(/^\/api\/users\/([^/]+)$/);
  if (um && method === 'PATCH') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    const id = decodeURIComponent(um[1]),
      old = db.prepare('SELECT * FROM users WHERE id=?').get(id);
    if (!old) return bad(res, 404, 'not_found');
    const b = await readJson(req),
      email = String(b.email ?? old.email).trim(),
      display = String(b.displayName ?? b.display_name ?? old.display_name).trim(),
      role = ['admin', 'editor', 'viewer'].includes(String(b.role ?? old.role))
        ? String(b.role ?? old.role)
        : old.role,
      active = b.active === undefined ? old.active : b.active ? 1 : 0;
    if (id === u.id && !active) return bad(res, 400, 'cannot_disable_current_user');
    if (b.password && String(b.password).length < 10) return bad(res, 400, 'password_too_short');
    let item;
    atomicMutation(() => {
      db.prepare('UPDATE users SET email=?,display_name=?,role=?,active=?,updated_at=? WHERE id=?').run(
        email,
        display,
        role,
        active,
        now(),
        id,
      );
      if (b.password)
        db.prepare('UPDATE users SET password_hash=?,updated_at=? WHERE id=?').run(
          hashPassword(String(b.password)),
          now(),
          id,
        );
      item = publicUser(
        db
          .prepare('SELECT id,email,display_name,role,active,created_at,updated_at FROM users WHERE id=?')
          .get(id),
      );
      audit(u.id, 'user', id, 'update_user', publicUser(old), item);
    }, 'update_user');
    return jsonRes(res, 200, { ok: true, item });
  }
  return false;
}
