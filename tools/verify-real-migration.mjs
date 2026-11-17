// Verifica que as migrações do código atual não perdem dados reais.
//   node tools/verify-real-migration.mjs [--data <pasta de dados>]
// Copia a base real (com o WAL) para uma pasta temporária, aplica as migrações arrancando o servidor
// sobre a cópia, abre cada feira pela API da ficha e compara contagens, ids e totais de custos.
// O relatório (tests/CURRENT-REAL-MIGRATION.json) só tem contagens e totais. A cópia é apagada no fim.
import fs from 'node:fs';
import path from 'node:path';
import { spawnServer } from './lib/spawn-server.mjs';
import { snapshot, compare } from './lib/migration-snapshot.mjs';
import { realDataDir, DB_FILE } from './lib/real-data-dir.mjs';
import { copyRealDb, addTempAdmin, removeTempAdmin, loginTempAdmin } from './lib/real-copy.mjs';

const root = path.resolve(import.meta.dirname, '..');
const DB = DB_FILE;
const reportFile = path.join(root, 'tests', 'CURRENT-REAL-MIGRATION.json');
const dataDir = realDataDir(root);
if (!fs.existsSync(path.join(dataDir, DB))) {
  console.log(`AVISO: base de dados real não encontrada — verificação saltada (${dataDir})`);
  process.exit(0);
}

const { work, copyDir, copy } = await copyRealDb(dataDir, 'sl-migracao-');
let server;
try {
  const before = snapshot(copy);

  // Administrador temporário só na cópia, para abrir as feiras pela mesma API da ficha.
  const admin = addTempAdmin(copy);

  server = await spawnServer({
    dataDir: copyDir,
    env: { STAND_BACKUP_DIR: path.join(work, 'backups'), STAND_LOGIN_FILE: path.join(work, 'login.txt') },
  });
  const problems = [];
  const token = await loginTempAdmin(server.apiUrl, admin);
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

  removeTempAdmin(copy, admin);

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
