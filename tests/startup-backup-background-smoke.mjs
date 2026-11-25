// Arranque com backup em segundo plano (auditoria v0.89, C5): o /api/health responde antes de o backup
// diário estar feito, as pastas .pending-* de um backup interrompido são limpas e o backup acaba por aparecer.
// Os snapshots de rollback antigos são podados (C6), mantendo o de que o "Reverter" atual depende.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnServer } from '../tools/lib/spawn-server.mjs';

const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-startup-backup'),
  data = path.join(tmp, 'data'),
  backups = path.join(tmp, 'backups');
fs.rmSync(tmp, { recursive: true, force: true });
// ~96 MB de ficheiros: com o backup síncrono antigo isto atrasava o arranque.
fs.mkdirSync(path.join(data, 'files', 'fair', 'F1'), { recursive: true });
const chunk = Buffer.alloc(8 * 1024 * 1024, 7);
for (let i = 0; i < 12; i++)
  fs.writeFileSync(path.join(data, 'files', 'fair', 'F1', `planta-${i}.bin`), chunk);
// Restos de um backup interrompido.
fs.mkdirSync(path.join(backups, '.pending-crash', 'files'), { recursive: true });
fs.writeFileSync(path.join(backups, '.pending-crash', 'stand-logistics.db'), 'meio feito');

// Snapshots de rollback: 5 antigos; o histórico aponta para o mais antigo (o "Reverter" atual).
const updates = path.join(tmp, 'updates'),
  snaps = ['20261001-080000.0-v0.80.0', '20261010-080000.0-v0.81.0', '20261020-080000.0-v0.82.0'].concat([
    '20261101-080000.0-v0.83.0',
    '20261110-080000.0-v0.84.0',
  ]);
for (const n of snaps) fs.mkdirSync(path.join(updates, 'rollback', n, 'app'), { recursive: true });
fs.writeFileSync(
  path.join(data, 'update-history.json'),
  JSON.stringify([
    { id: 'u1', type: 'update', to: '0.84.0', rollback: path.join(updates, 'rollback', snaps[0]) },
  ]),
);

const published = () => fs.readdirSync(backups).filter((n) => !n.startsWith('.'));
const t0 = Date.now();
const server = await spawnServer({
  dataDir: data,
  env: {
    STAND_BACKUP_DIR: backups,
    STAND_UPDATE_DIR: updates,
    STAND_LOGIN_FILE: path.join(tmp, 'login.txt'),
  },
});
try {
  const healthyAfter = Date.now() - t0;
  assert.deepEqual(published(), [], 'o servidor deve responder antes de o backup diário estar publicado');
  assert.ok(healthyAfter < 10000, `o arranque demorou ${healthyAfter} ms`);
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline && !published().length) await new Promise((r) => setTimeout(r, 200));
  const [name] = published();
  assert.ok(name, 'o backup diário em segundo plano não apareceu');
  const meta = JSON.parse(fs.readFileSync(path.join(backups, name, 'backup.json'), 'utf8'));
  assert.equal(meta.reason, 'automatic-startup');
  assert.equal(meta.verification.ok, true);
  assert.equal(fs.readdirSync(path.join(backups, name, 'files', 'fair', 'F1')).length, 12);
  assert.ok(!fs.existsSync(path.join(backups, '.pending-crash')), 'o .pending-* antigo devia ser apagado');
  assert.deepEqual(fs.readdirSync(path.join(updates, 'rollback')).sort(), [
    snaps[0], // protegido pelo histórico
    snaps[2],
    snaps[3],
    snaps[4],
  ]);
  console.log(`PASS startup-backup-background-smoke (health em ${healthyAfter} ms)`);
} finally {
  await server.stop();
  fs.rmSync(tmp, { recursive: true, force: true });
}
