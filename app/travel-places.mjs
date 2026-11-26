// v0.93 (1.12): sítios (aeroportos) já usados em viagens, para sugerir em «De»/«Para».
const key = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export const MAX_PLACES = 200;

// Distintos sem distinguir maiúsculas/acentos (grafia da primeira ocorrência), mais usados primeiro,
// depois o catálogo. Os registos novos usam origin/destination, os antigos from/to.
export function travelPlaces(travels = [], catalog = []) {
  const seen = new Map();
  const add = (raw, weight) => {
    const name = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
    const k = key(name);
    if (!k) return;
    const hit = seen.get(k);
    if (hit) hit.count += weight;
    else seen.set(k, { name, count: weight, order: seen.size });
  };
  for (const t of travels || []) {
    if (!t) continue;
    add(t.origin, 1);
    add(t.from, 1);
    add(t.destination, 1);
    add(t.to, 1);
  }
  const used = [...seen.values()].sort((a, b) => b.count - a.count || a.order - b.order).map((x) => x.name);
  const out = [...used];
  const have = new Set(used.map(key));
  for (const raw of catalog || []) {
    const name = typeof raw === 'string' ? raw.trim() : '';
    const k = key(name);
    if (!k || have.has(k)) continue;
    have.add(k);
    out.push(name);
  }
  return out.slice(0, MAX_PLACES);
}
