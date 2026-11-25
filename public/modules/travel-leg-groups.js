// Quadro Único Deslocações: agrupamento de voos, opções de mala e escalas com adjudicação por linha (puro, sem DOM).

export const BAGGAGE_OPTIONS = ['Mala de Porão', 'Mala de Cabine', 'Só Mochila'];
export const BAGGAGE_SHORT = {
  'Mala de Porão': 'Porão',
  'Mala de Cabine': 'Cabine',
  'Só Mochila': 'Mochila',
};

export function composeStopoverText(v = {}) {
  const via = String(v.via || '').trim();
  const vf = String(v.viaFlight || '').trim();
  const vt = String(v.viaTime || '').trim();
  const va = String(v.viaArrival || '').trim();
  if (!via && !vf && !vt && !va) return '';
  const times = [vt, va].filter(Boolean).join('→');
  const tail = [vf, times].filter(Boolean).join(' ');
  return tail && via ? `${via} (${tail})` : via || tail;
}

// Agrupa linhas com mesmo voo/data/origem/escala/destino/horário e mesmo estado `adjudicated`.
// Permite múltiplas linhas por pessoa (ex.: voo extra de regresso antecipado).
export function groupTravelLegs(rows = [], leg = 'out') {
  const groups = new Map();
  for (const r of rows) {
    const v = r[leg] || {};
    if (!r.workerId || !v.date) continue;
    const stopover = composeStopoverText(v);
    const adjudicated = Boolean(r.adjudicated);
    const key = [v.flight, v.date, v.from, stopover, v.to, v.time, v.arrivalTime, adjudicated ? '1' : '0']
      .map((x) =>
        String(x || '')
          .trim()
          .toLowerCase(),
      )
      .join('|');
    if (!groups.has(key)) {
      const hasDetail = Boolean(v.viaFlight || v.viaTime || v.viaArrival);
      groups.set(key, {
        flightNumber: String(v.flight || '').trim(),
        date: v.date,
        origin: String(v.from || '').trim(),
        stopover,
        ...(hasDetail
          ? {
              stopoverDetail: {
                airport: String(v.via || '').trim(),
                flight: String(v.viaFlight || '').trim(),
                time: String(v.viaTime || '').trim(),
                arrivalTime: String(v.viaArrival || '').trim(),
              },
            }
          : {}),
        destination: String(v.to || '').trim(),
        time: v.time || '',
        arrivalTime: String(v.arrivalTime || '').trim(),
        adjudicated,
        workerIds: [],
        baggage: {},
        passengerPrices: {},
        legTotal: 0,
      });
    }
    const g = groups.get(key);
    const wid = String(r.workerId);
    if (!g.workerIds.includes(wid)) g.workerIds.push(wid);
    if (v.bag) g.baggage[wid] = String(v.bag).trim();
    const p = Number(r.prices?.[leg] || 0);
    if (p > 0) {
      g.passengerPrices[wid] = p;
      g.legTotal = Math.round(Object.values(g.passengerPrices).reduce((a, b) => a + b, 0) * 100) / 100;
    }
  }
  return [...groups.values()];
}
