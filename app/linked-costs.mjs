// Aplica, numa só transação, as regras de public/modules/money/adjudication-plan.js aos custos ligados
// a viagens, alojamentos, camiões, cotações de frete e rent-a-car.
import { atomicMutation, listRecords, getRecord, upsertRecord, deleteRecord } from './db.mjs';
import {
  LINK_TYPES_BY_RECORD,
  planAdjudicationCost,
  planLinkedCostsRemoval,
} from '../public/modules/money/adjudication-plan.js';
import { localDay } from '../public/modules/fair-status/text.js';

export { LINK_TYPES_BY_RECORD };
export { orphanLinkedCosts } from '../public/modules/money/adjudication-plan.js';

function applyPlan(plan, userId) {
  let item = null;
  for (const o of plan.ops) {
    if (o.op === 'delete') deleteRecord('cost', o.id, userId);
    else {
      const saved = upsertRecord('cost', o.cost, userId, o.action || 'upsert');
      if (o.main) item = saved;
    }
  }
  return item;
}

// Devolve { item, kept, deleted, created }: `kept` são custos com fatura que ficaram como "Gasto".
export function syncAdjudicationCost(opts = {}, userId = null) {
  return atomicMutation(() => {
    const fairId = String(opts.fairId ?? '');
    const plan = planAdjudicationCost(opts, {
      costs: fairId ? listRecords('cost', { fairId }) : [],
      invoices: listRecords('invoice'),
      today: localDay(),
      now: new Date().toISOString(),
    });
    const item =
      applyPlan(plan, userId) || (plan.kept.includes(String(plan.existing?.id)) ? plan.existing : null);
    return { item, kept: plan.kept, deleted: plan.deleted, created: plan.created };
  }, 'adjudication_cost');
}

// Elimina uma entidade operacional e trata os custos ligados. Devolve null se não existir.
export function deleteWithLinkedCosts(type, id, userId = null) {
  return atomicMutation(() => {
    if (!getRecord(type, id)) return null;
    const plan = planLinkedCostsRemoval(type, id, {
      costs: listRecords('cost'),
      invoices: listRecords('invoice'),
      now: new Date().toISOString(),
    });
    applyPlan(plan, userId);
    deleteRecord(type, id, userId);
    return { kept: plan.kept, deleted: plan.deleted };
  }, `delete_linked_${type}`);
}
