import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..'),
  port = 3146,
  testRoot = path.join(root, 'tests', '.tmp-operations');
const env = {
  ...process.env,
  STAND_PORT: String(port),
  STAND_HOST: '127.0.0.1',
  NODE_NO_WARNINGS: '1',
  STAND_TEST_AUTOCREATE_ADMIN: '1',
  STAND_DATA_DIR: path.join(testRoot, 'data'),
  STAND_BACKUP_DIR: path.join(testRoot, 'backups'),
  STAND_LOGIN_FILE: path.join(testRoot, 'PRIMEIRO-LOGIN.txt'),
  STAND_DISABLE_EXTERNAL_BACKUP: '1',
};
fs.rmSync(testRoot, { recursive: true, force: true });
fs.mkdirSync(testRoot, { recursive: true });
const child = spawn(process.execPath, ['app/server.mjs'], {
  cwd: root,
  env,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
child.stdout.on('data', (d) => (log += d));
child.stderr.on('data', (d) => (log += d));
const base = `http://127.0.0.1:${port}`;
let token = '';

async function wait() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(base + '/api/health');
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server timeout');
}
async function call(p, opt = {}) {
  const h = { ...(opt.headers || {}) };
  if (token) h.Authorization = `Bearer ${token}`;
  if (opt.json !== undefined) {
    h['Content-Type'] = 'application/json';
    opt.body = JSON.stringify(opt.json);
  }
  const r = await fetch(base + '/api' + p, { ...opt, headers: h });
  let b;
  try {
    b = await r.json();
  } catch {
    b = {};
  }
  if (!r.ok) throw new Error(`${p} ${r.status} ${JSON.stringify(b)}`);
  return b;
}

try {
  await wait();
  const loginFile = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = loginFile.match(/Email: (.+)/)[1].trim(),
    password = loginFile.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;

  const fair = {
    id: 'op_f1',
    name: 'Operational Fair',
    state: 'Adjudicado',
    buildStart: '2027-05-01',
    eventStart: '2027-05-03',
    eventEnd: '2027-05-05',
    dismantleStart: '2027-05-06',
    isClosed: false,
  };
  const rows = [
    ['fair', fair],
    [
      'worker',
      {
        id: 'op_w1',
        name: 'Ana Operações',
        workerType: 'Interno',
        company: 'Quality Impact LDA',
        ccNumber: 'CC1',
        ccExpiry: '2028-01-01',
        archived: false,
      },
    ],
    [
      'worker',
      {
        id: 'op_w2',
        name: 'Bruno Operações',
        workerType: 'Externo',
        company: 'Parceiro',
        passportNumber: 'P2',
        passportExpiry: '2027-05-04',
        archived: false,
      },
    ],
    ['fair_team', { id: 'op_tm1', fairId: 'op_f1', workerId: 'op_w1' }],
    ['fair_team', { id: 'op_tm2', fairId: 'op_f1', workerId: 'op_w2' }],
    [
      'travel',
      {
        id: 'op_tr1',
        fairId: 'op_f1',
        type: 'Voo Ida',
        date: '2027-05-01',
        workerIds: ['op_w1', 'op_w2'],
        passengerStatus: { op_w1: 'Confirmada / Emitida', op_w2: 'Por tratar' },
      },
    ],
    [
      'accommodation',
      {
        id: 'op_a1',
        fairId: 'op_f1',
        hotel: 'Hotel Teste',
        checkin: '2027-05-01',
        checkout: '2027-05-07',
        workerIds: ['op_w1'],
      },
    ],
    [
      'truck',
      { id: 'op_tk1', fairId: 'op_f1', company: 'Transportadora', date: '2027-05-01', time: '10:00' },
    ],
    [
      'task',
      { id: 'op_task1', fairId: 'op_f1', title: 'Confirmar plantas', state: 'Por fazer', due: '2027-04-30' },
    ],
    [
      'requirement',
      { id: 'op_req1', fairId: 'op_f1', title: 'Credenciais', state: 'Por tratar', due: '2027-05-01' },
    ],
    ['budget', { id: 'op_b1', fairId: 'op_f1', category: 'Hotel', amount: 1000 }],
    ['cost', { id: 'op_c1', fairId: 'op_f1', category: 'Hotel', amount: 1100, costStage: 'Adjudicado' }],
    [
      'document',
      { id: 'op_doc1', workerId: 'op_w1', type: 'Formação', expiry: '2027-06-01', state: 'Completo' },
    ],
  ];
  for (const [type, item] of rows) await call('/records/' + type, { method: 'POST', json: item });

  const dash = await call('/dashboard');
  const team = (await call('/records/fair_team?fairId=op_f1')).items;
  const travels = (await call('/records/travel?fairId=op_f1')).items;
  const tasks = (await call('/records/task?fairId=op_f1')).items;
  const costs = (await call('/records/cost?fairId=op_f1')).items;

  if (dash.activeFairs !== 1) throw new Error('active fair count mismatch');
  if (dash.workers !== 2) throw new Error('worker count mismatch');
  if (dash.pendingTravel !== 1) throw new Error('pending travel mismatch');
  if (team.length !== 2 || travels.length !== 1 || tasks.length !== 1 || costs.length !== 1)
    throw new Error('operational record query mismatch');

  await call('/records/task/op_task1', { method: 'PATCH', json: { ...tasks[0], state: 'Concluído' } });
  const done = (await call('/records/task/op_task1')).item;
  if (done.state !== 'Concluído') throw new Error('task completion failed');

  console.log(
    'PASS',
    JSON.stringify({
      dashboard: true,
      team: true,
      travel: true,
      planningData: true,
      finance: true,
      quickTask: true,
    }),
  );
} catch (e) {
  console.error('FAIL', e);
  console.error(log);
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => process.exit(process.exitCode || 0), 200);
}
