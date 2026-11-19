import { db, parse, audit, backupNow } from '../db.mjs';
import { previewMigration, importMigration, auditMigration } from '../migration.mjs';
import {
  syncAutomationEvents,
  automationEvents,
  automationSummary,
  automationRules,
  saveAutomationRules,
  actOnAutomationEvent,
} from '../automations.mjs';
import { smtpStatus, sendMail, saveSmtpConfig } from '../smtp.mjs';

export async function handleAutomationRoutes(ctx, { req, res, url, p, method }) {
  const {
    send,
    jsonRes,
    bad,
    readJson,
    auth,
    requireWrite,
    requireAdmin,
    maybeSendAutomationDigest,
    weeklyContent,
    maybeSendWeeklySummary,
  } = ctx;
  if (p === '/api/automations/digest-retry' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    const rules = automationRules();
    if (rules.lastDigestStatus === 'sending') return bad(res, 409, 'digest_in_progress');
    saveAutomationRules(
      { lastDigestStatus: 'retry_requested', nextDigestRetryAt: '', lastDigestError: '' },
      u.id,
    );
    return jsonRes(res, 200, await maybeSendAutomationDigest());
  }
  if (p === '/api/automations/weekly-preview' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, { ok: true, ...weeklyContent() });
  }
  if (p === '/api/automations/weekly-send' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    return jsonRes(res, 200, await maybeSendWeeklySummary({ force: true }));
  }
  if (p === '/api/automations/status' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, {
      ok: true,
      summary: automationSummary(),
      rules: automationRules(),
      smtp: smtpStatus(),
    });
  }
  if (p === '/api/automations/events' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, {
      ok: true,
      items: automationEvents({ status: url.searchParams.get('status') || 'all' }),
    });
  }
  if (p === '/api/automations/evaluate' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    try {
      return jsonRes(res, 200, syncAutomationEvents(u.id));
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/automations/rules' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, { ok: true, item: automationRules() });
  }
  if (p === '/api/automations/rules' && method === 'PUT') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    try {
      return jsonRes(res, 200, { ok: true, item: saveAutomationRules(await readJson(req), u.id) });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  let am = p.match(/^\/api\/automations\/events\/([^/]+)\/action$/);
  if (am && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    const b = await readJson(req);
    try {
      return jsonRes(res, 200, {
        ok: true,
        item: actOnAutomationEvent(decodeURIComponent(am[1]), String(b.action || ''), u.id, {
          until: b.until || '',
        }),
      });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/email/status' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, { ok: true, ...smtpStatus() });
  }
  if (p === '/api/email/config' && method === 'PUT') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    try {
      const item = saveSmtpConfig(await readJson(req));
      audit(u.id, 'system', 'smtp', 'configure_smtp', null, {
        host: item.host,
        port: item.port,
        user: item.user,
        from: item.from,
        secure: item.secure,
      });
      return jsonRes(res, 200, { ok: true, ...item });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/email/send' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    const b = await readJson(req);
    try {
      const r = await sendMail({ to: b.to, cc: b.cc, subject: b.subject, text: b.text, replyTo: b.replyTo });
      audit(u.id, 'email', String(b.to || ''), 'send_email', null, {
        to: b.to,
        subject: b.subject,
        sentAt: r.sentAt,
      });
      return jsonRes(res, 200, r);
    } catch (e) {
      audit(u.id, 'email', String(b.to || ''), 'send_email_failed', null, {
        to: b.to,
        subject: b.subject,
        error: e.message,
        deliveryUncertain: !!e.deliveryUncertain,
      });
      return bad(res, 400, e.deliveryUncertain ? 'smtp_delivery_uncertain' : e.message);
    }
  }
  if (p === '/api/migration/preview' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    try {
      return jsonRes(res, 200, previewMigration(await readJson(req)));
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/migration/audit' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    try {
      return jsonRes(res, 200, auditMigration(await readJson(req)));
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/migration/import' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    try {
      await backupNow('pre-migration');
      const body = await readJson(req),
        result = importMigration(body, u.id),
        auditResult = auditMigration(body);
      await backupNow(auditResult.ok ? 'post-migration-verified' : 'post-migration-attention');
      return jsonRes(res, 200, { ...result, audit: auditResult });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/migration/runs' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, {
      ok: true,
      items: db
        .prepare('SELECT * FROM migration_runs ORDER BY created_at DESC LIMIT 30')
        .all()
        .map((x) => ({ ...x, counts: parse(x.counts, {}), errors: parse(x.errors, []) })),
    });
  }
  return false;
}
