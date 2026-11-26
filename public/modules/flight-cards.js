// Cartões de voo da Deslocações da Equipa: um voo, várias pessoas (puro, sem DOM).

const LEGS = [
  { key: 'out', type: 'Voo Ida', label: 'Ida' },
  { key: 'ret', type: 'Voo Volta', label: 'Volta' },
];
const round2 = (n) => Math.round(n * 100) / 100;
const str = (v) => String(v ?? '').trim();
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
let seq = 0;
const newId = () => `card-${Date.now().toString(36)}-${(seq++).toString(36)}`;

function mode(values) {
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
  let best = null;
  let bestN = 0;
  for (const [v, n] of counts) {
    if (n > bestN) {
      best = v;
      bestN = n;
    }
  }
  return best ?? 0;
}

export function cardsFromTravels(travels = []) {
  const cards = [];
  for (const t of travels) {
    const leg = t.type === 'Voo Ida' ? 'out' : t.type === 'Voo Volta' ? 'ret' : null;
    if (!leg) continue;
    const workerIds = (t.workerIds || []).map(String);
    const passengerPrices = {};
    for (const [w, p] of Object.entries(t.passengerPrices || {})) if (num(p) > 0) passengerPrices[w] = num(p);
    const fromPrices = workerIds.map((w) => passengerPrices[w]).filter((p) => p > 0);
    const price = fromPrices.length
      ? mode(fromPrices)
      : workerIds.length
        ? round2(num(t.costAmount) / workerIds.length)
        : 0;
    cards.push({
      id: t.id ? String(t.id) : newId(),
      leg,
      recordId: t.id ? String(t.id) : null,
      flightNumber: str(t.flightNumber),
      date: str(t.date),
      origin: str(t.origin ?? t.from),
      stopover: str(t.stopover),
      ...(t.stopoverDetail ? { stopoverDetail: { ...t.stopoverDetail } } : {}),
      destination: str(t.destination ?? t.to),
      time: str(t.time),
      arrivalTime: str(t.arrivalTime),
      company: str(t.company),
      ref: str(t.ref),
      supplierId: str(t.supplierId),
      price,
      passengerPrices,
      baggage: { ...(t.passengerBaggage || {}) },
      workerIds,
      passengerStatus: { ...(t.passengerStatus || {}) },
      adjudicated: t.status === 'Adjudicado',
      costLinked: num(t.adjudicatedCost) > 0 || Boolean(t.costId),
    });
  }
  return cards;
}

export function cardTotal(card) {
  return round2((card.workerIds || []).reduce((s, w) => s + num(card.passengerPrices?.[w] ?? card.price), 0));
}

export function legsFromCards(cards = []) {
  return LEGS.map((l) => ({
    ...l,
    groups: cards
      .filter((c) => c.leg === l.key)
      .map((c) => {
        const passengerPrices = {};
        for (const w of c.workerIds) {
          const p = num(c.passengerPrices?.[w] ?? c.price);
          if (p > 0) passengerPrices[w] = p;
        }
        return {
          flightNumber: c.flightNumber,
          date: c.date,
          origin: c.origin,
          stopover: c.stopover || '',
          ...(c.stopoverDetail ? { stopoverDetail: c.stopoverDetail } : {}),
          destination: c.destination,
          time: c.time,
          arrivalTime: c.arrivalTime,
          adjudicated: Boolean(c.adjudicated),
          workerIds: [...c.workerIds],
          baggage: { ...(c.baggage || {}) },
          passengerPrices,
          legTotal: cardTotal({ ...c, passengerPrices }),
        };
      }),
  }));
}

const norm = (v) => str(v).toLowerCase();
const flightKey = (c) => [c.leg, c.date, c.flightNumber, c.origin, c.destination].map(norm).join('|');

export function mergeableGroups(cards = []) {
  const by = new Map();
  for (const c of cards) {
    if (c.adjudicated || c.costLinked) continue;
    const k = flightKey(c);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(c.id);
  }
  return [...by.values()].filter((ids) => ids.length > 1);
}

export function mergeCards(cards = [], ids = []) {
  const set = new Set(ids);
  const picked = cards.filter((c) => set.has(c.id));
  if (picked.length < 2) return cards;
  const first = picked[0];
  const workerIds = [];
  const perWorker = {};
  const baggage = {};
  const passengerStatus = {};
  for (const c of picked) {
    for (const w of c.workerIds) {
      if (!workerIds.includes(w)) workerIds.push(w);
      perWorker[w] ??= num(c.passengerPrices?.[w] ?? c.price);
    }
    Object.assign(baggage, c.baggage);
    Object.assign(passengerStatus, c.passengerStatus);
  }
  const price = mode(Object.values(perWorker).filter((p) => p > 0));
  const passengerPrices = {};
  for (const [w, p] of Object.entries(perWorker)) if (p > 0 && p !== price) passengerPrices[w] = p;
  const uniq = (key) => [...new Set(picked.map((c) => str(c[key])).filter(Boolean))];
  const absorbedRecordIds = picked
    .slice(1)
    .map((c) => c.recordId)
    .filter(Boolean);
  const mergedCard = {
    ...first,
    company: uniq('company').join(' / '),
    ref: uniq('ref').join(' / '),
    supplierId: first.supplierId || uniq('supplierId')[0] || '',
    price,
    passengerPrices,
    baggage,
    workerIds,
    passengerStatus,
    absorbedRecordIds,
  };
  const out = [];
  for (const c of cards) {
    if (c.id === first.id) out.push(mergedCard);
    else if (!set.has(c.id)) out.push(c);
  }
  return out;
}

export function inverseCards(cards = []) {
  return cards
    .filter((c) => c.leg === 'out')
    .map((c) => ({
      id: newId(),
      leg: 'ret',
      recordId: null,
      flightNumber: '',
      date: '',
      origin: c.destination,
      stopover: '',
      destination: c.origin,
      time: '',
      arrivalTime: '',
      company: c.company,
      ref: '',
      supplierId: c.supplierId,
      price: c.price,
      passengerPrices: { ...(c.passengerPrices || {}) },
      baggage: { ...(c.baggage || {}) },
      workerIds: [...c.workerIds],
      passengerStatus: {},
      adjudicated: false,
      costLinked: false,
    }));
}

export function boardSummary(cards = [], teamIds = [], rooms = 0) {
  const team = teamIds.map(String);
  const has = (leg) => new Set(cards.filter((c) => c.leg === leg).flatMap((c) => c.workerIds));
  const outSet = has('out');
  const retSet = has('ret');
  return {
    people: team.length,
    withOut: team.filter((w) => outSet.has(w)).length,
    withoutOut: team.filter((w) => !outSet.has(w)),
    withoutRet: team.filter((w) => !retSet.has(w)),
    rooms: Array.isArray(rooms) ? rooms.length : num(rooms),
    total: round2(cards.reduce((s, c) => s + cardTotal(c), 0)),
  };
}
