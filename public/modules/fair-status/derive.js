// Contagens derivadas dos dados da feira, partilhadas pelas regras das áreas e pela preparação.
// Ignora sempre registos arquivados (o workspace traz {archived:'all'}).
import { buildFairStaffingPlan } from '../staffing-planning.js';
import { accommodationIds, accommodationRooms, accommodationRoomStats } from '../operational-runtime.js';
import { buildUnifiedCapaModel } from '../fair-quality-impact.js';
import { fairMoney } from '../money/fair-money.js';
import { active, day } from './text.js';

const TRAVEL_DONE = ['Confirmada', 'Emitida', 'Confirmada / Emitida'];
const uniq = (list) => [...new Set(list.map(String))];

// Documentos obrigatórios em falta (regras da feira × equipa). Segue a versão da preparação antiga:
// todas as regras da feira (ou globais) e validade até ao fim da desmontagem.
function documentMissing(data, teamIds) {
  const fair = data.fair || {};
  const fid = String(fair.id ?? '');
  const rules = active(data.fair_doc_rule).filter((r) => !r.fairId || String(r.fairId) === fid);
  const types = [...new Set(rules.flatMap((r) => r.types || []))];
  if (!types.length) return [];
  const end = day(fair.dismantleEnd || fair.eventEnd || fair.eventStart);
  const valid = (expiry) => !end || (day(expiry) && day(expiry) >= end);
  const docs = new Set();
  for (const doc of active(data.documents)) {
    if (doc.expiry && end && day(doc.expiry) < end) continue;
    docs.add(`${doc.workerId}|${String(doc.type || '').toLowerCase()}`);
  }
  const workers = new Map(active(data.workers).map((w) => [String(w.id), w]));
  const missing = [];
  for (const wid of teamIds) {
    const w = workers.get(wid);
    if (!w) continue;
    for (const type of types) {
      const ok =
        type === 'CC ou Passaporte'
          ? (w.ccNumber && valid(w.ccExpiry)) || (w.passportNumber && valid(w.passportExpiry))
          : docs.has(`${wid}|${String(type).toLowerCase()}`);
      if (!ok) missing.push({ workerId: wid, type });
    }
  }
  return missing;
}

// opts.today (AAAA-MM-DD) marca as faturas vencidas no modelo do dinheiro (`money`).
export function derive(data = {}, { today = '' } = {}) {
  const fair = data.fair || {};
  const fid = String(fair.id ?? '');
  const team = active(data.fair_team).filter((t) => !fid || !t.fairId || String(t.fairId) === fid);
  const teamIds = uniq(team.map((t) => t.workerId));
  const staffingPlan = buildFairStaffingPlan({
    fair,
    workers: data.workers || [],
    team: data.allTeam || data.fair_team || [],
    fairs: data.allFairs || [],
    availability: data.availability || [],
  });

  const travel = active(data.travel);
  const pendingFlights = [];
  let pendingTravel = 0;
  let travelPeople = 0;
  for (const t of travel) {
    const people = (t.workerIds || [t.workerId]).filter(Boolean);
    travelPeople += people.length;
    const pending = people.filter(
      (w) => !TRAVEL_DONE.includes((t.passengerStatus || {})[String(w)] || 'Por tratar'),
    );
    pendingTravel += pending.length;
    if (pending.length) pendingFlights.push(t);
  }

  const stays = active(data.accommodation);
  const covered = new Set(stays.flatMap(accommodationIds).map(String));
  const roomed = new Set(stays.flatMap((a) => accommodationRooms(a).flatMap((r) => r.workerIds)).map(String));
  const accommodationApplicable =
    (fair.preparationApplicability || {}).accommodation !== false || stays.length > 0;
  const missingStay = teamIds.filter((id) => !covered.has(id));
  const roomUnassigned = uniq(stays.flatMap((a) => accommodationRoomStats(a).unassigned));
  const stayOpen = stays.filter((a) => a.status !== 'Adjudicado').length;

  const money = fairMoney(data, { today });
  const { orcamentado: budget, comprometido: committed } = money.totais;
  const capa = buildUnifiedCapaModel(fair, active(data.task), active(data.requirement));
  const tasks = active(data.task).filter((x) => x.state !== 'Não aplicável');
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
    staffingPlan,
    pendingTravel,
    pendingFlights,
    travelPeople,
    travelDone: Math.max(0, travelPeople - pendingTravel),
    stays,
    accommodationApplicable,
    missingStay: accommodationApplicable ? missingStay : [],
    roomUnassigned: accommodationApplicable ? roomUnassigned : [],
    roomed,
    stayCovered: teamIds.filter((id) => roomed.has(id)).length,
    stayOpen,
    docMissing: documentMissing(data, teamIds),
    budget,
    committed,
    money,
    capa,
    points,
    pointsDone,
    evidence,
    trucks: active(data.truck),
    attendance: active(data.fair_attendance),
    closeout: active(data.fair_closeout)[0] || null,
  };
}
