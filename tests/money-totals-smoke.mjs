// Totais do dinheiro somados no servidor: moneyTotals (soma de fairMoney + linhas sem feira).
import assert from 'node:assert/strict';
import { fairMoney } from '../public/modules/money/fair-money.js';
import { moneyTotals } from '../public/modules/money/totals.js';

const KEYS = ['orcamentado', 'adjudicado', 'gasto', 'comprometido', 'faturado', 'pago', 'porPagar', 'saldo'];
const none = { budgets: [], costs: [], invoices: [] };

const f1 = fairMoney({
  fair: { id: 'f1' },
  budget: [{ id: 'b1', fairId: 'f1', category: 'Hotel', amount: 1000 }],
  cost: [
    { id: 'c1', fairId: 'f1', category: 'Hotel', amount: 600, costStage: 'Adjudicado' },
    { id: 'c2', fairId: 'f1', category: 'Hotel', amount: 100, costStage: 'Gasto' },
  ],
  invoice: [{ id: 'i1', fairId: 'f1', costId: 'c1', amount: 300, status: 'Paga' }],
});
const f2 = fairMoney({
  fair: { id: 'f2' },
  budget: [{ id: 'b2', fairId: 'f2', category: 'Viagens', amount: 500.55 }],
  cost: [{ id: 'c3', fairId: 'f2', category: 'Viagens', amount: 200.1, costStage: 'Gasto' }],
  invoice: [{ id: 'i2', fairId: 'f2', costId: 'c3', amount: 200.1, status: 'Por pagar' }],
});

// Soma campo a campo
const t = moneyTotals([f1, f2], none);
for (const k of KEYS) assert.equal(t[k], Math.round((f1.totais[k] + f2.totais[k]) * 100) / 100, k);
assert.equal(t.orcamentado, 1500.55);

// Sem feira: orçamento 100, custo Gasto 40, fatura Paga 30
const s = moneyTotals([f1], {
  budgets: [{ amount: 100 }],
  costs: [{ amount: 40, costStage: 'Gasto' }],
  invoices: [{ amount: 30, status: 'Paga' }],
});
assert.equal(s.orcamentado, f1.totais.orcamentado + 100);
assert.equal(s.gasto, f1.totais.gasto + 40);
assert.equal(s.faturado, f1.totais.faturado + 30);
assert.equal(s.pago, f1.totais.pago + 30);
const sa = moneyTotals([], { ...none, costs: [{ amount: 70, costStage: 'Adjudicado' }] });
assert.equal(sa.adjudicado, 70);
assert.equal(sa.gasto, 0);
assert.equal(moneyTotals([], { ...none, invoices: [{ amount: 5, status: 'Pago' }] }).pago, 5);
assert.equal(moneyTotals([], { ...none, invoices: [{ amount: 5, status: 'Por pagar' }] }).pago, 0);

// Vazio: tudo 0, nenhum NaN
for (const e of [moneyTotals([], none), moneyTotals(), moneyTotals([], undefined)])
  for (const k of KEYS) assert.ok(e[k] === 0 && !Number.isNaN(e[k]), `vazio ${k}`);

// Arquivados ignorados
const a = moneyTotals([], {
  budgets: [{ amount: 100, archived: true }, { amount: 10 }],
  costs: [{ amount: 50, costStage: 'Gasto', archived: true }],
  invoices: [{ amount: 9, status: 'Paga', archived: true }],
});
assert.equal(a.orcamentado, 10);
assert.equal(a.gasto, 0);
assert.equal(a.faturado, 0);

// Invariantes
for (const x of [t, s, sa, a]) {
  assert.equal(x.saldo, Math.round((x.orcamentado - x.comprometido) * 100) / 100);
  assert.equal(x.porPagar, Math.round((x.faturado - x.pago) * 100) / 100);
  assert.equal(x.comprometido, Math.round((x.adjudicado + x.gasto) * 100) / 100);
}

