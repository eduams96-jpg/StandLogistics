import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-bulk-advanced'),
  port = 3194;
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
const b64 = (s) => Buffer.from(s).toString('base64');
async function wait() {
  for (let i = 0; i < 100; i++) {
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
  const b = await r.json();
  if (!r.ok) throw new Error(`${p} ${r.status} ${JSON.stringify(b)}`);
  return b;
}
async function create(t, x) {
  return (await call('/records/' + t, { method: 'POST', json: x })).item;
}
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  const fair = await create('fair', {
      name: 'Feira Mapeada',
      eventStart: '2027-03-10',
      eventEnd: '2027-03-12',
    }),
    w1 = await create('worker', { name: 'Ana Mapa', archived: false }),
    w2 = await create('worker', { name: 'Bruno Mapa', archived: false }),
    sup = await create('supplier', { name: 'Fornecedor Mapa', archived: false });
  const weird = 'Coluna A;Coluna B;Coluna C\nMontadora;Carla Manual;carla@manual.test\n';
  let prev = await call('/bulk/preview', {
    method: 'POST',
    json: {
      entity: 'worker',
      fileName: 'manual.csv',
      dataBase64: b64(weird),
      mapping: { role: 0, name: 1, email: 2 },
    },
  });
  if (prev.valid !== 1 || prev.rows[0].data.name !== 'Carla Manual' || !prev.fields.includes('name'))
    throw new Error('manual mapping preview failed');
  let imp = await call('/bulk/import', {
    method: 'POST',
    json: {
      entity: 'worker',
      fileName: 'manual.csv',
      dataBase64: b64(weird),
      mapping: { role: 0, name: 1, email: 2 },
      mode: 'skip',
    },
  });
  if (imp.imported !== 1) throw new Error('manual mapping import failed');
  const travel =
    'Feira;Tipo;Data;Passageiros;Estado;Reserva\nFeira Mapeada;Voo Ida;09/03/2027;Ana Mapa|Bruno Mapa;Confirmada;TP100\n';
  imp = await call('/bulk/import', {
    method: 'POST',
    json: { entity: 'travel', fileName: 'travel.csv', dataBase64: b64(travel), mode: 'skip' },
  });
  if (imp.imported !== 1) throw new Error('travel import failed');
  const stay =
    'Feira;Hotel;Check In;Check Out;Hóspedes\nFeira Mapeada;Hotel Importado;09/03/2027;13/03/2027;Ana Mapa|Bruno Mapa\n';
  imp = await call('/bulk/import', {
    method: 'POST',
    json: { entity: 'accommodation', fileName: 'stay.csv', dataBase64: b64(stay), mode: 'skip' },
  });
  if (imp.imported !== 1) throw new Error('stay import failed');
  const budget = 'Feira;Categoria;Valor\nFeira Mapeada;Hotel;2500\n',
    cost =
      'Feira;Categoria;Valor;Data;Fornecedor;Descrição\nFeira Mapeada;Hotel;2300;13/03/2027;Fornecedor Mapa;Hotel equipa\n';
  if (
    (
      await call('/bulk/import', {
        method: 'POST',
        json: { entity: 'budget', fileName: 'budget.csv', dataBase64: b64(budget), mode: 'skip' },
      })
    ).imported !== 1
  )
    throw new Error('budget failed');
  if (
    (
      await call('/bulk/import', {
        method: 'POST',
        json: { entity: 'cost', fileName: 'cost.csv', dataBase64: b64(cost), mode: 'skip' },
      })
    ).imported !== 1
  )
    throw new Error('cost failed');
  const tr = (await call('/records/travel')).items[0],
    st = (await call('/records/accommodation')).items[0],
    co = (await call('/records/cost')).items[0];
  if (
    String(tr.fairId) !== String(fair.id) ||
    tr.workerIds.length !== 2 ||
    tr.passengerStatus[w1.id] !== 'Confirmada'
  )
    throw new Error('travel refs/status bad');
  if (st.workerIds.length !== 2 || String(st.fairId) !== String(fair.id)) throw new Error('stay refs bad');
  if (String(co.supplierId) !== String(sup.id)) throw new Error('supplier resolve bad');
  console.log(
    'PASS',
    JSON.stringify({
      manualMapping: true,
      travel: true,
      accommodation: true,
      budget: true,
      cost: true,
      fieldsExposed: true,
    }),
  );
} catch (e) {
  console.error('FAIL', e);
  console.error(logs);
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(process.exitCode || 0);
  }, 350);
}
