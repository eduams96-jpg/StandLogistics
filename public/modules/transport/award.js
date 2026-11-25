// Adjudicar uma cotação de frete por perna: recusa só as cotações que cobrem a mesma perna,
// lança um custo por cotação e liga os camiões livres dessa perna sem criar um segundo custo.
import { syncEntityAdjudicationCost } from '../money/adjudication.js';
import { buildFreightQuotesModel, quoteLegs } from './quotes.js';
import { truckLeg } from './legs.js';

const patch = (api, type, id, json) =>
  api(`/records/${type}/${encodeURIComponent(id)}`, { method: 'PATCH', json });

// quotes: registos `fair_transport_doc` em bruto. Devolve { linkedTruckIds }.
export async function awardQuote({
  fairId,
  fair = {},
  quoteId,
  quotes = [],
  trucks = [],
  costs = [],
  api,
} = {}) {
  const docs = (quotes || []).filter((d) => !d.archived && d.docType === 'freight_quote');
  const doc = docs.find((d) => String(d.id) === String(quoteId));
  if (!doc) return { linkedTruckIds: [] };
  const model = buildFreightQuotesModel({ transportDocs: docs, fair });
  const target = model.quotes.find((q) => String(q.id) === String(quoteId));
  const legs = quoteLegs(doc);

  const refused = docs.filter(
    (d) => d.id !== doc.id && d.status === 'Adjudicada' && quoteLegs(d).some((l) => legs.includes(l)),
  );
  await patch(api, 'fair_transport_doc', doc.id, { ...doc, status: 'Adjudicada' });
  for (const d of refused) await patch(api, 'fair_transport_doc', d.id, { ...d, status: 'Recusada' });

  if (!fairId) return { linkedTruckIds: [] };
  await syncEntityAdjudicationCost({
    fairId,
    fair,
    rubricKey: 'trucks',
    entityType: 'freight_quote',
    entityId: doc.id,
    supplierId: target.supplierId,
    vendor: target.carrier,
    description: `Frete ${target.carrier} (${target.vehicleType}${target.ldm ? ` - ${target.ldm} LDM` : ''})`,
    amount: target.priceTotal,
    isAdjudicated: true,
    costs,
    replaceQuoteIds: refused.map((d) => String(d.id)),
    api,
  });

  const hasTruckCost = (t) =>
    (costs || []).some(
      (c) => !c.archived && c.linkedEntityType === 'truck' && String(c.linkedEntityId) === String(t.id),
    );
  const refusedIds = refused.map((d) => String(d.id));
  const linkedTruckIds = [];
  for (const leg of legs) {
    for (const t of trucks || []) {
      // Livres, ou ligados a uma cotação que acabou de ser recusada (a perna mudou de cotação).
      const free = !t.quoteId || refusedIds.includes(String(t.quoteId));
      if (t.archived || !free || linkedTruckIds.includes(t.id)) continue;
      if (truckLeg(t, fair) !== leg || hasTruckCost(t)) continue;
      await patch(api, 'truck', t.id, {
        ...t,
        quoteId: doc.id,
        leg,
        status: 'Adjudicado',
        company: t.company || target.carrier,
        supplierId: t.supplierId || target.supplierId,
      });
      linkedTruckIds.push(t.id);
    }
  }
  return { linkedTruckIds };
}
