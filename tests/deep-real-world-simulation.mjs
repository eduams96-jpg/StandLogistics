import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-deep-real-world'),
  port = 3193;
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
let logs = '';
child.stdout.on('data', (d) => (logs += d));
child.stderr.on('data', (d) => (logs += d));
const base = `http://127.0.0.1:${port}/api`;
let token = '';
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
  throw new Error('server timeout');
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
  if (!r.ok) throw new Error(`${p}: ${r.status} ${JSON.stringify(b)}`);
  return b;
}
async function create(type, data) {
  return (await call(`/records/${type}`, { method: 'POST', json: data })).item;
}
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  await create('app_config', {
    id: 'main',
    companyName: 'Deep Test Logistics',
    defaultInternalCompany: 'Deep Test Logistics',
    country: 'Portugal',
    currency: 'EUR',
    onboardingCompleted: true,
  });
  const workers = [];
  for (let i = 0; i < 12; i++)
    workers.push(
      await create('worker', {
        id: `deep_w${i + 1}`,
        name: `Trabalhador ${String(i + 1).padStart(2, '0')}`,
        role: i < 2 ? 'Chefe de equipa' : 'Montador',
        workerType: i >= 10 ? 'Externo' : 'Interno',
        company: i >= 10 ? 'Parceiro Teste' : 'Deep Test Logistics',
        ccNumber: `CC-${i + 1}`,
        ccExpiry: i === 2 ? iso(5) : iso(400),
        archived: false,
      }),
    );
  const suppliers = [];
  for (const x of [
    ['Hotel Profundo', ['Hotel']],
    ['Transporte Profundo', ['Transportadora']],
    ['Voos Profundos', ['Viagens']],
    ['Lift Profundo', ['Empilhador']],
    ['Hotel Alternativo', ['Hotel']],
    ['Transportes B', ['Transportadora']],
    ['Transportes C', ['Transportadora']],
    ['Rental Profundo', ['Rent a Car']],
  ])
    suppliers.push(await create('supplier', { name: x[0], categories: x[1], archived: false, rating: 4 }));
  const fairs = [];
  fairs.push(
    await create('fair', {
      id: 'deep_f1',
      name: 'Expo Profunda A',
      city: 'Madrid',
      country: 'Espanha',
      venue: 'IFEMA',
      state: 'Em preparação',
      buildStart: iso(8),
      buildEnd: iso(9),
      eventStart: iso(10),
      eventEnd: iso(12),
      dismantleStart: iso(12),
      dismantleEnd: iso(13),
      isClosed: false,
    }),
  );
  fairs.push(
    await create('fair', {
      id: 'deep_f2',
      name: 'Expo Profunda B',
      city: 'Paris',
      country: 'França',
      venue: 'Porte de Versailles',
      state: 'Em preparação',
      buildStart: iso(11),
      eventStart: iso(12),
      eventEnd: iso(14),
      dismantleEnd: iso(15),
      isClosed: false,
    }),
  );
  fairs.push(
    await create('fair', {
      id: 'deep_f3',
      name: 'Expo Profunda C',
      city: 'Porto',
      country: 'Portugal',
      venue: 'Exponor',
      state: 'Em Orçamentação',
      buildStart: iso(28),
      eventStart: iso(30),
      eventEnd: iso(32),
      dismantleEnd: iso(33),
      isClosed: false,
    }),
  );
  for (let i = 0; i < 5; i++)
    await create('project', {
      id: `deep_p${i + 1}`,
      fairId: i < 2 ? fairs[0].id : i < 4 ? fairs[1].id : fairs[2].id,
      projectName: `Stand ${i + 1}`,
      client: `Cliente ${i + 1}`,
      hall: String(i + 1),
      stand: `A${10 + i}`,
    });
  for (let i = 0; i < 8; i++)
    await create('fair_team', {
      fairId: fairs[0].id,
      workerId: workers[i].id,
      role: i === 0 ? 'Responsável' : 'Montagem',
    });
  for (let i = 5; i < 11; i++)
    await create('fair_team', {
      fairId: fairs[1].id,
      workerId: workers[i].id,
      role: i === 5 ? 'Responsável' : 'Montagem',
    });
  for (let i = 8; i < 12; i++)
    await create('fair_team', { fairId: fairs[2].id, workerId: workers[i].id, role: 'Montagem' });
  await create('availability', {
    id: 'deep_av1',
    workerId: workers[6].id,
    start: iso(10),
    end: iso(13),
    kind: 'Férias',
    reason: 'Férias marcadas',
  });
  await create('fair_doc_rule', { fairId: fairs[0].id, types: ['CC ou Passaporte', 'Passe de Montagem'] });
  for (let i = 0; i < 7; i++)
    if (i !== 3)
      await create('document', {
        workerId: workers[i].id,
        type: 'Passe de Montagem',
        expiry: iso(30),
        state: 'Completo',
      });
  const f1ids = workers.slice(0, 8).map((x) => x.id),
    passengerStatus = {};
  for (let i = 0; i < f1ids.length; i++)
    passengerStatus[f1ids[i]] = ['Emitida', 'Confirmada', 'Em espera', 'Por tratar'][i % 4];
  await create('travel', {
    id: 'deep_tr1',
    fairId: fairs[0].id,
    type: 'Voo Ida',
    date: iso(7),
    workerIds: f1ids,
    passengerStatus,
    company: 'Voos Profundos',
  });
  await create('travel', {
    id: 'deep_tr2',
    fairId: fairs[0].id,
    type: 'Voo Volta',
    date: iso(13),
    workerIds: f1ids.slice(0, 6),
    passengerStatus: Object.fromEntries(f1ids.slice(0, 6).map((id) => [id, 'Emitida'])),
    company: 'Voos Profundos',
  });
  await create('accommodation', {
    id: 'deep_stay1',
    fairId: fairs[0].id,
    supplierId: suppliers[0].id,
    hotel: 'Hotel Profundo',
    checkin: iso(7),
    checkout: iso(13),
    workerIds: f1ids.slice(0, 7),
    rooms: [
      { id: 'r1', type: 'TWIN', label: '101', workerIds: [f1ids[0], f1ids[1]] },
      { id: 'r2', type: 'TWIN', label: '102', workerIds: [f1ids[2], f1ids[3]] },
      { id: 'r3', type: 'TWIN', label: '103', workerIds: [f1ids[4], f1ids[5]] },
    ],
  });
  await create('task', { fairId: fairs[0].id, title: 'Confirmar carga', state: 'Por fazer', due: iso(2) });
  await create('task', { fairId: fairs[0].id, title: 'Fechar passes', state: 'Em curso', due: iso(-1) });
  await create('requirement', {
    fairId: fairs[0].id,
    title: 'Acesso recinto',
    state: 'Por tratar',
    due: iso(3),
  });
  await create('budget', { fairId: fairs[0].id, category: 'Hotel', amount: 4000 });
  await create('budget', { fairId: fairs[0].id, category: 'Camiões', amount: 3000 });
  await create('cost', {
    fairId: fairs[0].id,
    category: 'Hotel',
    amount: 4400,
    costStage: 'Adjudicado',
    supplierId: suppliers[0].id,
    vendor: 'Hotel Profundo',
  });
  await create('cost', {
    fairId: fairs[0].id,
    category: 'Camiões',
    amount: 2500,
    costStage: 'Adjudicado',
    supplierId: suppliers[1].id,
    vendor: 'Transporte Profundo',
  });
  await create('rfq', {
    id: 'deep_rfq',
    fairId: fairs[0].id,
    service: 'Transporte',
    status: 'Aberto',
    dueDate: iso(2),
    supplierIds: [suppliers[1].id, suppliers[5].id, suppliers[6].id],
    quotes: {
      [suppliers[1].id]: { amount: 2500, leadDays: 4, status: 'Recebida', conditions: 'Pagamento 30 dias' },
      [suppliers[5].id]: { amount: 2700, leadDays: 2, status: 'Recebida' },
    },
  });
  await create('invoice', {
    fairId: fairs[0].id,
    number: 'FT-DEEP-01',
    status: 'Recebida',
    amount: 4400,
    dueDate: iso(6),
    supplierId: suppliers[0].id,
  });
  const run = await call('/automations/evaluate', { method: 'POST' }),
    events = (await call('/automations/events?status=all')).items.filter((x) => x.status !== 'resolved'),
    types = new Set(events.map((x) => x.type));
  for (const t of [
    'travel',
    'accommodation',
    'availability',
    'document',
    'task',
    'requirement',
    'rfq',
    'invoice',
    'budget',
  ])
    if (!types.has(t)) throw new Error(`missing automation ${t}: ${[...types]}`);
  if (!events.some((x) => String(x.title).includes('Quarto por atribuir')))
    throw new Error('room assignment alert missing');
  if (!events.some((x) => String(x.title).includes('Categoria acima do orçamento')))
    throw new Error('category budget alert missing');
  if (!events.some((x) => String(x.title).includes('Propostas em falta')))
    throw new Error('RFQ response alert missing');
  const analytics = await call(`/analytics?year=${new Date().getFullYear()}`);
  if (!analytics.insights.some((x) => String(x.title).includes('conflito de disponibilidade')))
    throw new Error('availability intelligence insight missing');
  const health = await call('/data-health');
  if (!health.issues.some((x) => x.code === 'stay-room-unassigned'))
    throw new Error('room data-health issue missing');
  const diagnostics = await call('/diagnostics');
  if (!diagnostics.ok) throw new Error('diagnostics not clean');
  const result = {
    ok: true,
    workers: workers.length,
    suppliers: suppliers.length,
    fairs: fairs.length,
    events: events.length,
    types: [...types].sort(),
    roomGap: true,
    availabilityConflict: true,
    rfqResponses: true,
    categoryBudget: true,
    analyticsInsights: analytics.insights.length,
    dataHealthIssues: health.total,
    diagnostics: true,
    created: run.created,
  };
  fs.writeFileSync(path.join(root, 'tests', 'DEEP-SIMULATION-v0.37.0.json'), JSON.stringify(result, null, 2));
  console.log('PASS', JSON.stringify(result));
} catch (e) {
  console.error('FAIL', e);
  console.error(logs.slice(-5000));
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(process.exitCode || 0);
  }, 450);
}
