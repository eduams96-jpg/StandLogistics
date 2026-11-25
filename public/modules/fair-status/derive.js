// Contagens derivadas dos dados da feira, partilhadas pelas regras das áreas e pela preparação.
// Ignora sempre registos arquivados (o workspace traz {archived:'all'}).
import { taskState } from '../task-fields.js';
import { fairPeople } from '../people/fair-people.js';
import { buildUnifiedCapaModel } from '../fair-quality-impact.js';
import { fairMoney } from '../money/fair-money.js';
import { fairTransport } from '../transport/fair-transport.js';
import { active } from './text.js';

// opts.today (AAAA-MM-DD) marca as faturas vencidas no modelo do dinheiro (`money`).
// opts.people: as pessoas já calculadas (a ficha calcula-as uma vez por desenho).
export function derive(data = {}, { today = '', people: given = null } = {}) {
  const people = given || fairPeople(data, { today });
  const { team, teamIds, stays, pendingFlights, roomed } = people;
  const fair = data.fair || {};
  const { bilhetesPorConfirmar: pendingTravel, viajantes: travelPeople } = people.totais;

  const money = fairMoney(data, { today });
  const { orcamentado: budget, comprometido: committed } = money.totais;
  const capa = buildUnifiedCapaModel(fair, active(data.task), active(data.requirement));
  const tasks = active(data.task)
    .map((task) => ({ ...task, state: taskState(task) }))
    .filter((x) => x.state !== 'Não aplicável');
  const reqs = active(data.requirement).filter((x) => x.state !== 'Não aplicável');
  const points = tasks.length + reqs.length;
  const pointsDone = [...tasks, ...reqs].filter((x) => x.state === 'Concluído').length;
  const evidence =
    (data.files || []).length +
    active(data.cost).length +
    active(data.rfq).length +
    active(data.invoice).length;

  return {
    fair,
    team,
    teamIds,
    people,
    staffingPlan: people.plano,
    pendingTravel,
    pendingFlights,
    travelPeople,
    travelDone: Math.max(0, travelPeople - pendingTravel),
    stays,
    accommodationApplicable: people.alojamentoAplicavel,
    missingStay: people.missingStay,
    roomUnassigned: people.roomUnassigned,
    roomed,
    stayCovered: teamIds.filter((id) => roomed.has(id)).length,
    stayOpen: people.totais.alojamentosPorAdjudicar,
    docMissing: people.docMissing,
    budget,
    committed,
    money,
    capa,
    points,
    pointsDone,
    evidence,
    trucks: active(data.truck),
    transport: fairTransport(data, { today }),
    attendance: active(data.fair_attendance),
    closeout: active(data.fair_closeout)[0] || null,
  };
}
