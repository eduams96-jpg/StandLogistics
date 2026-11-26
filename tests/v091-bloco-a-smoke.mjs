import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import {
  QI_CAPA_ITEMS,
  capaDisplayLabel,
  normalizeCapaGroup,
  taskMatchesCapaDef,
} from '../public/modules/capa-tasks.js';
import { buildUnifiedCapaModel, QI_CAPA_GROUPS } from '../public/modules/fair-page/capa-model.js';
import { mailtoUrl } from '../public/modules/email-draft.js';
import { notesSummaryHtml } from '../public/modules/notes-pad.js';

// v0.91 (feedback bloco A): nomes da Capa, pagamentos manuais do Controlo, exportação de backup e e-mail.

// 1. Capa: tarefas antigas aparecem com os nomes novos, sem duplicar alíneas.
const def = (id) => QI_CAPA_ITEMS.find((x) => x.id === id);
const legacy = {
  id: 't1',
  title: 'Contratação e adjudicação de Camião efetuada',
  group: 'Camiões & Logística',
  state: 'Concluído',
};
assert.ok(taskMatchesCapaDef(legacy, def('truck_contract')));
assert.equal(capaDisplayLabel(legacy, def('truck_contract')), 'Adjudicação de transporte');
assert.equal(normalizeCapaGroup('Requisições do Recinto'), 'Logística em Feira');
assert.equal(capaDisplayLabel({ title: 'Texto meu' }, def('truck_contract')), 'Texto meu');
const rows = buildUnifiedCapaModel({}, [legacy], []);
assert.equal(rows.filter((r) => r.qiCapaId === 'truck_contract').length, 1);
const contract = rows.find((r) => r.qiCapaId === 'truck_contract');
assert.equal(contract.label, 'Adjudicação de transporte');
assert.equal(contract.group, 'Camiões');
assert.equal(contract.recordId, 't1');
assert.ok(!rows.some((r) => r.group === 'Camiões & Logística'));
for (const g of ['Viagens – Hotel – Mobilidade', 'Vários']) {
  assert.ok(QI_CAPA_GROUPS.includes(g), g);
  assert.ok(
    QI_CAPA_ITEMS.some((x) => x.group === g),
    g,
  );
}
assert.equal(new Set(QI_CAPA_ITEMS.map((x) => x.id)).size, QI_CAPA_ITEMS.length, 'ids repetidos');
assert.ok(QI_CAPA_ITEMS.some((x) => x.label === 'Marcação Rent a Car – Gráficos'));

// 2. E-mail: mailto leva o corpo quando cabe; longo fica só com o assunto.
assert.equal(
  mailtoUrl({ to: 'a@b.pt', subject: 'Olá', text: 'l1\nl2' }),
  'mailto:a@b.pt?subject=Ol%C3%A1&body=l1%0D%0Al2',
);
assert.equal(mailtoUrl({ to: 'a@b.pt', subject: 'x', text: 'y'.repeat(3000) }), 'mailto:a@b.pt?subject=x');

// 3. Resumo de notas: agrupado por feira e escapado.
const esc = (s) => String(s).replace(/</g, '&lt;');
const html = notesSummaryHtml(
  [
    { title: 'Geral', content: 'a', fairId: '' },
    { title: '<b>', content: 'x', fairId: 'f1', pinned: true },
  ],
  new Map([['f1', { name: 'Exporiva' }]]),
  { esc },
);
assert.ok(html.indexOf('Exporiva') < html.indexOf('Notas gerais'));
assert.ok(html.includes('&lt;b>') && !html.includes('<h3>📌 <b>'));

// 4. Servidor: pagamentos manuais e exportação de backup.
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-v091-bloco-a'),
  port = 3291,
  base = `http://127.0.0.1:${port}`;
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const child = spawn(process.execPath, ['app/server.mjs'], {
  cwd: root,
  env: {
    ...process.env,
    STAND_PORT: String(port),
    STAND_HOST: '127.0.0.1',
    NODE_NO_WARNINGS: '1',
    STAND_TEST_AUTOCREATE_ADMIN: '1',
    STAND_DATA_DIR: path.join(tmp, 'data'),
    STAND_BACKUP_DIR: path.join(tmp, 'backups'),
    STAND_LOGIN_FILE: path.join(tmp, 'login.txt'),
    STAND_DISABLE_EXTERNAL_BACKUP: '1',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
try {
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(base + '/api/health')).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const txt = fs.readFileSync(path.join(tmp, 'login.txt'), 'utf8');
  const login = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: txt.match(/Email: (.+)/)[1].trim(),
      password: txt.match(/Password: (.+)/)[1].trim(),
    }),
  });
  const token = (await login.json()).token;
  const call = async (method, p, body) => {
    const r = await fetch(base + p, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  const fair = (await call('POST', '/api/records/fair', { name: 'Exporiva', eventStart: '2027-06-04' })).json
    .item;

  const bad = await call('POST', '/api/control/payments', { fairId: fair.id, service: '' });
  assert.equal(bad.status, 400);
  const made = await call('POST', '/api/control/payments', {
    fairId: fair.id,
    service: 'Eletricidade',
    amount: '1 250,50',
    dueDate: '2027-05-01',
    paymentDetails: 'IBAN PT50',
    notes: 'Pedir fatura',
  });
  assert.equal(made.status, 200);
  assert.equal(made.json.item.amount, 1250.5);
  assert.equal(made.json.item.fairName, 'Exporiva');
  assert.equal(made.json.item.status, 'Pendente');
  const id = made.json.item.id;
  const edited = await call('PUT', '/api/control/payments/' + encodeURIComponent(id), {
    fairId: fair.id,
    service: 'Eletricidade',
    amount: 1300,
    status: 'Pago',
  });
  assert.equal(edited.json.item.amount, 1300);
  assert.equal(edited.json.item.status, 'Pago');
  let ws = (await call('GET', '/api/control')).json;
  const row = ws.payments.find((r) => r.id === id);
  assert.equal(row.paymentDetails, '', 'dados de pagamento ficam vazios quando editados sem eles');
  assert.equal((await call('DELETE', '/api/control/payments/' + encodeURIComponent(id))).status, 200);
  ws = (await call('GET', '/api/control')).json;
  assert.ok(!ws.payments.some((r) => r.id === id));
  assert.equal((await call('DELETE', '/api/control/payments/inv:x')).status, 400);

  await call('POST', '/api/backup');
  const name = (await call('GET', '/api/backups')).json.items[0].name;
  assert.equal((await call('POST', '/api/backup/download-ticket', { name: '../data' })).status, 404);
  const ticket = (await call('POST', '/api/backup/download-ticket', { name })).json.ticket;
  const zip = await fetch(`${base}/api/backup/download?ticket=${ticket}`);
  assert.equal(zip.status, 200);
  const buf = Buffer.from(await zip.arrayBuffer());
  assert.equal(buf.readUInt32LE(0), 0x04034b50, 'ZIP');
  assert.ok(buf.includes(Buffer.from(`${name}/stand-logistics.db`)));
  assert.equal(
    (await fetch(`${base}/api/backup/download?ticket=${ticket}`)).status,
    404,
    'bilhete de uso único',
  );
  console.log('v091-bloco-a smoke OK');
} finally {
  child.kill();
  await new Promise((r) => setTimeout(r, 200));
  fs.rmSync(tmp, { recursive: true, force: true });
}
