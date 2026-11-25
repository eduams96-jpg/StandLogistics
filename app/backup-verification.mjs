import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
export function verifyBackupDirectory(dir, { hashFiles = true } = {}) {
  const file = path.join(dir, 'stand-logistics.db'),
    files = path.join(dir, 'files'),
    issues = [];
  let db;
  try {
    if (!fs.existsSync(file)) throw Error('Base de dados em falta');
    db = new DatabaseSync(path.toNamespacedPath(file), { readOnly: true });
    const integrity = db
      .prepare('PRAGMA integrity_check')
      .all()
      .map((x) => Object.values(x)[0]);
    if (!integrity.every((x) => String(x).toLowerCase() === 'ok'))
      issues.push({ kind: 'sqlite_integrity', message: integrity.join(', ') });
    const rows = db.prepare('SELECT * FROM attachments').all();
    for (const a of rows) {
      const full = path.resolve(files, a.relative_path);
      if (!full.startsWith(path.resolve(files) + path.sep)) {
        issues.push({ kind: 'invalid_path', id: a.id, message: 'Caminho de anexo inválido' });
        continue;
      }
      if (!fs.existsSync(full)) {
        issues.push({ kind: 'missing_file', id: a.id, message: 'Ficheiro em falta: ' + a.file_name });
        continue;
      }
      if (fs.statSync(full).size !== Number(a.size))
        issues.push({ kind: 'size_mismatch', id: a.id, message: 'Tamanho diferente: ' + a.file_name });
      if (hashFiles && a.sha256) {
        const h = createHash('sha256'),
          fd = fs.openSync(full, 'r'),
          buffer = Buffer.allocUnsafe(1024 * 1024);
        try {
          let n;
          while ((n = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) h.update(buffer.subarray(0, n));
        } finally {
          fs.closeSync(fd);
        }
        if (h.digest('hex') !== a.sha256)
          issues.push({ kind: 'hash_mismatch', id: a.id, message: 'SHA-256 diferente: ' + a.file_name });
      }
    }
    return {
      ok: issues.length === 0,
      issues,
      integrity,
      attachments: rows.length,
      checkedAt: new Date().toISOString(),
      hashFiles,
    };
  } catch (e) {
    return {
      ok: false,
      issues: [{ kind: 'open_failed', message: e.message }],
      checkedAt: new Date().toISOString(),
      hashFiles,
    };
  } finally {
    try {
      db?.close();
    } catch {}
  }
}

// Igual a verifyBackupDirectory, mas lê os anexos por streams e cede o ciclo de eventos entre ficheiros:
// usada pelos backups automáticos, que correm com a aplicação aberta.
export async function verifyBackupDirectoryAsync(dir, { hashFiles = true } = {}) {
  const file = path.join(dir, 'stand-logistics.db'),
    files = path.join(dir, 'files'),
    issues = [];
  let db, integrity, rows;
  try {
    if (!fs.existsSync(file)) throw Error('Base de dados em falta');
    db = new DatabaseSync(path.toNamespacedPath(file), { readOnly: true });
    integrity = db
      .prepare('PRAGMA integrity_check')
      .all()
      .map((x) => Object.values(x)[0]);
    rows = db.prepare('SELECT id,file_name,relative_path,size,sha256 FROM attachments').all();
  } catch (e) {
    return {
      ok: false,
      issues: [{ kind: 'open_failed', message: e.message }],
      checkedAt: new Date().toISOString(),
      hashFiles,
    };
  } finally {
    try {
      db?.close();
    } catch {}
  }
  if (!integrity.every((x) => String(x).toLowerCase() === 'ok'))
    issues.push({ kind: 'sqlite_integrity', message: integrity.join(', ') });
  for (const a of rows) {
    const full = path.resolve(files, a.relative_path);
    if (!full.startsWith(path.resolve(files) + path.sep)) {
      issues.push({ kind: 'invalid_path', id: a.id, message: 'Caminho de anexo inválido' });
      continue;
    }
    let st;
    try {
      st = await fsp.stat(full);
    } catch {
      issues.push({ kind: 'missing_file', id: a.id, message: 'Ficheiro em falta: ' + a.file_name });
      continue;
    }
    if (st.size !== Number(a.size))
      issues.push({ kind: 'size_mismatch', id: a.id, message: 'Tamanho diferente: ' + a.file_name });
    if (hashFiles && a.sha256) {
      const h = createHash('sha256');
      for await (const chunk of fs.createReadStream(full, { highWaterMark: 1024 * 1024 })) h.update(chunk);
      if (h.digest('hex') !== a.sha256)
        issues.push({ kind: 'hash_mismatch', id: a.id, message: 'SHA-256 diferente: ' + a.file_name });
    }
  }
  return {
    ok: issues.length === 0,
    issues,
    integrity,
    attachments: rows.length,
    checkedAt: new Date().toISOString(),
    hashFiles,
  };
}
