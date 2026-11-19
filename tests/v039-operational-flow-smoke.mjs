import { APP_VERSION, APP_VERSION_TAG } from '../app/version.mjs';
const NEXT_VERSION = APP_VERSION.split('.')
  .map((n, i) => (i === 2 ? Number(n) + 1 : Number(n)))
  .join('.');
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-v039-flow'),
  port = 3201;
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const env = {
  ...process.env,
  STAND_PORT: String(port),
  STAND_HOST: '127.0.0.1',
  NODE_NO_WARNINGS: '1',
  STAND_TEST_AUTOCREATE_ADMIN: '1',
  STAND_DATA_DIR: path.join(tmp, 'data'),
  STAND_BACKUP_DIR: path.join(tmp, 'backups'),
  STAND_LOGIN_FILE: path.join(tmp, 'login.txt'),
  STAND_DISABLE_EXTERNAL_BACKUP: '1',
};
const child = spawn(process.execPath, ['app/server.mjs'], {
  cwd: root,
  env,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '',
  token = '';
child.stdout.on('data', (d) => (logs += d));
child.stderr.on('data', (d) => (logs += d));
const base = `http://127.0.0.1:${port}/api`;
const iso = (n) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};
async function wait() {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(base + '/health')).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('timeout');
}
async function call(p, opt = {}) {
  const h = {};
  if (token) h.Authorization = `Bearer ${token}`;
  if (opt.json !== undefined) {
    h['Content-Type'] = 'application/json';
    opt.body = JSON.stringify(opt.json);
  }
  const r = await fetch(base + p, { ...opt, headers: h });
  let b = {};
  try {
    b = await r.json();
  } catch {}
  if (!r.ok) throw new Error(`${p} ${r.status} ${JSON.stringify(b)}`);
  return b;
}
async function create(t, x) {
  return (await call('/records/' + t, { method: 'POST', json: x })).item;
}
async function patch(t, id, x) {
  return (await call(`/records/${t}/${encodeURIComponent(id)}`, { method: 'PATCH', json: x })).item;
}
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  const w1 = await create('worker', {
      id: 'v39w1',
      name: 'Ana Operações',
      role: 'Chefe',
      ccNumber: 'CC1',
      ccExpiry: iso(8),
      archived: false,
    }),
    w2 = await create('worker', {
      id: 'v39w2',
      name: 'Bruno Montagem',
      role: 'Montador',
      ccNumber: 'CC2',
      ccExpiry: iso(500),
      archived: false,
    });
  const s1 = await create('supplier', {
      id: 'v39s1',
      name: 'Hotel Norte',
      categories: ['Hotel'],
      archived: false,
    }),
    s2 = await create('supplier', {
      id: 'v39s2',
      name: 'Transportes Alfa',
      categories: ['Transportadora'],
      archived: false,
    }),
    s3 = await create('supplier', {
      id: 'v39s3',
      name: 'Transportes Beta',
      categories: ['Transportadora'],
      archived: false,
    });
  const old = await create('fair', {
    id: 'v39old',
    name: 'Expo Teste 2025',
    city: 'Madrid',
    country: 'Espanha',
    state: 'Concluída',
    eventStart: '2025-09-10',
    eventEnd: '2025-09-12',
    isClosed: true,
  });
  await create('project', { fairId: old.id, projectName: 'Stand Histórico' });
  await create('budget', { fairId: old.id, category: 'Camiões', amount: 2000 });
  await create('cost', {
    fairId: old.id,
    category: 'Camiões',
    amount: 1800,
    costStage: 'Gasto',
    supplierId: s2.id,
  });
  const fair = await create('fair', {
    id: 'v39fair',
    name: 'Expo Teste 2026',
    city: 'Paris',
    country: 'França',
    state: 'Em preparação',
    copiedFromFairId: old.id,
    eventStart: iso(10),
    eventEnd: iso(12),
    buildStart: iso(8),
    dismantleEnd: iso(13),
    isClosed: false,
  });
  await create('project', { fairId: fair.id, projectName: 'Stand Atual 1' });
  await create('project', { fairId: fair.id, projectName: 'Stand Atual 2' });
  await create('fair_team', { fairId: fair.id, workerId: w1.id });
  await create('fair_team', { fairId: fair.id, workerId: w2.id });
  await create('fair_doc_rule', { fairId: fair.id, types: ['CC ou Passaporte'] });
  await create('travel', {
    id: 'v39travel',
    fairId: fair.id,
    type: 'Voo Ida',
    date: iso(7),
    workerIds: [w1.id, w2.id],
    passengerStatus: { [w1.id]: 'Por tratar', [w2.id]: 'Emitida' },
  });
  await create('accommodation', {
    id: 'v39stay',
    fairId: fair.id,
    supplierId: s1.id,
    hotel: 'Hotel Norte',
    workerIds: [w1.id, w2.id],
    rooms: [{ id: '101', type: 'SINGLE', label: '101', workerIds: [w1.id] }],
  });
  const task = await create('task', {
    id: 'v39task',
    fairId: fair.id,
    title: 'Confirmar carga',
    state: 'Por fazer',
    due: iso(2),
  });
  await create('requirement', { fairId: fair.id, title: 'Passe técnico', state: 'Por tratar', due: iso(3) });
  await create('budget', { fairId: fair.id, category: 'Camiões', amount: 3000 });
  await create('budget', { fairId: fair.id, category: 'Hotel', amount: 2000 });
  await create('cost', {
    id: 'v39cost',
    fairId: fair.id,
    category: 'Camiões',
    amount: 2500,
    costStage: 'Adjudicado',
    supplierId: s2.id,
    vendor: s2.name,
  });
  await create('rfq', {
    id: 'v39rfq',
    fairId: fair.id,
    service: 'Camiões',
    status: 'Adjudicado',
    dueDate: iso(3),
    supplierIds: [s2.id, s3.id],
    awardedSupplierId: s2.id,
    awardedAmount: 2500,
    quotes: {
      [s2.id]: { amount: 2500, leadDays: 3, status: 'Recebida', receivedAt: iso(-2) },
      [s3.id]: { amount: 2700, leadDays: 2, status: 'Excluída', receivedAt: iso(-1) },
    },
  });
  await create('invoice', {
    id: 'v39inv',
    fairId: fair.id,
    costId: 'v39cost',
    supplierId: s2.id,
    number: 'FT-39',
    amount: 2550,
    adjudicatedAmount: 2500,
    status: 'Paga',
    date: iso(-1),
    dueDate: iso(20),
  });
  await call('/automations/evaluate', { method: 'POST' });
  let cmd = await call('/operations/command-center');
  const fr = cmd.fairs.find((x) => x.fairId === fair.id);
  if (!fr || fr.score >= 100 || !fr.pendingTravel || !fr.missingRoom)
    throw new Error('command center did not detect operational gaps ' + JSON.stringify(fr));
  if (!cmd.queue.some((x) => x.entityId === task.id && x.quickAction === 'complete'))
    throw new Error('quick task action missing');
  await call('/operations/action', {
    method: 'POST',
    json: { entityType: 'task', entityId: task.id, action: 'complete' },
  });
  const done = (await call('/records/task/' + task.id)).item;
  if (done.state !== 'Concluído') throw new Error('direct operational action failed');
  const proc = await call('/procurement/overview?fairId=' + fair.id);
  if (
    proc.totals.planned !== 5000 ||
    proc.totals.awarded !== 2500 ||
    proc.totals.invoiced !== 2550 ||
    proc.totals.paid !== 2550
  )
    throw new Error('procurement totals wrong ' + JSON.stringify(proc.totals));
  if (!proc.quoteHistory.some((x) => x.supplierId === s2.id && x.awarded))
    throw new Error('supplier quote history missing');
  const ed = await call('/editions/compare?fairId=' + fair.id);
  if (!ed.hasHistory || ed.editions.length !== 2 || ed.editions[1].delta.projects !== 1)
    throw new Error('edition comparison failed ' + JSON.stringify(ed));
  // Simulação agressiva: troca de hotel, trabalhador indisponível, proposta recusada, custo imprevisto e documento que expira antes da operação.
  await patch('accommodation', 'v39stay', {
    supplierId: s3.id,
    hotel: 'Hotel Alterado',
    workerIds: [w1.id, w2.id],
    rooms: [{ id: '201', type: 'TWIN', label: '201', workerIds: [w1.id, w2.id] }],
  });
  await create('availability', {
    workerId: w2.id,
    start: iso(8),
    end: iso(11),
    kind: 'Indisponível',
    reason: 'Alteração de última hora',
  });
  await create('cost', {
    fairId: fair.id,
    category: 'Camiões',
    amount: 3200,
    costStage: 'Gasto',
    supplierId: s3.id,
    description: 'Custo imprevisto',
  });
  await patch('rfq', 'v39rfq', {
    status: 'Fechado',
    quotes: {
      [s2.id]: { amount: 2500, leadDays: 3, status: 'Recebida' },
      [s3.id]: { amount: 2700, leadDays: 2, status: 'Excluída', conditions: 'Recusada' },
    },
  });
  await call('/automations/evaluate', { method: 'POST' });
  cmd = await call('/operations/command-center');
  const after = cmd.fairs.find((x) => x.fairId === fair.id);
  if (!after || after.critical < 1) throw new Error('aggressive changes not reflected in readiness');
  if (after.finance.variance >= 0) throw new Error('unexpected cost did not exceed budget/commitment');
  const status = await call('/system/status');
  if (status.version !== APP_VERSION_TAG) throw new Error('wrong version');
  const result = {
    ok: true,
    readinessBefore: fr.score,
    readinessAfter: after.score,
    openActions: cmd.summary.openActions,
    procurement: proc.totals,
    editions: ed.editions.length,
    aggressiveChanges: true,
    loginOnHold: true,
  };
  fs.writeFileSync(path.join(root, 'tests', 'V039-OPERATIONAL-FLOW.json'), JSON.stringify(result, null, 2));
  console.log('PASS', JSON.stringify(result));
} catch (e) {
  console.error('FAIL', e);
  console.error(logs.slice(-6000));
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(process.exitCode || 0);
  }, 400);
}
