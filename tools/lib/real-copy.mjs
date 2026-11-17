// Cópia da base real numa pasta temporária e administrador temporário só na cópia.
// Usado pelas ferramentas que leem dados reais (verify-real-migration, compare-money): a base real
// nunca é aberta para escrita; a cópia é apagada pelo chamador (fs.rmSync(work)).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync, backup } from 'node:sqlite';
import { hashPassword } from '../../app/security.mjs';
import { DB_FILE } from './real-data-dir.mjs';

/** Copia `dataDir/stand-logistics.db` para `<tmp>/<prefixo>XXXX/data/`. */
export async function copyRealDb(dataDir, prefix) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const copyDir = path.join(work, 'data');
  const copy = path.join(copyDir, DB_FILE);
  fs.mkdirSync(copyDir, { recursive: true });
  // backup() lê através do SQLite: inclui as escritas que ainda estão no WAL do programa aberto.
  const source = new DatabaseSync(path.toNamespacedPath(path.join(dataDir, DB_FILE)), { readOnly: true });
  await backup(source, path.toNamespacedPath(copy));
  source.close();
  return { work, copyDir, copy };
}

/** Cria um administrador temporário na cópia, para abrir as feiras pela mesma API da ficha. */
export function addTempAdmin(copy) {
  const admin = { id: `usr_verif_${crypto.randomUUID()}`, email: `verificacao-${Date.now()}@stand.local` };
  admin.password = crypto.randomBytes(18).toString('base64url');
  const db = new DatabaseSync(path.toNamespacedPath(copy));
  const t = new Date().toISOString();
  db.prepare(
    'INSERT INTO users(id,email,display_name,role,password_hash,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
  ).run(admin.id, admin.email, 'Verificação', 'admin', hashPassword(admin.password), t, t);
  db.close();
  return admin;
}

/** Retira da cópia o administrador temporário e as sessões dele (com o servidor já parado). */
export function removeTempAdmin(copy, admin) {
  const db = new DatabaseSync(path.toNamespacedPath(copy));
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(admin.id);
  db.prepare('DELETE FROM users WHERE id=?').run(admin.id);
  db.close();
}

/** Entra na API com o administrador temporário; devolve o token. */
export async function loginTempAdmin(apiUrl, admin) {
  const login = await fetch(`${apiUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: admin.email, password: admin.password }),
  });
  const { token } = await login.json();
  if (!token) throw Error(`Login de verificação recusado (${login.status})`);
  return token;
}
