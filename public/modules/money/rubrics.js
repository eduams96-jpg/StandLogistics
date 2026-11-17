// As 8 rubricas oficiais de custos de uma feira (+ "Outras despesas"). Puro: browser e servidor.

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

const LABELS = new Set(RUBRICS.map((r) => r.label));

// Etiqueta oficial da rubrica de um custo/orçamento (`category` ou `rubric`); fora das 8 → OTHER.
export function rubricOf(record) {
  const v = String(record?.category || record?.rubric || '').trim();
  return LABELS.has(v) ? v : OTHER;
}
