// Cartões de voo da Deslocações da Equipa: um voo, várias pessoas (puro, sem DOM).

const LEGS = [
  { key: 'out', type: 'Voo Ida', label: 'Ida' },
  { key: 'ret', type: 'Voo Volta', label: 'Volta' },
];
const round2 = (n) => Math.round(n * 100) / 100;
const str = (v) => String(v ?? '').trim();
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
// Preço escrito (também 0 explícito); vazio/null = sem preço próprio.
const given = (v) => v !== '' && v != null && Number.isFinite(Number(v)) && Number(v) >= 0;
const own = (prices, w) => Boolean(prices) && Object.hasOwn(prices, w) && given(prices[w]);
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

// Um campo de data/hora só aceita valores reais: «2026-13-01», «2026-02-30» ou «25:00» ficam em texto.
// Verifica os números (sem Date, que rebenta com «2026-13-01»).
export function validDateTime(kind, v) {
  const s = String(v ?? '');
  if (kind === 'date') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return false;
    const [y, mo, d] = m.slice(1).map(Number);
    return mo >= 1 && mo <= 12 && d >= 1 && d <= new Date(Date.UTC(y, mo, 0)).getUTCDate();
  }
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  return Boolean(m) && Number(m[1]) < 24 && Number(m[2]) < 60 && Number(m[3] ?? 0) < 60;
}

export function cardsFromTravels(travels = []) {
  const cards = [];
  for (const t of travels) {
    const leg = t.type === 'Voo Ida' ? 'out' : t.type === 'Voo Volta' ? 'ret' : null;
    if (!leg) continue;
    // Registos antigos só com workerId (sem workerIds) também são uma pessoa no voo.
    const workerIds = [
      ...new Set((t.workerIds?.length ? t.workerIds : [t.workerId]).filter(Boolean).map(String)),
    ];
    const written = {};
    // Cêntimos como no ecrã (33.333 → 33.33): um cartão em que não se mexeu compara igual ao registo.
    for (const w of workerIds) if (own(t.passengerPrices, w)) written[w] = round2(num(t.passengerPrices[w]));
    const fromPrices = Object.values(written).filter((p) => p > 0);
    let price = 0;
    const passengerPrices = {};
    if (fromPrices.length) {
      price = mode(fromPrices);
      // Preço próprio só quando é diferente do preço do voo (um 0 explícito também conta).
      for (const [w, p] of Object.entries(written)) if (p !== price) passengerPrices[w] = p;
    } else {
      for (const [w, p] of Object.entries(written)) passengerPrices[w] = p;
      const rest = workerIds.filter((w) => !(w in passengerPrices));
      const cost = num(t.costAmount);
      // Sem preços por pessoa: preço = custo ÷ pessoas. Os cêntimos que não dividem certo não viram
      // «preço próprio» de ninguém; ao gravar sem mudar pessoas/preços o custo do registo mantém-se.
      if (rest.length && cost > 0) price = round2(cost / rest.length);
    }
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
      costAmount: num(t.costAmount),
    });
  }
  return cards;
}

const personPrice = (card, w) => num(own(card.passengerPrices, w) ? card.passengerPrices[w] : card.price);

export function cardTotal(card) {
  return round2((card.workerIds || []).reduce((s, w) => s + personPrice(card, w), 0));
}

// Valor a mostrar: o do registo enquanto as pessoas e os preços forem os mesmos (é o que fica gravado).
export function shownTotal(card, before) {
  return before && !flightChanged(before, card) && num(before.costAmount) > 0
    ? round2(num(before.costAmount))
    : cardTotal(card);
}

// Mudaram as pessoas ou o preço de alguma delas (o que mexe no custo ligado)?
export function flightChanged(before, after) {
  const a = [...(before?.workerIds || [])].map(String).sort();
  const b = [...(after?.workerIds || [])].map(String).sort();
  if (a.join('|') !== b.join('|')) return true;
  return b.some((w) => personPrice(before, w) !== personPrice(after, w));
}

// Tudo o que se grava de um cartão, normalizado: igual = nada mudou (não se reescreve o registo nem o custo).
export function cardKey(c = {}) {
  const sd = c.stopoverDetail || {};
  const people = [...(c.workerIds || [])]
    .map(String)
    .sort()
    .map((w) => [w, c.passengerStatus?.[w] || 'Por tratar', c.baggage?.[w] || '', personPrice(c, w)]);
  return JSON.stringify([
    ...['leg', 'flightNumber', 'date', 'origin', 'stopover', 'destination', 'time', 'arrivalTime'].map((k) =>
      str(c[k]),
    ),
    ...['company', 'ref', 'supplierId'].map((k) => str(c[k])),
    [sd.airport, sd.flight, sd.time, sd.arrivalTime].map(str),
    Boolean(c.adjudicated),
    people,
  ]);
}

export function legsFromCards(cards = []) {
  return LEGS.map((l) => ({
    ...l,
    groups: cards
      .filter((c) => c.leg === l.key)
      .map((c) => {
        const passengerPrices = {};
        for (const w of c.workerIds) {
          const mine = own(c.passengerPrices, w);
          const p = num(mine ? c.passengerPrices[w] : c.price);
          if (p > 0 || mine) passengerPrices[w] = p;
        }
        return {
          recordId: c.recordId || null,
          company: c.company || '',
          ref: c.ref || '',
          supplierId: c.supplierId || '',
          fromCards: true,
          cardKey: cardKey(c),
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
          passengerStatus: { ...(c.passengerStatus || {}) },
          baggage: { ...(c.baggage || {}) },
          passengerPrices,
          legTotal: cardTotal(c),
        };
      }),
  }));
}

const norm = (v) => str(v).toLowerCase();
const flightKey = (c) => [c.leg, c.date, c.flightNumber, c.origin, c.destination].map(norm).join('|');

// Juntáveis: mesmo leg, data, nº de voo e rota, nenhum adjudicado.
export function mergeableGroups(cards = []) {
  const by = new Map();
  for (const c of cards) {
    if (c.adjudicated) continue;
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
  for (const [w, p] of Object.entries(perWorker)) if (p !== price) passengerPrices[w] = p;
  const uniq = (key) => [...new Set(picked.map((c) => str(c[key])).filter(Boolean))];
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
