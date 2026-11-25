import { atomicMutation, deleteRecord, getRecord, listRecords, upsertRecord } from './db.mjs';
import { RUBRIC_BY_KEY } from '../public/modules/money/rubrics.js';
import { buildFreightQuotesModel, quoteLegs } from '../public/modules/transport/quotes.js';
import { truckLeg } from '../public/modules/transport/legs.js';
import { QI_CAPA_ITEMS } from '../public/modules/fair-quality-impact.js';

function freightCostQuote(cost) {
  if (cost.linkedEntityType === 'freight_quote') return cost.linkedEntityId;
  if (!cost.linkedEntityType) return cost.linkedQuoteId;
  return null;
}

function isCommitment(cost) {
  return (
    !cost.invoiceId &&
    !cost.invoiceNumber &&
    (cost.costStage === 'Adjudicado' || (!cost.costStage && cost.linkedQuoteId))
  );
}

export function awardFreightQuote(fairId, quoteId, userId) {
  return atomicMutation(() => {
    const fair = getRecord('fair', fairId);
    const docs = listRecords('fair_transport_doc', { fairId }).filter(
      (doc) => doc.docType === 'freight_quote',
    );
    const quote = docs.find((doc) => doc.id === quoteId);
    if (!fair || fair.archived || !quote) return null;
    const { quotes } = buildFreightQuotesModel({ transportDocs: [quote], fair });
    const target = quotes[0];
    if (!Number.isFinite(target.priceTotal) || target.priceTotal < 0)
      throw new Error('invalid_freight_price');
    const otherAwards = docs.filter(
      (doc) =>
        doc.id !== quoteId &&
        doc.status === 'Adjudicada' &&
        quoteLegs(doc).some((leg) => target.pernas.includes(leg)),
    );
    const replaced = new Set(otherAwards.map((doc) => doc.id));

    upsertRecord('fair_transport_doc', { ...quote, status: 'Adjudicada' }, userId, 'award_freight');
    for (const doc of otherAwards) {
      upsertRecord('fair_transport_doc', { ...doc, status: 'Recusada' }, userId, 'replace_freight_award');
    }

    const costs = listRecords('cost', { fairId });
    for (const cost of costs.filter(
      (entry) => replaced.has(freightCostQuote(entry)) && isCommitment(entry),
    )) {
      deleteRecord('cost', cost.id, userId);
    }
    const linked = costs.filter((cost) => freightCostQuote(cost) === quoteId);
    const commitments = linked.filter(isCommitment);
    const reimbursedOrInvoiced = linked.some((cost) => !isCommitment(cost));
    if (target.priceTotal > 0 && !reimbursedOrInvoiced) {
      upsertRecord(
        'cost',
        {
          ...commitments[0],
          fairId,
          category: RUBRIC_BY_KEY.trucks,
          description: 'Frete ' + target.carrier,
          costStage: 'Adjudicado',
          supplierId: target.supplierId,
          supplierName: target.carrier,
          vendor: target.carrier,
          amount: target.priceTotal,
          date: commitments[0]?.date || new Date().toISOString().slice(0, 10),
          linkedEntityType: 'freight_quote',
          linkedEntityId: quoteId,
          linkedQuoteId: quoteId,
        },
        userId,
        'award_freight_cost',
      );
    }
    for (const cost of commitments.slice(target.priceTotal > 0 && !reimbursedOrInvoiced ? 1 : 0)) {
      deleteRecord('cost', cost.id, userId);
    }

    for (const truck of listRecords('truck', { fairId })) {
      const leg = truckLeg(truck, fair);
      const independentCost = costs.some(
        (cost) => cost.linkedEntityType === 'truck' && cost.linkedEntityId === truck.id,
      );
      if (independentCost || (truck.quoteId && !replaced.has(truck.quoteId))) continue;
      if (target.pernas.includes(leg)) {
        upsertRecord(
          'truck',
          { ...truck, leg, status: 'Adjudicado', quoteId, company: truck.company || target.carrier },
          userId,
          'link_freight_truck',
        );
      } else if (replaced.has(truck.quoteId)) {
        upsertRecord(
          'truck',
          { ...truck, status: 'Em cotação', quoteId: '' },
          userId,
          'unlink_freight_truck',
        );
      }
    }

    const item = QI_CAPA_ITEMS.find((entry) => entry.id === 'truck_contract');
    const requirement = listRecords('requirement', { fairId }).find((entry) => entry.qiCapaId === item.id);
    upsertRecord(
      'requirement',
      {
        category: item.group,
        title: item.label,
        owner: 'Nós',
        ...requirement,
        fairId,
        qiCapaId: item.id,
        state: 'Concluída',
        completed: true,
      },
      userId,
      'complete_freight_requirement',
    );

    return { quoteId, priceTotal: target.priceTotal };
  }, 'award_freight');
}
