// Adjudicação por perna: awardQuote liga camiões sem custo a dobrar (api falsa em memória).
import assert from 'node:assert/strict';
import { awardQuote } from '../public/modules/transport/award.js';
import { syncEntityAdjudicationCost } from '../public/modules/money/adjudication.js';
import { planAdjudicationCost } from '../public/modules/money/adjudication-plan.js';

const fair = { id: 'f1', eventEnd: '2026-03-15' };

function makeEnv({ quotes = [], trucks = [], costs = [] }) {
  const store = { fair_transport_doc: quotes, truck: trucks, cost: costs };
  let seq = 0;
  const calls = [];
  const api = async (path, opts = {}) => {
    const method = opts.method || 'GET';
    calls.push({ path, method, json: opts.json });
    if (path === '/adjudications/cost') {
      // O mesmo plano que o servidor aplica (app/linked-costs.mjs).
      const plan = planAdjudicationCost(opts.json, { costs: store.cost, invoices: store.invoice || [] });
      let item = null;
      for (const o of plan.ops) {
        const i = store.cost.findIndex((x) => x.id === (o.id || o.cost.id));
        if (o.op === 'delete') store.cost.splice(i, 1);
        else if (i >= 0) store.cost[i] = o.cost;
        else store.cost.push((item = { id: `n${++seq}`, ...o.cost }));
        if (o.main && i >= 0) item = o.cost;
      }
      return { ok: true, item, kept: plan.kept, deleted: plan.deleted, created: plan.created };
    }
    const m = path.match(/^\/records\/([a-z_]+)(?:\/([^/?]+))?/);
    if (!m || !store[m[1]]) return { items: [] };
    const list = store[m[1]];
    const id = m[2] && decodeURIComponent(m[2]);
    if (method === 'POST') {
      const item = { id: `n${++seq}`, ...opts.json };
      list.push(item);
      return { item };
    }
    const i = list.findIndex((x) => x.id === id);
    if (method === 'DELETE') {
      if (i >= 0) list.splice(i, 1);
      return { ok: true };
    }
    if (method === 'PATCH') {
      list[i] = { ...list[i], ...opts.json };
      return { item: list[i] };
    }
    return { items: list };
  };
  const award = (quoteId) =>
    awardQuote({
      fairId: 'f1',
      fair,
      quoteId,
      quotes: store.fair_transport_doc,
      trucks: store.truck,
      costs: store.cost,
      api,
    });
  return { store, api, calls, award };
}
const q = (o) => ({ id: 'q', docType: 'freight_quote', fairId: 'f1', status: 'Recebida', ...o });
const fq = (store) => store.cost.filter((c) => c.linkedEntityType === 'freight_quote');

// Exportação: Merkur fica Recebida; o camião vazio liga-se; 1 custo de 1750 e nenhum custo truck
{
  const env = makeEnv({
    quotes: [
      q({ id: 'teste', carrier: 'teste', supplierId: 's1', exportPrice: 1750, includesReturn: false }),
      q({ id: 'merkur', carrier: 'Merkur', exportPrice: 1200 }),
    ],
    trucks: [{ id: 't1', fairId: 'f1', date: '2026-03-01', status: 'Em Cotação' }],
  });
  const res = await env.award('teste');
  assert.deepEqual(res.linkedTruckIds, ['t1']);
  assert.equal(env.store.fair_transport_doc.find((x) => x.id === 'merkur').status, 'Recebida');
  assert.equal(env.store.fair_transport_doc.find((x) => x.id === 'teste').status, 'Adjudicada');
  assert.equal(env.store.fair_transport_doc.find((x) => x.id === 'teste').carrier, 'teste');
  const t = env.store.truck[0];
  assert.equal(t.quoteId, 'teste');
  assert.equal(t.leg, 'ida');
  assert.equal(t.status, 'Adjudicado');
  assert.equal(t.company, 'teste');
  assert.equal(t.supplierId, 's1');
  assert.equal(fq(env.store).length, 1);
  assert.equal(fq(env.store)[0].amount, 1750);
  assert.equal(env.store.cost.filter((c) => c.linkedEntityType === 'truck').length, 0);
}

