// Nova Deslocação: agrupa as linhas por voo (puro, sem DOM).
// Agrupa as linhas preenchidas de uma perna (ida ou volta) em registos de viagem
export function groupTravelLegs(rows = [], leg = 'out') {
  const groups = new Map();
  for (const r of rows) {
    const v = r[leg] || {};
    if (!r.workerId || !v.date) continue;
    const key = [v.flight, v.date, v.from, v.via, v.to, v.time]
      .map((x) =>
        String(x || '')
          .trim()
          .toLowerCase(),
      )
      .join('|');
    if (!groups.has(key))
      groups.set(key, {
        flightNumber: String(v.flight || '').trim(),
        date: v.date,
        origin: String(v.from || '').trim(),
        stopover: String(v.via || '').trim(),
        destination: String(v.to || '').trim(),
        time: v.time || '',
        workerIds: [],
        baggage: {},
      });
    const g = groups.get(key);
    g.workerIds.push(String(r.workerId));
    if (v.bag) g.baggage[String(r.workerId)] = String(v.bag).trim();
  }
  return [...groups.values()];
}
