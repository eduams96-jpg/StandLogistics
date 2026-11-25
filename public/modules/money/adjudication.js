// Adjudicar uma entidade (camião, cotação, hotel, viagem, rent-a-car) lança/atualiza o custo ligado em Custos.
import { RUBRICS, RUBRIC_BY_KEY } from './rubrics.js';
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
  const resolvedRubric =
    RUBRIC_BY_KEY[rubricKey || rubric] ||
    RUBRICS.find((r) => r.id === (rubricKey || rubric))?.label ||
    rubric ||
    rubricKey ||
    'Camiões';
  const resolvedType = entityType || sourceType || 'entity';
  const resolvedId = String(entityId ?? sourceId ?? '');
  const isAdj =
    isAdjudicated !== undefined ? !!isAdjudicated : adjudicated !== undefined ? !!adjudicated : true;
  const num = Math.max(0, Number(amount) || 0);

  // `replaceQuoteIds`: só apaga os custos de cotação dessa lista; sem ela apaga todos os outros da feira.
  if (resolvedType === 'freight_quote' && isAdj) {
    const staleQuotes = (costs || []).filter(
      (c) =>
        !c.archived &&
        String(c.fairId) === String(fairId) &&
        c.linkedEntityType === 'freight_quote' &&
        String(c.linkedEntityId) !== resolvedId &&
        (!Array.isArray(replaceQuoteIds) || replaceQuoteIds.map(String).includes(String(c.linkedEntityId))),
    );
    for (const st of staleQuotes) {
      await api('/records/cost/' + encodeURIComponent(st.id), { method: 'DELETE' }).catch(() => {});
    }
  }

  const existing = (costs || []).find(
    (c) => !c.archived && c.linkedEntityType === resolvedType && String(c.linkedEntityId) === resolvedId,
  );
  if (!isAdj || num <= 0) {
    if (existing) {
      await api('/records/cost/' + encodeURIComponent(existing.id), { method: 'DELETE' });
    }
    if (!isAdj && (resolvedType === 'truck' || resolvedType === 'freight_quote')) {
      await syncTransportRemoval({ fairId, api }).catch(() => {});
    }
    return null;
  }
  const payload = {
    ...(existing || {}),
    fairId,
    category: resolvedRubric,
    costStage: 'Adjudicado',
    description: description || `${resolvedRubric} Adjudicado`,
    supplierId: supplierId || '',
    vendor: vendor || '',
    amount: num,
    date: existing?.date || new Date().toISOString().slice(0, 10),
    linkedEntityType: resolvedType,
    linkedEntityId: resolvedId,
  };
  const saved = existing?.id
    ? await api('/records/cost/' + encodeURIComponent(existing.id), { method: 'PATCH', json: payload })
    : await api('/records/cost', { method: 'POST', json: payload });
  if (resolvedType === 'truck' || resolvedType === 'freight_quote') {
    await completeCapaItem({ fairId, capaId: 'truck_contract', api }).catch(() => {});
    if (!existing) await ensurePlateReminder({ fairId, fair, vendor, api }).catch(() => {});
  }
  return saved;
}
