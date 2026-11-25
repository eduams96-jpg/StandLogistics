// Adjudicar uma entidade (camião, cotação, hotel, viagem, rent-a-car) lança/atualiza o custo ligado em Custos.
import { completeCapaItem, ensurePlateReminder, syncTransportRemoval } from '../capa-tasks.js';

// Adjudica diretamente um Transporte (Camião / Cotação), Alojamento (Hotel) ou Viagem sincronizando com o Apuramento de Custos
export async function syncEntityAdjudicationCost(opts = {}) {
  const {
    fairId,
    fair = null,
    rubric,
    rubricKey,
    sourceType,
    entityType,
    sourceId,
    entityId,
    description,
    supplierId = '',
    vendor = '',
    amount = 0,
    adjudicated,
    isAdjudicated,
    costs = [],
    replaceQuoteIds,
    api,
  } = opts;
  const resolvedType = entityType || sourceType || 'entity';
  const resolvedId = String(entityId ?? sourceId ?? '');
  const isAdj =
    isAdjudicated !== undefined ? !!isAdjudicated : adjudicated !== undefined ? !!adjudicated : true;
  const num = Math.max(0, Number(amount) || 0);
  const linked = (costs || []).some(
    (c) => !c.archived && c.linkedEntityType === resolvedType && String(c.linkedEntityId) === resolvedId,
  );
  // Adjudicar sem valor e sem custo ligado conhecido: nada a escrever.
  if (isAdj && num <= 0 && !linked) return null;
  // O servidor aplica as regras (money/adjudication-plan.js) numa transação e nunca apaga nem reescreve
  // um custo com fatura: esse custo fica "Gasto", sem ligação, e vem em `kept`.
  const saved = await api('/adjudications/cost', {
    method: 'POST',
    json: {
      fairId,
      rubricKey: rubricKey || rubric,
      entityType: resolvedType,
      entityId: resolvedId,
      description,
      supplierId,
      vendor,
      amount: num,
      isAdjudicated: isAdj,
      replaceQuoteIds,
    },
  });
  if (saved?.kept?.length && typeof window !== 'undefined')
    window.dispatchEvent(new CustomEvent('sl-invoiced-costs-kept', { detail: { ids: saved.kept } }));
  if (!isAdj || num <= 0) {
    if (!isAdj && (resolvedType === 'truck' || resolvedType === 'freight_quote')) {
      await syncTransportRemoval({ fairId, api }).catch(() => {});
    }
    return null;
  }
  if (resolvedType === 'truck' || resolvedType === 'freight_quote') {
    await completeCapaItem({ fairId, capaId: 'truck_contract', api }).catch(() => {});
    if (saved?.created) await ensurePlateReminder({ fairId, fair, vendor, api }).catch(() => {});
  }
  return saved;
}
