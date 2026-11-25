// Modelo único do transporte de uma feira: por perna (ida = exportação, volta = importação) diz onde
// está: cotações → adjudicação → camião → documentos. A ficha e o "O que falta" leem-no.
// Puro (sem DOM, sem fetch): browser e servidor (Node ESM). Forma: spec 2026-11-18-redesign-2c §3 e §8.
import { active, day } from '../fair-status/text.js';
import { buildFreightQuotesModel } from './quotes.js';
import { truckLeg, transportDocKind } from './legs.js';

const LEGS = ['ida', 'volta'];
const num = (v) => Number(v) || 0;
const str = (v) => String(v ?? '').trim();
const isLiveQuote = (q) => q.status !== 'Recusada' && q.status !== 'Expirada';
const loadDate = (truck) => day(truck.loadingDate ?? truck.date);
const carrier = (truck) => str(truck.carrier || truck.supplierName || truck.company);
const value = (truck) => num(truck.price ?? truck.costAmount);
const SERVICE = { ida: /^export/i, volta: /^import/i };

const inFair = (fid) => (x) => !fid || x.fairId == null || x.fairId === '' || String(x.fairId) === fid;

function docOf(td) {
  return {
    id: td.id,
    tipo: str(td.docType),
    ref: str(td.ref),
    matricula: str(td.plate),
    validoAte: day(td.validUntil || td.expiryDate),
    truckId: td.truckId == null ? '' : String(td.truckId),
  };
}

function legDate(leg, trucks, fair) {
  const first = trucks.find(loadDate);
  if (first) return loadDate(first);
  const rows = Array.isArray(fair.adjudicationTable) ? fair.adjudicationTable : [];
  const row = rows.find((r) => SERVICE[leg].test(str(r && r.service)));
  return row ? day(row.loadDate) : '';
}

/**
 * @param {object} data objeto da ficha: fair, truck, fair_transport_doc, cost
 * @param {{today?: string}} [opts]
 */
