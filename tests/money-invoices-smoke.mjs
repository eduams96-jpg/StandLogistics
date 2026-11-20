// Faturas e custos: a mudança de estado (também em massa) respeita todas as faturas do custo, e mover uma
// fatura de um custo para outro recalcula os dois.
import assert from 'node:assert/strict';
import { invoiceStatusPlan } from '../public/modules/procurement-ops.js';
import { syncInvoiceCosts } from '../public/modules/money/invoice-form.js';

const cost = { id: 'c1', fairId: 'f1', amount: 2650, costStage: 'Adjudicado' };
const inv = (id, amount, status, extra = {}) => ({
  id,
  costId: 'c1',
  amount,
  status,
  number: `FT ${id}`,
  adjudicatedAmount: 2650,
  createdAt: `2026-11-0${id === 'a' ? 1 : 2}`,
  ...extra,
});

// Sem a lista de faturas, uma só fatura (regra antiga) mantém-se.
assert.equal(invoiceStatusPlan(inv('a', 1000, 'Aguardando'), cost, 'paid').cost.costStage, 'Gasto');

// Em massa: a 1.ª fatura (sinal) passa a Paga, a 2.ª (restante) ainda Aguardando → o custo NÃO passa a Gasto.
{
  const a = inv('a', 1000, 'Aguardando');
  const b = inv('b', 1650, 'Aguardando', { adjudicatedAmount: 1000 });
  const all = [a, b];
  const p1 = invoiceStatusPlan(a, cost, 'paid', all);
  assert.deepEqual([p1.cost.costStage, p1.cost.amount], ['Adjudicado', 2650]);
  // Aplicado o plano da 1.ª, a 2.ª também Paga → Gasto com a soma.
  Object.assign(a, p1.invoice);
  const p2 = invoiceStatusPlan(b, p1.cost, 'paid', all);
  assert.deepEqual([p2.cost.costStage, p2.cost.amount], ['Gasto', 2650]);
  assert.equal(p2.cost.invoiceId, 'b');
  // Voltar uma das duas a Recebida: já não está tudo liquidado.
  Object.assign(b, p2.invoice);
  const p3 = invoiceStatusPlan(b, p2.cost, 'received', all);
  assert.deepEqual([p3.cost.costStage, p3.cost.amount, p3.cost.invoiceId], ['Adjudicado', 2650, '']);
}

// Mudar a fatura do custo A para o custo B recalcula A e B.
{
  const store = {
    cost: {
      A: { id: 'A', fairId: 'f1', amount: 800, adjudicatedAmount: 1000, costStage: 'Gasto', invoiceId: 'i1' },
      B: { id: 'B', fairId: 'f1', amount: 500, costStage: 'Adjudicado' },
    },
    invoice: [
      { id: 'i1', costId: 'B', amount: 800, status: 'Paga', adjudicatedAmount: 1000, number: 'FT1' },
      { id: 'i2', costId: 'A', amount: 100, status: 'Aguardando', adjudicatedAmount: 1000 },
    ],
  };
  const calls = [];
  const api = async (path, opt = {}) => {
    calls.push(path);
    const m = path.match(/^\/records\/(\w+)(?:\/([^?]+))?(?:\?costId=(.*))?$/);
    const [, type, id, costId] = m;
    if (opt.method === 'PATCH') return ((store[type][id] = opt.json), { item: opt.json });
    if (type === 'invoice') return { items: store.invoice.filter((i) => !costId || i.costId === costId) };
    return { item: store.cost[id] };
  };
  const item = store.invoice[0];
  await syncInvoiceCosts(api, { item, cost: store.cost.B, previousCostId: 'A' });
  // B: a única fatura (Paga) → Gasto 800; A: ficou só a fatura i2 (Aguardando) → Adjudicado 1000.
  assert.deepEqual([store.cost.B.costStage, store.cost.B.amount], ['Gasto', 800]);
  assert.deepEqual(
    [store.cost.A.costStage, store.cost.A.amount, store.cost.A.invoiceId],
    ['Adjudicado', 1000, ''],
  );
  // Sem mudança de custo só se recalcula o custo da fatura.
  calls.length = 0;
  await syncInvoiceCosts(api, { item, cost: store.cost.B, previousCostId: 'B' });
  assert.ok(!calls.some((c) => c.includes('/cost/A')), 'custo A não devia ser tocado');
  // O custo A sem mais faturas volta a Adjudicado com o valor adjudicado.
  store.invoice.splice(1, 1);
  store.cost.A = {
    id: 'A',
    fairId: 'f1',
    amount: 800,
    adjudicatedAmount: 1000,
    costStage: 'Gasto',
    invoiceId: 'i1',
  };
  await syncInvoiceCosts(api, { item, cost: store.cost.B, previousCostId: 'A' });
  assert.deepEqual(
    [store.cost.A.costStage, store.cost.A.amount, store.cost.A.invoiceId],
    ['Adjudicado', 1000, ''],
  );
  // Pede só as faturas de cada custo (filtro no servidor).
  assert.ok(calls.filter((c) => c.startsWith('/records/invoice')).every((c) => /\?costId=/.test(c)));
}
console.log('PASS money-invoices-smoke');
