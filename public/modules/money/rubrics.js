// As rubricas de custos de uma feira (+ "Outras despesas"). Personalizáveis globalmente via slCustomRubrics.

export const RUBRICS = [
  { id: 'trucks', label: 'Camiões', hint: 'Frete internacional/nacional, 13.6 LDM ou grupagem' },
  { id: 'forklift', label: 'Empilhador', hint: 'Carga, descarga e maquinaria de pavilhão' },
  {
    id: 'storage',
    label: 'Armazenamento',
    hint: 'Armazenamento de embalagens e vazios (empties) no recinto',
  },
  { id: 'anticipation', label: 'Antecipações', hint: 'Taxas de antecipação e horários especiais do recinto' },
  {
    id: 'pallet_lift',
    label: 'Porta Paletes Elétrico / Manual Lift',
    short: 'Porta-Paletes',
    hint: 'Aluguer e transporte de porta-paletes e manual lift',
  },
  { id: 'hotel', label: 'Hotel', hint: 'Estadia da equipa de montagem, gráficos e desmontagem' },
  {
    id: 'mobility',
    label: 'Despesas de Mobilidade',
    short: 'Mobilidade',
    hint: 'Rent a Car, Uber, combustíveis, portagens e táxis',
  },
  { id: 'flights', label: 'Viagens', hint: 'Voos da equipa e direção' },
];

export const RUBRIC_BY_KEY = {
  trucks: 'Camiões',
  forklift: 'Empilhador',
  storage: 'Armazenamento',
  anticipation: 'Antecipações',
  pallet_lift: 'Porta Paletes Elétrico / Manual Lift',
  hotel: 'Hotel',
  mobility: 'Despesas de Mobilidade',
  flights: 'Viagens',
  travel: 'Viagens',
};

export const OTHER = 'Outras despesas';
export const CUSTOM_RUBRICS_KEY = 'slCustomRubrics';

function normalizeRubrics(list = []) {
  const clean = [];
  const seen = new Set();
  for (const item of list) {
    const label = String(item?.label ?? item ?? '').trim();
    if (!label || label === OTHER || seen.has(label)) continue;
    seen.add(label);
    const def = RUBRICS.find((r) => r.id === item?.id || r.label === label);
    clean.push({
      id: String(item?.id || def?.id || `custom_${clean.length + 1}`),
      label,
      ...(item?.short || def?.short ? { short: String(item?.short || def?.short) } : {}),
      hint: String(item?.hint ?? def?.hint ?? 'Rubrica personalizada'),
    });
  }
  return clean;
}

export function activeRubrics() {
  try {
    if (typeof localStorage === 'undefined') return RUBRICS;
    const raw = localStorage.getItem(CUSTOM_RUBRICS_KEY);
    if (!raw) return RUBRICS;
    const list = normalizeRubrics(JSON.parse(raw));
    return list.length ? list : RUBRICS;
  } catch {
    return RUBRICS;
  }
}

export function saveCustomRubrics(list = []) {
  const clean = normalizeRubrics(list);
  try {
    if (typeof localStorage !== 'undefined') {
      if (clean.length) localStorage.setItem(CUSTOM_RUBRICS_KEY, JSON.stringify(clean));
      else localStorage.removeItem(CUSTOM_RUBRICS_KEY);
    }
  } catch {}
  return clean.length ? clean : RUBRICS;
}

export function resetCustomRubrics() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(CUSTOM_RUBRICS_KEY);
  } catch {}
  return RUBRICS;
}

// Etiqueta oficial da rubrica ativa de um custo/orçamento (`category` ou `rubric`); fora das ativas → OTHER.
export function rubricOf(record) {
  const v = String(record?.category || record?.rubric || '').trim();
  const labels = new Set(activeRubrics().map((r) => r.label));
  return labels.has(v) ? v : OTHER;
}