// Volta por outra transportadora: A mantém-se Adjudicada e o seu custo
{
  const env = makeEnv({
    quotes: [
      q({ id: 'A', carrier: 'A', exportPrice: 1000, includesReturn: false, status: 'Adjudicada' }),
      q({ id: 'B', carrier: 'B', importPrice: 900 }),
    ],
    costs: [{ id: 'cA', fairId: 'f1', linkedEntityType: 'freight_quote', linkedEntityId: 'A', amount: 1000 }],
    trucks: [
      { id: 'tIda', fairId: 'f1', date: '2026-03-01', quoteId: 'A', leg: 'ida' },
      { id: 'tVolta', fairId: 'f1', date: '2026-03-20' },
    ],
  });
  const res = await env.award('B');
  assert.deepEqual(res.linkedTruckIds, ['tVolta']);
  assert.equal(env.store.fair_transport_doc.find((x) => x.id === 'A').status, 'Adjudicada');
  assert.equal(env.store.fair_transport_doc.find((x) => x.id === 'B').status, 'Adjudicada');
  assert.deepEqual(
    fq(env.store)
      .map((c) => c.amount)
      .sort((a, b) => a - b),
    [900, 1000],
  );
  assert.equal(env.store.truck.find((x) => x.id === 'tIda').quoteId, 'A');
  assert.equal(env.store.truck.find((x) => x.id === 'tVolta').leg, 'volta');
}

// Mesma perna: A recusada e o custo de A apagado
{
  const env = makeEnv({
    quotes: [
      q({ id: 'A', carrier: 'A', exportPrice: 1000, status: 'Adjudicada' }),
      q({ id: 'C', carrier: 'C', exportPrice: 800 }),
    ],
    costs: [{ id: 'cA', fairId: 'f1', linkedEntityType: 'freight_quote', linkedEntityId: 'A', amount: 1000 }],
  });
  await env.award('C');
  assert.equal(env.store.fair_transport_doc.find((x) => x.id === 'A').status, 'Recusada');
  assert.equal(env.store.fair_transport_doc.find((x) => x.id === 'C').status, 'Adjudicada');
  assert.deepEqual(
    fq(env.store).map((c) => c.linkedEntityId),
    ['C'],
  );
  assert.equal(env.store.truck.length, 0, 'não cria camiões');
}

// Mudar a perna para outra cotação: os camiões ligados à cotação recusada passam para a nova
{
  const env = makeEnv({
    quotes: [
      q({ id: 'A', carrier: 'A', exportPrice: 1000, includesReturn: false, status: 'Adjudicada' }),
      q({ id: 'C', carrier: 'C', supplierId: 's9', exportPrice: 800, includesReturn: false }),
    ],
    costs: [{ id: 'cA', fairId: 'f1', linkedEntityType: 'freight_quote', linkedEntityId: 'A', amount: 1000 }],
    trucks: [{ id: 'tA', fairId: 'f1', date: '2026-03-01', quoteId: 'A', leg: 'ida', status: 'Adjudicado' }],
  });
  const res = await env.award('C');
  assert.deepEqual(res.linkedTruckIds, ['tA']);
  assert.equal(env.store.fair_transport_doc.find((x) => x.id === 'A').status, 'Recusada');
  const t = env.store.truck[0];
  assert.equal(t.quoteId, 'C');
  assert.equal(t.status, 'Adjudicado');
}

// Cotação recusada que cobria também a volta: só os camiões das pernas da nova cotação mudam
{
  const env = makeEnv({
    quotes: [
      q({ id: 'A', carrier: 'A', exportPrice: 1000, importPrice: 900, status: 'Adjudicada' }),
      q({ id: 'C', carrier: 'C', exportPrice: 800, includesReturn: false }),
    ],
    costs: [{ id: 'cA', fairId: 'f1', linkedEntityType: 'freight_quote', linkedEntityId: 'A', amount: 1900 }],
    trucks: [
      { id: 'tI', fairId: 'f1', quoteId: 'A', leg: 'ida', status: 'Adjudicado' },
      { id: 'tV', fairId: 'f1', quoteId: 'A', leg: 'volta', status: 'Adjudicado' },
    ],
  });
  await env.award('C');
  assert.equal(env.store.truck.find((x) => x.id === 'tI').quoteId, 'C');
  assert.equal(env.store.truck.find((x) => x.id === 'tV').quoteId, 'A');
}

// Ao religar: a transportadora do camião mantém-se, a vazia recebe a da cotação; camião com custo
// próprio ou de perna não coberta não é tocado (fixa o comportamento atual)
{
  const env = makeEnv({
    quotes: [
      q({ id: 'A', carrier: 'A', exportPrice: 1000, includesReturn: false, status: 'Adjudicada' }),
      q({ id: 'C', carrier: 'Nova', supplierId: 's9', exportPrice: 800, includesReturn: false }),
    ],
    costs: [
      { id: 'cA', fairId: 'f1', linkedEntityType: 'freight_quote', linkedEntityId: 'A', amount: 1000 },
      { id: 'ct', fairId: 'f1', linkedEntityType: 'truck', linkedEntityId: 'tOwn', amount: 500 },
    ],
    trucks: [
      { id: 'tKeep', fairId: 'f1', quoteId: 'A', leg: 'ida', company: 'Minha', supplierId: 's1' },
      { id: 'tEmpty', fairId: 'f1', quoteId: 'A', leg: 'ida' },
      { id: 'tOwn', fairId: 'f1', quoteId: 'A', leg: 'ida', company: 'Própria' },
      { id: 'tVolta', fairId: 'f1', leg: 'volta', company: 'Volta' },
    ],
  });
  const res = await env.award('C');
  assert.deepEqual(res.linkedTruckIds, ['tKeep', 'tEmpty']);
  const t = (id) => env.store.truck.find((x) => x.id === id);
  assert.deepEqual([t('tKeep').company, t('tKeep').supplierId, t('tKeep').quoteId], ['Minha', 's1', 'C']);
  assert.deepEqual([t('tEmpty').company, t('tEmpty').supplierId, t('tEmpty').quoteId], ['Nova', 's9', 'C']);
  assert.equal(t('tOwn').quoteId, 'A');
  assert.equal(t('tOwn').company, 'Própria');
  assert.equal(t('tVolta').quoteId, undefined);
  assert.ok(env.store.cost.some((c) => c.id === 'ct'));
}

