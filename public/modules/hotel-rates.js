// Tarifas de hotel por noite (contratos diretos com o hotel): preço por tipo de quarto/noite + taxa turística
// por pessoa/noite. Puro (sem DOM), usado pelo Quadro de Deslocações e pelos testes.

export const RATE_TYPES = ['SINGLE', 'TWIN', 'DOUBLE', 'TRIPLE'];

const num = (v) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const round2 = (n) => Math.round(n * 100) / 100;

export function normalizeRates(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    SINGLE: num(r.SINGLE ?? r.single),
    TWIN: num(r.TWIN ?? r.twin),
    DOUBLE: num(r.DOUBLE ?? r.double),
    TRIPLE: num(r.TRIPLE ?? r.triple),
    tax: num(r.tax ?? r.touristTax),
  };
}

export const hasRates = (rates) => RATE_TYPES.some((t) => normalizeRates(rates)[t] > 0);

// Tarifa do quarto: DOUBLE sem tarifa própria usa a de TWIN.
export function rateFor(type, rates) {
  const r = normalizeRates(rates);
  const t = String(type || '').toUpperCase();
  return r[t] || (t === 'DOUBLE' ? r.TWIN : 0);
}

// Noites (AAAA-MM-DD) entre check-in (inclusive) e check-out (exclusive).
export function nightsBetween(checkin, checkout) {
  const a = /^\d{4}-\d{2}-\d{2}/.test(String(checkin || ''))
    ? new Date(`${String(checkin).slice(0, 10)}T12:00:00Z`)
    : null;
  const b = /^\d{4}-\d{2}-\d{2}/.test(String(checkout || ''))
    ? new Date(`${String(checkout).slice(0, 10)}T12:00:00Z`)
    : null;
  if (!a || !b || !(b > a)) return [];
  const out = [];
  for (let d = a; d < b; d = new Date(d.getTime() + 86400000)) out.push(d.toISOString().slice(0, 10));
  return out.slice(0, 366);
}

// Noites ocupadas de um quarto: união das noites das pessoas (ou datas do quarto se não houver pessoas).
export function roomNights(room = {}) {
  const set = new Set();
  const slots = (room.slots || []).filter((s) => s.checkin && s.checkout);
  for (const s of slots) for (const n of nightsBetween(s.checkin, s.checkout)) set.add(n);
  return [...set].sort();
}

// Pessoas no quarto em cada noite (para a taxa turística).
function guestsOnNight(room, night) {
  const filled = (room.slots || []).filter((s) => s.workerId || s.name);
  const list = filled.length ? filled : room.slots || [];
  return (
    list.filter((s) => nightsBetween(s.checkin, s.checkout).includes(night)).length || (list.length ? 0 : 1)
  );
}

export function roomCost(room = {}, rates = {}) {
  const r = normalizeRates(rates);
  const rate = rateFor(room.type, r);
  const nights = roomNights(room);
  let stay = 0,
    tax = 0;
  for (const n of nights) {
    stay += rate;
    tax += r.tax * guestsOnNight(room, n);
  }
  return { nights: nights.length, rate, stay: round2(stay), tax: round2(tax), total: round2(stay + tax) };
}

// Tabela noite a noite (como a folha Excel): uma linha por noite, uma coluna por tipo de quarto.
export function nightlyBreakdown(rooms = [], rates = {}) {
  const r = normalizeRates(rates);
  const types = RATE_TYPES.filter((t) => rooms.some((x) => String(x.type).toUpperCase() === t));
  const allNights = [...new Set(rooms.flatMap((x) => roomNights(x)))].sort();
  const rows = allNights.map((night) => {
    const byType = Object.fromEntries(types.map((t) => [t, 0]));
    let tax = 0;
    for (const room of rooms) {
      if (!roomNights(room).includes(night)) continue;
      const t = String(room.type).toUpperCase();
      byType[t] = round2((byType[t] || 0) + rateFor(t, r));
      tax += r.tax * guestsOnNight(room, night);
    }
    const total = round2(Object.values(byType).reduce((s, v) => s + v, 0) + tax);
    return { night, byType, tax: round2(tax), total };
  });
  const totals = {
    byType: Object.fromEntries(types.map((t) => [t, round2(rows.reduce((s, x) => s + x.byType[t], 0))])),
    tax: round2(rows.reduce((s, x) => s + x.tax, 0)),
    total: round2(rows.reduce((s, x) => s + x.total, 0)),
  };
  return { types, rows, totals };
}
