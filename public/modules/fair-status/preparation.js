// Preparação % — mesmos critérios, pesos (v0.50.1) e aplicabilidades da preparação antiga,
// calculada a partir de derive(data) para nunca contradizer o estado das áreas.
export const CRITERIA = [
  { key: 'eventStart', label: 'Início da Feira', peso: 3 },
  { key: 'eventEnd', label: 'Fim da Feira', peso: 2 },
  { key: 'build', label: 'Montagem', peso: 5 },
  { key: 'projects', label: 'Projetos / Stands', peso: 10 },
  { key: 'team', label: 'Equipa', peso: 25 },
  { key: 'points', label: 'Tarefas e requisitos', peso: 15 },
  { key: 'travel', label: 'Viagens', peso: 12 },
  { key: 'accommodation', label: 'Alojamento', peso: 12 },
  { key: 'budget', label: 'Orçamento', peso: 10 },
  { key: 'evidence', label: 'Ficheiros e evidência', peso: 6 },
];
const ALWAYS = new Set(['eventStart', 'eventEnd']);
const clamp = (x) => Math.max(0, Math.min(1, Number(x) || 0));

export function preparation(data, d) {
  const f = d.fair;
  const projects = (data.project || []).filter((x) => !x.archived).length;
  const workers = d.teamIds.length;
  const plan = d.staffingPlan || {};
  const planned = plan.hasPlan ? plan.requiredTotal || 0 : 0;
  const coverage = planned ? plan.availableAgainstNeeds : workers;
  const hasStay = d.stays.length > 0;

  const completo = {
    eventStart: Number(!!f.eventStart),
    eventEnd: Number(!!f.eventEnd),
    build: (Number(!!f.buildStart) + Number(!!f.buildEnd)) / 2,
    projects: Number(projects > 0),
    team: workers ? (planned ? coverage / planned : 0.5) : 0,
    points: d.points ? d.pointsDone / d.points : 0,
    travel: d.travelPeople ? d.travelDone / d.travelPeople : 0,
    accommodation: workers && hasStay ? d.stayCovered / workers : 0,
    budget: Number(d.budget > 0),
    evidence: Number(d.evidence > 0),
  };
  const existe = {
    build: !!(f.buildStart || f.buildEnd),
    projects: projects > 0,
    team: workers > 0 || planned > 0,
    points: d.points > 0,
    travel: d.travelPeople > 0,
    accommodation: hasStay,
    budget: d.budget > 0,
    evidence: d.evidence > 0,
  };
  const settings = f.preparationApplicability || {};
  const criterios = CRITERIA.map((c) => ({
    ...c,
    aplicavel: ALWAYS.has(c.key) || settings[c.key] !== false || existe[c.key],
    completo: clamp(completo[c.key]),
    temDados: ALWAYS.has(c.key) || !!existe[c.key],
  }));

  const configured =
    projects > 0 ||
    workers > 0 ||
    // Qualquer trabalho registado (como o Hoje antigo): tarefas, viagens, alojamento, cotações, faturas.
    d.points > 0 ||
    d.travelPeople > 0 ||
    d.stays.length > 0 ||
    (data.rfq || []).some((x) => !x.archived) ||
    (data.invoice || []).some((x) => !x.archived) ||
    (data.budget || []).some((x) => !x.archived) ||
    (data.cost || []).some((x) => !x.archived) ||
    (data.files || []).length > 0 ||
    Object.keys(settings).length > 0;
  const total = criterios.reduce((n, c) => n + (c.aplicavel ? c.peso : 0), 0);
  const ganho = criterios.reduce((n, c) => n + (c.aplicavel ? c.peso * c.completo : 0), 0);
  return {
    pct: configured && total ? Math.round((100 * ganho) / total) : 0,
    criterios,
    configurada: configured,
  };
}