// Camião com custo truck próprio: não é ligado e o custo fica
{
  const env = makeEnv({
    quotes: [q({ id: 'A', carrier: 'A', exportPrice: 1000 })],
    trucks: [{ id: 'tc', fairId: 'f1', date: '2026-03-01' }],
    costs: [{ id: 'ct', fairId: 'f1', linkedEntityType: 'truck', linkedEntityId: 'tc', amount: 500 }],
  });
  const res = await env.award('A');
  assert.deepEqual(res.linkedTruckIds, []);
  assert.equal(env.store.truck[0].quoteId, undefined);
  assert.ok(env.store.cost.some((c) => c.id === 'ct'));
}

// Sem replaceQuoteIds: comportamento antigo (apaga os outros custos de cotação da feira)
{
  const env = makeEnv({
    costs: [
      { id: 'c1', fairId: 'f1', linkedEntityType: 'freight_quote', linkedEntityId: 'X', amount: 1 },
      { id: 'c2', fairId: 'f1', linkedEntityType: 'freight_quote', linkedEntityId: 'Y', amount: 2 },
    ],
  });
  const base = {
    fairId: 'f1',
    rubricKey: 'trucks',
    entityType: 'freight_quote',
    entityId: 'Z',
    amount: 3,
    isAdjudicated: true,
  };
  await syncEntityAdjudicationCost({ ...base, costs: env.store.cost, api: env.api });
  assert.deepEqual(
    fq(env.store).map((c) => c.linkedEntityId),
    ['Z'],
  );
  // com a lista: só apaga os indicados
  const env2 = makeEnv({ costs: env.store.cost.slice() });
  env2.store.cost.push({
    id: 'c3',
    fairId: 'f1',
    linkedEntityType: 'freight_quote',
    linkedEntityId: 'W',
    amount: 4,
  });
  await syncEntityAdjudicationCost({
    ...base,
    entityId: 'V',
    replaceQuoteIds: ['W'],
    costs: env2.store.cost.slice(),
    api: env2.api,
  });
  assert.deepEqual(
    fq(env2.store)
      .map((c) => c.linkedEntityId)
      .sort(),
    ['V', 'Z'],
  );
}

// Custo de cotação já faturado: readjudicar a outra cotação mantém-no como "Gasto", sem ligação (auditoria C1)
{
  const env = makeEnv({
    costs: [{ id: 'cf', fairId: 'f1', linkedEntityType: 'freight_quote', linkedEntityId: 'A', amount: 900 }],
  });
  env.store.invoice = [{ id: 'i1', fairId: 'f1', costId: 'cf', amount: 900 }];
  const r = await syncEntityAdjudicationCost({
    fairId: 'f1',
    rubricKey: 'trucks',
    entityType: 'freight_quote',
    entityId: 'B',
    amount: 1000,
    isAdjudicated: true,
    costs: env.store.cost.slice(),
    api: env.api,
  });
  const kept = env.store.cost.find((c) => c.id === 'cf');
  assert.ok(kept, 'o custo faturado não pode ser apagado');
  assert.equal(kept.costStage, 'Gasto');
  assert.equal(kept.linkedEntityType, undefined);
  assert.equal(kept.releasedFrom.id, 'A');
  assert.equal(r.item.linkedEntityId, 'B');
  // e desadjudicar a B (sem fatura) apaga o seu custo
  await syncEntityAdjudicationCost({
    fairId: 'f1',
    rubricKey: 'trucks',
    entityType: 'freight_quote',
    entityId: 'B',
    amount: 0,
    isAdjudicated: false,
    costs: env.store.cost.slice(),
    api: env.api,
  });
  assert.deepEqual(
    env.store.cost.map((c) => c.id),
    ['cf'],
  );
}

console.log('transport-award-smoke: OK');
