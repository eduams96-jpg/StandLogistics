// Ferramenta de verificação da migração com dados reais (tools/verify-real-migration.mjs).
// Usa uma base criada pelo servidor real, ainda aberta (escritas no WAL), numa pasta com espaço e acento.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { spawnServer } from '../tools/lib/spawn-server.mjs';
import { compare } from '../tools/lib/migration-snapshot.mjs';

const root = path.resolve(import.meta.dirname, '..');
const tmp = path.join(root, 'tests', '.tmp-real-migração com espaço');
const fail = (m) => {
  throw Error(m);
};
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });

function runTool(args) {
  return spawnSync(process.execPath, ['tools/verify-real-migration.mjs', ...args], {
    cwd: root,
    encoding: 'utf8',
    timeout: 120000,
    env: { ...process.env, NODE_NO_WARNINGS: '1', STAND_DATA_DIR: '' },
  });
}

let server;
try {
  // 1. compare(): mensagens exatas para registo em falta e total alterado.
  const before = {
    counts: { fair: 1, cost: 1 },
    ids: ['fair/f1', 'cost/c1'],
    invalidJson: [],
    costsByFair: { f1: { Camiões: 2650 } },
    rooms: 0,
    passengers: 0,
    attachments: 0,
  };
  const after = {
    ...before,
    counts: { fair: 1, cost: 0 },
    ids: ['fair/f1'],
    costsByFair: { f1: { Camiões: 2600 } },
  };
  const problems = compare(before, after, []);
  for (const m of ['Registo em falta: cost/c1', 'Total de custos alterado: f1/Camiões 2650 → 2600']) {
    if (!problems.includes(m)) fail(`compare() sem "${m}": ${JSON.stringify(problems)}`);
  }
  const expected = compare(before, after, [
    { type: 'cost', rule: 'removed' },
    { type: 'cost', rule: 'totals' },
  ]);
  if (expected.length) fail(`Expectativas declaradas não suprimiram: ${JSON.stringify(expected)}`);

  // 2. Base real aberta pelo servidor (escritas ainda no WAL) → ok, com as contagens certas.
  const dataDir = path.join(tmp, 'dados reais');
  server = await spawnServer({
    dataDir,
    env: {
      STAND_TEST_AUTOCREATE_ADMIN: '1',
      STAND_LOGIN_FILE: path.join(tmp, 'login.txt'),
      STAND_BACKUP_DIR: path.join(tmp, 'backups'),
    },
  });
  const txt = fs.readFileSync(path.join(tmp, 'login.txt'), 'utf8');
  const login = {
    email: txt.match(/Email: (.+)/)[1].trim(),
    password: txt.match(/Password: (.+)/)[1].trim(),
  };
  const token = (
    await (
      await fetch(`${server.apiUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(login),
      })
    ).json()
  ).token;
  const post = (type, json) =>
    fetch(`${server.apiUrl}/records/${type}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(json),
    }).then((r) => r.json());
  for (const id of ['f_açores', 'f_lyon'])
    await post('fair', { id, name: `Feira ${id}`, state: 'Em preparação' });
  await post('cost', { id: 'c_wal', fairId: 'f_açores', category: 'Camiões', amount: 2650 });
  if (!fs.existsSync(path.join(dataDir, 'stand-logistics.db-wal')))
    fail('O cenário precisa de um ficheiro WAL');

  const r = runTool(['--data', dataDir]);
  if (r.status !== 0) fail(`Ferramenta falhou (${r.status}):\n${r.stdout}\n${r.stderr}`);
  const report = JSON.parse(fs.readFileSync(path.join(root, 'tests', 'CURRENT-REAL-MIGRATION.json'), 'utf8'));
  if (report.ok !== true) fail(`Relatório não ok: ${JSON.stringify(report.problems)}`);
  if (report.counts.fair !== 2 || report.counts.cost !== 1) {
    fail(`Contagens erradas (o WAL ficou de fora?): ${JSON.stringify(report.counts)}`);
  }
  if (JSON.stringify(report).includes('Feira f_')) fail('O relatório contém nomes');

  // 3. Pasta sem base → aviso e saída 0.
  const empty = path.join(tmp, 'vazia');
  fs.mkdirSync(empty);
  const r2 = runTool(['--data', empty]);
  if (r2.status !== 0 || !r2.stdout.includes('AVISO: base de dados real não encontrada')) {
    fail(`Sem base: ${r2.status}\n${r2.stdout}`);
  }
  console.log('PASS real-migration-tool-smoke');
} finally {
  await server?.stop();
  if (process.env.STAND_KEEP_TEST_DATA !== '1') fs.rmSync(tmp, { recursive: true, force: true });
}
