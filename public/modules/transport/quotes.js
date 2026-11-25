// Cotações de frete: modelo puro (browser e servidor). Cada cotação diz que pernas cobre (ida/volta).
export const FREIGHT_VEHICLE_TYPES = ['1 FTL (13.6 LDM)', 'Grupagem'];

export const FREIGHT_QUOTE_STATUSES = ['Recebida', 'Adjudicada', 'Recusada', 'Expirada'];

const num = (v) => Number(v) || 0;
const round2 = (n) => Math.round(n * 100) / 100;

// A volta vem no preço da ida: o campo `includesReturn` manda; sem ele, deduz-se dos registos antigos
// (só preço de exportação e rota que menciona importação).
export function voltaIncluida(doc) {
  const q = doc || {};
  if (typeof q.includesReturn === 'boolean') return q.includesReturn;
  return num(q.importPrice) === 0 && num(q.exportPrice) > 0 && /import/i.test(String(q.route || ''));
}

// Pernas que a cotação cobre. Sem preços por perna (só priceBase/amount) conta como ida.
export function quoteLegs(doc) {
  const q = doc || {};
  const semPrecoPorPerna = num(q.exportPrice) <= 0 && num(q.importPrice) <= 0;
  const pernas = [];
  if (num(q.exportPrice) > 0 || semPrecoPorPerna) pernas.push('ida');
  if (num(q.importPrice) > 0 || voltaIncluida(q)) pernas.push('volta');
  return pernas;
}

// Preço de cada perna com sobretaxa; uma volta incluída vale 0.
function legPrices(d, priceTotal) {
  const exportPrice = num(d.exportPrice);
  const importPrice = num(d.importPrice);
  const factor = 1 + Math.max(0, num(d.surchargePct)) / 100;
  const semPrecoPorPerna = exportPrice <= 0 && importPrice <= 0;
  return {
    ida: exportPrice > 0 ? round2(exportPrice * factor) : semPrecoPorPerna ? priceTotal : 0,
    volta: voltaIncluida(d) ? 0 : round2(importPrice * factor),
  };
}

export function buildFreightQuotesModel({ transportDocs = [], fair = {}, budget = [] } = {}) {
  const docs = (transportDocs || []).filter((d) => !d.archived && d.docType === 'freight_quote');

  const quotes = docs.map((d) => {
    const exportPrice = Number(d.exportPrice || 0);
    const importPrice = Number(d.importPrice || 0);
    const rawBase = Number(d.priceBase || d.priceTotal || d.amount || 0);
    const priceBase = exportPrice + importPrice > 0 ? exportPrice + importPrice : rawBase;
    const rawLdm = Number(d.ldm || 0);
    const ldmMatch = String(d.vehicleType || '').match(/(\d+(?:[.,]\d+)?)\s*LDM/i);
    const ldm = rawLdm > 0 ? rawLdm : ldmMatch ? Number(ldmMatch[1].replace(',', '.')) : 0;
    const transitDays = Number(d.transitDays || d.estimatedTransitDays || 0);
    const waitingHourCost = Number(d.waitingHourCost || 0);
    const freeWaitingHours = Number(d.freeWaitingHours || 2);
    const extraStopsCost = Number(d.extraStopsCost || 0);
    const actualExtraCosts = Number(d.actualExtraCosts || 0);
    const surchargePct = Math.max(0, Number(d.surchargePct || 0));
    const surchargeValue = Math.round(priceBase * surchargePct) / 100;
    const priceTotal = Math.round((priceBase + surchargeValue) * 100) / 100;
    const pricePerLdm = ldm > 0 && priceTotal > 0 ? round2(priceTotal / ldm) : null;
    const totalCommitted = priceTotal + actualExtraCosts;

    return {
      id: d.id,
      carrier: d.carrier || d.supplierName || 'Transportadora',
      supplierId: d.supplierId || '',
      contactPhone: d.contactPhone || d.phone || '',
      contactEmail: d.contactEmail || d.email || '',
      vehicleType: d.vehicleType || '1 FTL (13.6 LDM)',
      ldm,
      route: d.route || `${fair.city || 'Destino'} (Exportação / Importação)`,
      exportPrice: exportPrice || (importPrice === 0 ? priceBase : 0),
      importPrice,
      priceBase,
      surchargePct,
      surchargeValue,
      priceTotal,
      pricePerLdm,
      tollsIncluded: d.tollsIncluded !== false,
      transitDays,
      waitingHourCost,
      freeWaitingHours,
      extraStopsCost,
      actualExtraCosts,
      totalCommitted,
      status: d.status || 'Recebida',
      validUntil: d.validUntil || '',
      notes: d.notes || '',
      truckId: d.truckId || '',
      pernas: quoteLegs(d),
      voltaIncluida: voltaIncluida(d),
      precoPerna: legPrices(d, priceTotal),
    };
  });

  const validQuotes = quotes.filter((q) => q.priceTotal > 0);
  const minPrice = validQuotes.length ? Math.min(...validQuotes.map((q) => q.priceTotal)) : 0;
  const candidateQuotes = validQuotes.filter((q) => q.status !== 'Recusada' && q.status !== 'Expirada');
  const pool = candidateQuotes.length ? candidateQuotes : validQuotes;
  const bestQuote = [...pool].sort((a, b) => {
    if (Math.abs(a.priceTotal - b.priceTotal) > 0.01) return a.priceTotal - b.priceTotal;
    if (Math.abs((b.ldm || 0) - (a.ldm || 0)) > 0.01) return (b.ldm || 0) - (a.ldm || 0);
    const ta = a.transitDays > 0 ? a.transitDays : 9999;
    const tb = b.transitDays > 0 ? b.transitDays : 9999;
    return ta - tb;
  })[0];
  const bestQuoteId = bestQuote ? bestQuote.id : '';
  const minTransit = validQuotes.filter((q) => q.transitDays > 0).length
    ? Math.min(...validQuotes.filter((q) => q.transitDays > 0).map((q) => q.transitDays))
    : 0;

  const awardedQuote = quotes.find((q) => q.status === 'Adjudicada') || null;
  const transportBudget = (budget || [])
    .filter((b) => !b.archived && /transp|frete|cami|tir/i.test(`${b.category || ''} ${b.description || ''}`))
    .reduce((s, b) => s + Number(b.amount || 0), 0);

  return {
    fairName: fair.name || 'Feira',
    fairCity: fair.city || '',
    fairVenue: fair.venue || '',
    quotes,
    awardedQuote,
    minPrice,
    bestQuoteId,
    minTransit,
    transportBudget,
    totalQuotes: quotes.length,
    awardedCost: awardedQuote ? awardedQuote.totalCommitted : 0,
  };
}
