// Regras dos custos ligados a entidades adjudicadas (viagem, alojamento, camião, cotação de frete, rent-a-car).
// Puro (sem DOM, sem fetch, sem base de dados): o servidor aplica o plano numa transação
// (app/linked-costs.mjs) e os testes aplicam-no a uma loja em memória.
// Regra central: um custo com fatura nunca é apagado nem reescrito pela adjudicação. Quando a entidade
// deixa de estar adjudicada ou é eliminada, esse custo fica como "Gasto" e perde a ligação.
import { RUBRICS, RUBRIC_BY_KEY } from './rubrics.js';

// Tipo de registo → tipos de ligação (linkedEntityType) que os seus custos usam.
export const LINK_TYPES_BY_RECORD = {
  travel: ['travel'],
  accommodation: ['accommodation'],
  truck: ['truck'],
  fair_transport_doc: ['freight_quote', 'support_van'],
};
// Tipo de ligação → tipo de registo onde a entidade vive (o rent-a-car é um fair_transport_doc 'support_van').
export const RECORD_TYPE_BY_LINK = {
  travel: 'travel',
  accommodation: 'accommodation',
  truck: 'truck',
  freight_quote: 'fair_transport_doc',
  support_van: 'fair_transport_doc',
};

const same = (a, b) => String(a ?? '') === String(b ?? '');
const live = (list) => (Array.isArray(list) ? list.filter((x) => x && !x.archived) : []);

export function costHasInvoice(cost, invoices = []) {
  if (!cost) return false;
  if (cost.invoiceId || cost.invoiceNumber) return true;
  return live(invoices).some((i) => same(i.costId, cost.id));
}

function resolveRubric(rubricKey, rubric) {
  const key = rubricKey || rubric;
  return RUBRIC_BY_KEY[key] || RUBRICS.find((r) => r.id === key)?.label || rubric || rubricKey || 'Camiões';
}

// Retira um custo: apaga-o, ou (se tiver fatura) mantém-no como "Gasto" sem ligação.
function release(cost, invoices, plan, at) {
  if (costHasInvoice(cost, invoices)) {
    const { linkedEntityType, linkedEntityId, linkedQuoteId, ...rest } = cost;
    plan.ops.push({
      op: 'upsert',
      action: 'release_linked_cost',
      cost: {
        ...rest,
        costStage: 'Gasto',
        releasedFrom: { type: linkedEntityType || '', id: String(linkedEntityId ?? ''), at },
      },
    });
    plan.kept.push(String(cost.id));
  } else {
    plan.ops.push({ op: 'delete', id: String(cost.id) });
    plan.deleted.push(String(cost.id));
  }
}

/**
 * Plano para lançar, atualizar ou retirar o custo ligado a uma entidade adjudicada.
 * @param opts { fairId, entityType, entityId, rubricKey|rubric, description, supplierId, vendor, amount,
 *   isAdjudicated, replaceQuoteIds? }
 * @param state { costs, invoices, today: 'AAAA-MM-DD', now: ISO }
 * @returns { ops, kept, deleted, created, existing }
 *   ops: [{ op: 'delete', id } | { op: 'upsert', cost, action, main? }]
 */
export function planAdjudicationCost(opts = {}, { costs = [], invoices = [], today = '', now = '' } = {}) {
  const fairId = String(opts.fairId ?? '');
  const entityType = String(opts.entityType || opts.sourceType || '');
  const entityId = String(opts.entityId ?? opts.sourceId ?? '');
  if (!fairId || !entityType || !entityId) throw new Error('adjudication_reference_required');
  if (!RECORD_TYPE_BY_LINK[entityType]) throw new Error('adjudication_entity_type_invalid');
  const isAdj = opts.isAdjudicated !== undefined ? !!opts.isAdjudicated : opts.adjudicated !== false;
  const amount = Math.max(0, Number(opts.amount) || 0);
  const category = resolveRubric(opts.rubricKey, opts.rubric);
  const plan = { ops: [], kept: [], deleted: [], created: false, existing: null };
  const fairCosts = live(costs).filter((c) => same(c.fairId, fairId));

  if (entityType === 'freight_quote' && isAdj) {
    const only = Array.isArray(opts.replaceQuoteIds) ? opts.replaceQuoteIds.map(String) : null;
    for (const c of fairCosts)
      if (
        c.linkedEntityType === 'freight_quote' &&
        !same(c.linkedEntityId, entityId) &&
        (!only || only.includes(String(c.linkedEntityId)))
      )
        release(c, invoices, plan, now);
  }
  const existing =
    fairCosts.find((c) => c.linkedEntityType === entityType && same(c.linkedEntityId, entityId)) || null;
  plan.existing = existing;
  if (!isAdj || amount <= 0) {
    if (existing) release(existing, invoices, plan, now);
    return plan;
  }
  if (existing && costHasInvoice(existing, invoices)) {
    // Já faturado: o valor e o estado são os da fatura; a adjudicação não os reescreve.
    plan.kept.push(String(existing.id));
    return plan;
  }
  plan.created = !existing;
  plan.ops.push({
    op: 'upsert',
    main: true,
    action: existing ? 'update_adjudication_cost' : 'create_adjudication_cost',
    cost: {
      ...(existing || {}),
      fairId,
      category,
      costStage: 'Adjudicado',
      description: opts.description || `${category} Adjudicado`,
      supplierId: opts.supplierId || '',
      vendor: opts.vendor || '',
      amount,
      date: existing?.date || today,
      linkedEntityType: entityType,
      linkedEntityId: entityId,
    },
  });
  return plan;
}

// Plano para os custos ligados a uma entidade que vai ser eliminada.
export function planLinkedCostsRemoval(recordType, id, { costs = [], invoices = [], now = '' } = {}) {
  const plan = { ops: [], kept: [], deleted: [] };
  const linkTypes = LINK_TYPES_BY_RECORD[recordType] || [];
  for (const c of live(costs))
    if (linkTypes.includes(c.linkedEntityType || '') && same(c.linkedEntityId, id))
      release(c, invoices, plan, now);
  return plan;
}

// Custos que apontam para uma entidade que já não existe.
export function orphanLinkedCosts(byType = {}) {
  const ids = {};
  for (const t of new Set(Object.values(RECORD_TYPE_BY_LINK)))
    ids[t] = new Set((byType[t] || []).map((x) => String(x.id)));
  return live(byType.cost).filter((c) => {
    const t = RECORD_TYPE_BY_LINK[c.linkedEntityType || ''];
    return t && c.linkedEntityId != null && c.linkedEntityId !== '' && !ids[t].has(String(c.linkedEntityId));
  });
}
