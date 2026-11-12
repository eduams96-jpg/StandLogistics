// Dados de partida criados pela API para os testes e2e (nomes com acentos de propósito).
let seq = 0;
const nextId = (prefix) => `${prefix}_e2e_${Date.now().toString(36)}_${++seq}`;

export function isoInDays(days, from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

async function create(api, type, base, overrides) {
  const body = { id: nextId(type), ...base, ...overrides };
  return (await api.call(`/records/${type}`, { method: 'POST', json: body })).item;
}

export const createFair = (api, overrides = {}) =>
  create(
    api,
    'fair',
    {
      name: 'Feira Ação Teste',
      city: 'Lisboa',
      country: 'Portugal',
      state: 'Em preparação',
      eventStart: isoInDays(30),
      eventEnd: isoInDays(33),
    },
    overrides,
  );

export const createWorker = (api, overrides = {}) =>
  create(api, 'worker', { name: 'João Conceição', role: 'Montador' }, overrides);

export const createSupplier = (api, overrides = {}) =>
  create(
    api,
    'supplier',
    { name: 'Transportes Ribeirão', categories: ['Transporte'], email: 'reservas@exemplo.pt' },
    overrides,
  );

export const assignToFair = (api, fairId, workerId, role = 'Montador') =>
  create(api, 'fair_team', { fairId, workerId, role }, {});
