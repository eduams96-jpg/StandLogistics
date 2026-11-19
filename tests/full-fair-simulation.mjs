import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-full-fair'),
  port = 3167;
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
async function wait() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/health')).ok) return;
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
  const r = await fetch(base + p, { ...opt, headers: h });
  if (opt.raw) return r;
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
    companyName: 'Quality Impact LDA',
    defaultInternalCompany: 'Quality Impact LDA',
    country: 'Portugal',
    currency: 'EUR',
    onboardingCompleted: true,
    fileCategories: ['Proposta', 'Fatura', 'Hotel', 'Viagem', 'Credencial'],
  });
  const workers = [];
  for (let i = 0; i < 6; i++)
    workers.push(
      await create('worker', {
        name: ['Ana Costa', 'Bruno Silva', 'Carlos Mendes', 'Diana Rocha', 'Eduardo Lima', 'Fábio Sousa'][i],
        role: ['Responsável', 'Montador', 'Eletricista', 'Montadora', 'Logística', 'Montador'][i],
        workerType: i === 5 ? 'Externo' : 'Interno',
        company: i === 5 ? 'Parceiro Norte' : 'Quality Impact LDA',
        ccNumber: i < 5 ? `CC${100 + i}` : '',
        ccExpiry: i < 5 ? '2028-12-31' : '',
        passportNumber: i === 5 ? 'P998877' : '',
        passportExpiry: i === 5 ? '2029-06-30' : '',
        archived: false,
      }),
    );
  const suppliers = [];
  for (const x of [
    { name: 'Hotel Central Teste', categories: ['Hotel'] },
    { name: 'Fly Test Airways', categories: ['Viagens'] },
    { name: 'Transportes Demo', categories: ['Transportadora'] },
    { name: 'Rental Test', categories: ['Rent a Car'] },
  ])
    suppliers.push(await create('supplier', { ...x, rating: 4, preferred: true, archived: false }));
  const fair = await create('fair', {
    name: 'Expo Europa Teste 2027',
    city: 'Barcelona',
    country: 'Espanha',
    venue: 'Fira Barcelona',
    state: 'Em preparação',
    anticipationStart: '2027-04-28',
    anticipationEnd: '2027-04-28',
    buildStart: '2027-04-29',
    buildEnd: '2027-05-01',
    eventStart: '2027-05-02',
    eventEnd: '2027-05-05',
    dismantleStart: '2027-05-05',
    dismantleEnd: '2027-05-06',
    isClosed: false,
  });
  const p1 = await create('project', {
      fairId: fair.id,
      projectName: 'Stand Alpha',
      client: 'Cliente Alpha',
      hall: '2',
      stand: 'A21',
    }),
    p2 = await create('project', {
      fairId: fair.id,
      projectName: 'Stand Beta',
      client: 'Cliente Beta',
      hall: '3',
      stand: 'B14',
    });
  for (let i = 0; i < 5; i++)
    await create('fair_team', {
      fairId: fair.id,
      workerId: workers[i].id,
      role: i === 0 ? 'Responsável' : 'Montagem',
    });
  await create('fair_doc_rule', {
    fairId: fair.id,
    types: ['CC ou Passaporte', 'Passe de Montagem', 'Passe de Feira'],
  });
  for (let i = 0; i < 5; i++) {
    await create('document', {
      workerId: workers[i].id,
      type: 'Passe de Montagem',
      expiry: '2027-05-06',
      state: 'Completo',
    });
    await create('document', {
      workerId: workers[i].id,
      type: 'Passe de Feira',
      expiry: '2027-05-06',
      state: 'Completo',
    });
  }
  const ids = workers.slice(0, 5).map((x) => x.id),
    status = Object.fromEntries(ids.map((x) => [x, 'Confirmada / Emitida']));
  await create('travel', {
    fairId: fair.id,
    projectId: p1.id,
    supplierId: suppliers[1].id,
    type: 'Voo Ida',
    date: '2027-04-29',
    time: '08:00',
    company: 'Fly Test Airways',
    workerIds: ids,
    passengerStatus: status,
    ref: 'FT101',
  });
  await create('travel', {
    fairId: fair.id,
    projectId: p1.id,
    supplierId: suppliers[1].id,
    type: 'Voo Volta',
    date: '2027-05-06',
    time: '20:00',
    company: 'Fly Test Airways',
    workerIds: ids,
    passengerStatus: status,
    ref: 'FT202',
  });
  await create('accommodation', {
    fairId: fair.id,
    supplierId: suppliers[0].id,
    hotel: 'Hotel Central Teste',
    checkin: '2027-04-29',
    checkout: '2027-05-06',
    workerIds: ids,
    rooms: [
      { type: 'TWIN', workerIds: [ids[0], ids[1]] },
      { type: 'TWIN', workerIds: [ids[2], ids[3]] },
      { type: 'SINGLE', workerIds: [ids[4]] },
    ],
  });
  await create('truck', {
    fairId: fair.id,
    supplierId: suppliers[2].id,
    company: 'Transportes Demo',
    date: '2027-04-28',
    time: '07:00',
    driver: 'Motorista Teste',
    ref: 'TRK-01',
  });
  for (const [title, due] of [
    ['Confirmar plantas', '2027-04-01'],
    ['Confirmar passes', '2027-04-15'],
    ['Enviar rooming list', '2027-04-20'],
  ])
    await create('task', {
      fairId: fair.id,
      title,
      due,
      state: 'Concluído',
      completedAt: '2027-04-01T12:00:00Z',
    });
  for (const title of ['Seguro da Feira', 'Acesso montagem', 'Horário desmontagem'])
    await create('requirement', { fairId: fair.id, title, due: '2027-04-20', state: 'Concluído' });
  for (const [category, amount, projectId] of [
    ['Camiões', 4500, p1.id],
    ['Hotel', 7200, p1.id],
    ['Viagens', 3800, p2.id],
    ['Empilhador', 1000, p2.id],
  ])
    await create('budget', { fairId: fair.id, projectId, category, amount });
  const costs = [];
  for (const x of [
    {
      category: 'Camiões',
      amount: 4300,
      costStage: 'Gasto',
      supplierId: suppliers[2].id,
      vendor: 'Transportes Demo',
      description: 'Transporte ida/volta',
      projectId: p1.id,
    },
    {
      category: 'Hotel',
      amount: 6900,
      costStage: 'Adjudicado',
      supplierId: suppliers[0].id,
      vendor: 'Hotel Central Teste',
      description: 'Alojamento equipa',
      projectId: p1.id,
    },
    {
      category: 'Viagens',
      amount: 3650,
      costStage: 'Gasto',
      supplierId: suppliers[1].id,
      vendor: 'Fly Test Airways',
      description: 'Voos equipa',
      projectId: p2.id,
    },
  ])
    costs.push(await create('cost', { fairId: fair.id, ...x }));
  const rfq = await create('rfq', {
    fairId: fair.id,
    projectId: p1.id,
    service: 'Transporte',
    description: 'Camião para Barcelona',
    status: 'Adjudicado',
    dueDate: '2027-03-10',
    supplierIds: [suppliers[2].id],
    awardedSupplierId: suppliers[2].id,
    awardedAmount: 4300,
  });
  await create('invoice', {
    fairId: fair.id,
    costId: costs[0].id,
    supplierId: suppliers[2].id,
    number: 'FT-001',
    date: '2027-05-08',
    dueDate: '2027-06-08',
    state: 'Paga',
    amount: 4300,
  });
  await create('contact', {
    fairId: fair.id,
    name: 'Contacto Organização',
    role: 'Expositor',
    phone: '+34 000 000 000',
    email: 'teste@example.test',
  });
  await create('occurrence', {
    fairId: fair.id,
    type: 'Teste',
    date: '2027-05-02',
    severity: 'Baixa',
    description: 'Ocorrência simulada',
    resolution: 'Resolvida',
  });
  const attachmentPayloads = [
    ['fair', fair.id, 'Proposta', 'proposta.txt', 'proposta teste'],
    ['project', p1.id, 'Credencial', 'planta.txt', 'planta stand alpha'],
    ['worker', workers[0].id, 'Credencial', 'passe.txt', 'passe ana'],
    ['invoice', 'inv-test', 'Fatura', 'fatura.txt', 'fatura teste'],
  ];
  for (const [entityType, entityId, category, fileName, text] of attachmentPayloads)
    await call('/attachments', {
      method: 'POST',
      json: {
        entityType,
        entityId,
        fairId: fair.id,
        workerId: entityType === 'worker' ? entityId : '',
        category,
        fileName,
        mimeType: 'text/plain',
        dataBase64: Buffer.from(text).toString('base64'),
      },
    });
  const diag = await call('/diagnostics');
  if (!diag.ok) throw new Error('diagnostics ' + JSON.stringify(diag.issues));
  const dashboard = await call('/dashboard');
  if (dashboard.activeFairs !== 1 || dashboard.workers !== 6) throw new Error('dashboard counts invalid');
  const zip = await call('/attachments/bundle', {
    method: 'POST',
    json: { fairId: fair.id, name: 'expo-teste.zip' },
    raw: true,
  });
  if (!zip.ok) throw new Error('bundle failed ' + zip.status);
  const zipBuf = Buffer.from(await zip.arrayBuffer());
  if (zipBuf.readUInt32LE(0) !== 0x04034b50) throw new Error('bundle is not zip');
  const before = {
    projects: (await call(`/records/project?fairId=${fair.id}&archived=all`)).items.length,
    team: (await call(`/records/fair_team?fairId=${fair.id}&archived=all`)).items.length,
    tasks: (await call(`/records/task?fairId=${fair.id}&archived=all`)).items.length,
    costs: (await call(`/records/cost?fairId=${fair.id}&archived=all`)).items.length,
    files: (await call('/attachments')).items.length,
  };
  const snapshot = { fair, projects: [p1, p2], workers: ids, closedAt: new Date().toISOString() };
  await create('fair_archive', {
    fairId: fair.id,
    closedAt: new Date().toISOString(),
    snapshot,
    finalSummary: { projects: 2, workers: 5, budget: 16500, spent: 7950 },
  });
  await call(`/records/fair/${fair.id}`, {
    method: 'PATCH',
    json: { ...fair, state: 'Concluída', isClosed: true, closedAt: new Date().toISOString() },
  });
  let current = (await call(`/records/fair/${fair.id}`)).item;
  if (!current.isClosed) throw new Error('close fair failed');
  await call(`/records/fair/${fair.id}`, {
    method: 'PATCH',
    json: { ...current, state: 'Em preparação', isClosed: false, reopenedAt: new Date().toISOString() },
  });
  current = (await call(`/records/fair/${fair.id}`)).item;
  if (current.isClosed) throw new Error('reopen fair failed');
  const archives = (await call(`/records/fair_archive?fairId=${fair.id}&archived=all`)).items;
  if (archives.length !== 1) throw new Error('archive missing');
  const report = {
    ok: true,
    fair: fair.name,
    workers: workers.length,
    suppliers: suppliers.length,
    ...before,
    budget: 16500,
    spent: 7950,
    adjudicated: 6900,
    rfq: rfq.id,
    zipBytes: zipBuf.length,
    diagnostics: true,
    closeReopen: true,
    archive: true,
  };
  fs.writeFileSync(
    path.join(root, 'tests', 'FULL-FAIR-SIMULATION-v0.31.7.json'),
    JSON.stringify(report, null, 2),
  );
  console.log('PASS', JSON.stringify(report));
} catch (e) {
  console.error('FAIL', e);
  console.error(logs.slice(-4000));
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(process.exitCode || 0);
  }, 350);
}