export function fairTransport(data, opts = {}) {
  void opts;
  const d = data || {};
  const fair = d.fair || {};
  const fid = fair.id == null ? '' : String(fair.id);
  const belongs = inFair(fid);
  const trucks = active(d.truck).filter(belongs);
  const docs = active(d.fair_transport_doc).filter(belongs);
  const costs = active(d.cost).filter(belongs);

  const quotes = buildFreightQuotesModel({ transportDocs: docs, fair }).quotes;
  const liveQuotes = quotes.filter(isLiveQuote);
  const truckIds = new Set(trucks.map((t) => String(t.id)));

  const kinds = docs.map((x) => [x, transportDocKind(x)]);
  const transportDocs = kinds.filter(([, k]) => k === 'documento').map(([x]) => x);
  const claims = kinds.filter(([, k]) => k === 'dano').map(([x]) => x);

  const docsByTruck = new Map();
  const documentosGerais = [];
  for (const td of transportDocs) {
    const tid = td.truckId == null ? '' : String(td.truckId);
    if (tid && truckIds.has(tid)) {
      if (!docsByTruck.has(tid)) docsByTruck.set(tid, []);
      docsByTruck.get(tid).push(docOf(td));
    } else documentosGerais.push(docOf(td));
  }

  // Só um camião adjudicado SEM cotação conta como adjudicação via camião (§8.4).
  const linked = (t) => t.quoteId != null && String(t.quoteId) !== '';
  // ... e só conta como adjudicado pela cotação se ela cobrir a perna do camião.
  const awardedLegs = new Map(
    liveQuotes.filter((q) => q.status === 'Adjudicada').map((q) => [String(q.id), q.pernas]),
  );
  const linkedAwarded = (t, leg) => linked(t) && !!awardedLegs.get(String(t.quoteId))?.includes(leg);

  const pernas = {};
  for (const leg of LEGS) {
    const legTrucks = trucks.filter((t) => truckLeg(t, fair) === leg);
    const covering = liveQuotes.filter((q) => q.pernas.includes(leg));
    const awarded = covering.find((q) => q.status === 'Adjudicada');
    const byTruck = legTrucks.find((t) => t.status === 'Adjudicado' && !linked(t));
    let adjudicacao = null;
    if (awarded) {
      const lt = legTrucks.find((t) => linked(t) && String(t.quoteId) === String(awarded.id));
      adjudicacao = {
        via: 'cotacao',
        quoteId: awarded.id,
        truckId: lt ? lt.id : '',
        transportadora: awarded.carrier,
        valor: awarded.precoPerna[leg],
        incluida: leg === 'volta' && !!awarded.voltaIncluida,
      };
    } else if (byTruck) {
      adjudicacao = {
        via: 'camiao',
        quoteId: '',
        truckId: byTruck.id,
        transportadora: carrier(byTruck),
        valor: value(byTruck),
        incluida: false,
      };
    }
    const legVia = !!adjudicacao && adjudicacao.via === 'cotacao';
    const camioes = legTrucks.map((t) => {
      const viaCotacao = legVia && (!linked(t) || linkedAwarded(t, leg));
      return {
        id: t.id,
        transportadora: carrier(t),
        matricula: str(t.plate),
        motorista: str(t.driver),
        data: loadDate(t),
        hora: str(t.time),
        adjudicado: linked(t) ? linkedAwarded(t, leg) : t.status === 'Adjudicado' || viaCotacao,
        viaCotacao,
        documentos: docsByTruck.get(String(t.id)) || [],
        valor: value(t),
      };
    });
    const aplicavel =
      leg === 'ida' ||
      covering.length > 0 ||
      camioes.length > 0 ||
      !!(day(fair.dismantleStart) || day(fair.dismantleEnd));
    let estado = 'sem_transporte';
    if (adjudicacao) estado = camioes.length && camioes.every((c) => c.matricula) ? 'pronto' : 'adjudicado';
    else if (covering.length || camioes.length) estado = 'em_cotacao';
    const prices = covering.map((q) => q.precoPerna[leg]).filter((p) => p > 0);
    pernas[leg] = {
      perna: leg,
      aplicavel,
      cotacoes: covering.length,
      melhorPreco: prices.length ? Math.min(...prices) : 0,
      adjudicacao,
      camioes,
      estado,
      data: legDate(leg, legTrucks, fair),
    };
  }

  // Custo a dobrar: custo de uma cotação e custo de um camião numa perna que essa cotação cobre.
  const truckCosts = costs.filter((c) => c.linkedEntityType === 'truck');
  const custoADobrar = costs
    .filter((c) => c.linkedEntityType === 'freight_quote')
    .some((c) => {
      const q = liveQuotes.find(
        (x) => x.status === 'Adjudicada' && String(x.id) === String(c.linkedEntityId),
      );
      if (!q) return false;
      return truckCosts.some((tc) => {
        const t = trucks.find((x) => String(x.id) === String(tc.linkedEntityId));
        return !!t && q.pernas.includes(truckLeg(t, fair));
      });
    });

  const allTrucks = LEGS.flatMap((leg) => pernas[leg].camioes);
  const semMatricula = LEGS.flatMap((leg) => (pernas[leg].adjudicacao ? pernas[leg].camioes : [])).filter(
    (c) => !c.matricula,
  ).length;

  return {
    pernas,
    cotacoes: quotes,
    documentosGerais,
    danos: {
      total: claims.length,
      abertos: claims.filter((c) => /Pendente|Enviada/.test(str(c.status) || 'Pendente / Em Peritagem'))
        .length,
    },
    carrinhas: kinds.filter(([, k]) => k === 'carrinha').length,
    recinto: kinds.filter(([, k]) => k === 'recinto').length,
    custoADobrar,
    totais: {
      camioes: allTrucks.length,
      porAdjudicar: LEGS.filter((l) => pernas[l].aplicavel && pernas[l].estado === 'em_cotacao').length,
      semMatricula,
      semDocumento: allTrucks.filter((c) => c.adjudicado && c.matricula && !c.documentos.length).length,
      cotacoesSemDecisao: liveQuotes.filter((q) => q.status !== 'Adjudicada').length,
    },
  };
}