// Servidor: /api/procurement/overview e /api/money/overview usam o mesmo fairMoney da ficha
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnServer } from '../tools/lib/spawn-server.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-money-totals-'));
let server;
try {
  server = await spawnServer({
    dataDir: path.join(tmp, 'data'),
    env: {
      STAND_TEST_AUTOCREATE_ADMIN: '1',
      STAND_BACKUP_DIR: path.join(tmp, 'backups'),
      STAND_LOGIN_FILE: path.join(tmp, 'login.txt'),
    },
  });
  const login = fs.readFileSync(path.join(tmp, 'login.txt'), 'utf8');
  const email = login.match(/Email: (.+)/)[1].trim();
  const password = login.match(/Password: (.+)/)[1].trim();
  let token = '';
  const call = async (p, json) => {
    const r = await fetch(server.apiUrl + p, {
      method: json ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: json ? JSON.stringify(json) : undefined,
    });
    const b = await r.json();
    assert.ok(r.ok, `${p} ${r.status} ${JSON.stringify(b)}`);
    return b;
  };
  token = (await call('/auth/login', { email, password })).token;
  const rows = [
    ['fair', { id: 'mt_f1', name: 'Feira Teste', eventStart: '2027-05-03' }],
    ['budget', { id: 'mt_b1', fairId: 'mt_f1', category: 'Hotel', amount: 1000 }],
    ['cost', { id: 'mt_c1', fairId: 'mt_f1', category: 'Hotel', amount: 600, costStage: 'Adjudicado' }],
    ['invoice', { id: 'mt_i1', fairId: 'mt_f1', amount: 200, status: 'Por pagar' }],
    ['budget', { id: 'mt_b2', category: 'Hotel', amount: 100 }],
  ];
  for (const [type, item] of rows) await call(`/records/${type}`, item);
  const ws = await call('/fairs/mt_f1/workspace');
  const fm = fairMoney(ws);
  const proc = await call('/procurement/overview');
  assert.equal(proc.fairs.length, 1);
  assert.equal(proc.fairs[0].fairId, 'mt_f1');
  assert.equal(proc.fairs[0].planned, 1000);
  assert.equal(proc.fairs[0].awarded, fm.totais.adjudicado);
  assert.equal(proc.fairs[0].awarded, 600);
  assert.equal(proc.fairs[0].invoiced, 200);
  assert.equal(proc.totals.planned, 1100); // 1000 da feira + 100 sem feira
  const money = await call('/money/overview');
  assert.equal(money.ok, true);
  assert.equal(money.fairs[0].money.totais.adjudicado, 600);
  assert.equal(money.totals.orcamentado, 1100);
  assert.equal(money.totals.saldo, 500);
  assert.equal(money.totals.porPagar, 200);
  // Feira arquivada com orçamento e custo de feira inexistente também contam nos totais
  await call('/records/fair', {
    id: 'mt_f2',
    name: 'Feira Arquivada',
    eventStart: '2026-01-10',
    archived: true,
  });
  await call('/records/budget', { id: 'mt_b3', fairId: 'mt_f2', category: 'Hotel', amount: 500 });
  await call('/records/cost', {
    id: 'mt_c2',
    fairId: 'mt_apagada',
    category: 'Hotel',
    amount: 40,
    costStage: 'Gasto',
  });
  const money2 = await call('/money/overview');
  assert.ok(
    money2.fairs.some((f) => f.fairId === 'mt_f2' && f.money.totais.orcamentado === 500),
    'arquivada',
  );
  assert.equal(money2.totals.orcamentado, 1600);
  assert.equal(money2.totals.gasto, 40);
  assert.equal(money2.totals.comprometido, 640);
  const proc2 = await call('/procurement/overview');
  assert.equal(proc2.totals.planned, 1600);
  assert.equal((await fetch(server.apiUrl + '/money/overview')).status, 401);
} finally {
  await server?.stop();
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log('PASS money-totals-smoke');
