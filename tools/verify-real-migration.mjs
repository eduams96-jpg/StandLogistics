// Verifica que as migrações do código atual não perdem dados reais.
//   node tools/verify-real-migration.mjs [--data <pasta de dados>]
// Copia a base real (com o WAL) para uma pasta temporária, aplica as migrações arrancando o servidor
// sobre a cópia, abre cada feira pela API da ficha e compara contagens, ids e totais de custos.
// O relatório (tests/CURRENT-REAL-MIGRATION.json) só tem contagens e totais. A cópia é apagada no fim.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync, backup } from 'node:sqlite';
import { spawnServer } from './lib/spawn-server.mjs';
import { snapshot, compare } from './lib/migration-snapshot.mjs';
import { hashPassword } from '../app/security.mjs';

const root = path.resolve(import.meta.dirname, '..');
const DB = 'stand-logistics.db';
const reportFile = path.join(root, 'tests', 'CURRENT-REAL-MIGRATION.json');

function findDataDir() {
  const i = process.argv.indexOf('--data');
  if (i > 0) return path.resolve(process.argv[i + 1]);
  if (process.env.STAND_DATA_DIR) return path.resolve(process.env.STAND_DATA_DIR);
  const installed = path.join(process.env.LOCALAPPDATA || '', 'Stand Logistics', 'data');
  if (process.env.LOCALAPPDATA && fs.existsSync(path.join(installed, DB))) return installed;
  return path.join(root, 'data');
}

const dataDir = findDataDir();
if (!fs.existsSync(path.join(dataDir, DB))) {
  console.log(`AVISO: base de dados real não encontrada — verificação saltada (${dataDir})`);
  process.exit(0);
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-migracao-'));
const copyDir = path.join(work, 'data');
const copy = path.join(copyDir, DB);
let server;
try {
  fs.mkdirSync(copyDir, { recursive: true });
  // backup() lê através do SQLite: inclui as escritas que ainda estão no WAL do programa aberto.
  const source = new DatabaseSync(path.toNamespacedPath(path.join(dataDir, DB)), { readOnly: true });
  await backup(source, path.toNamespacedPath(copy));
  source.close();
  const before = snapshot(copy);

  // Administrador temporário só na cópia, para abrir as feiras pela mesma API da ficha.
  const admin = { id: `usr_verif_${crypto.randomUUID()}`, email: `verificacao-${Date.now()}@stand.local` };
  admin.password = crypto.randomBytes(18).toString('base64url');
  const db = new DatabaseSync(path.toNamespacedPath(copy));
  const t = new Date().toISOString();
  db.prepare(
    'INSERT INTO users(id,email,display_name,role,password_hash,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
  ).run(admin.id, admin.email, 'Verificação', 'admin', hashPassword(admin.password), t, t);
  db.close();

  server = await spawnServer({
    dataDir: copyDir,
    env: { STAND_BACKUP_DIR: path.join(work, 'backups'), STAND_LOGIN_FILE: path.join(work, 'login.txt') },
  });
  const problems = [];
  const login = await fetch(`${server.apiUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: admin.email, password: admin.password }),
  });
  const { token } = await login.json();
  if (!token) throw Error(`Login de verificação recusado (${login.status})`);
  const fairIds = before.ids.filter((k) => k.startsWith('fair/')).map((k) => k.slice(5));
  for (const id of fairIds) {
    for (const p of [
      `/records/fair/${encodeURIComponent(id)}`,
      `/fairs/${encodeURIComponent(id)}/workspace`,
    ]) {
      const r = await fetch(server.apiUrl + p, { headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) problems.push(`Feira não abre: ${id} (${p.split('/')[1]} → ${r.status})`);
    }
  }
  await server.stop();
  server = null;

  const cleanup = new DatabaseSync(path.toNamespacedPath(copy));
  cleanup.prepare('DELETE FROM sessions WHERE user_id=?').run(admin.id);
  cleanup.prepare('DELETE FROM users WHERE id=?').run(admin.id);
  cleanup.close();

  const expectations = JSON.parse(
    fs.readFileSync(path.join(root, 'tools', 'migration-expectations.json'), 'utf8'),
  );
  const after = snapshot(copy);
  problems.push(...compare(before, after, expectations));
  const report = {
    checkedAt: new Date().toISOString(),
    ok: problems.length === 0,
    fairs: fairIds.length,
    counts: after.counts,
    rooms: after.rooms,
    passengers: after.passengers,
    attachments: after.attachments,
    problems,
  };
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
  console.log(
    report.ok
      ? `Migração verificada: ${after.ids.length} registos, ${fairIds.length} feiras, sem perdas.`
      : `FALHA na migração:\n${problems.join('\n')}`,
  );
  process.exitCode = report.ok ? 0 : 1;
} finally {
  await server?.stop();
  fs.rmSync(work, { recursive: true, force: true });
}
