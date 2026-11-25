// Modelo único das pessoas de uma feira: equipa, passes, documentos, viagens e alojamento.
// Puro (sem DOM, sem fetch): browser e servidor (Node ESM). Forma: spec 2026-11-18-redesign-2b-pessoas §3.
import { buildFairStaffingPlan } from '../staffing-planning.js';
import { accommodationIds, accommodationRooms, accommodationRoomStats } from '../operational-runtime.js';
import { active, addDays, day, localDay } from './dates.js';
import { badgeDone } from './badges.js';
import { TRAVEL_DONE, isLeg, legOf, passengerStatus } from './legs.js';
import { documentMissing, fairEnd } from './documents.js';
import { uniqueTeam } from './team.js';

const uniq = (list) => [...new Set(list.map(String))];
const passengers = (t) => (t.workerIds || [t.workerId]).filter(Boolean).map(String);

const flightNumber = (t) =>
  String(t.flightNumber || t.flight || '')
    .replace(/^voo\s*/i, '')
    .trim();

function toLeg(t, workerId) {
  const estado = passengerStatus(t, workerId);
  return {
    travelId: t.id,
    data: day(t.departureDate ?? t.date),
    voo: flightNumber(t),
    rota: [t.origin || t.from, t.destination || t.to].filter(Boolean).join(' → '),
    estado,
    confirmada: TRAVEL_DONE.includes(estado),
  };
}

// Ida = a mais cedo, volta = a mais tarde; com a mesma data fica a de estado pior (por confirmar).
function pickLeg(legs, latest) {
  let best = null;
  for (const l of legs) {
    if (!best) best = l;
    else if (l.data === best.data) best = l.confirmada ? best : l;
    else if (latest ? l.data > best.data : l.data < best.data) best = l;
  }
  return best;
}

function stayOf(stays, workerId) {
  const mine = stays.filter((a) => accommodationIds(a).map(String).includes(workerId));
  if (!mine.length) return null;
  const roomIn = (a) => accommodationRooms(a).find((r) => r.workerIds.map(String).includes(workerId));
  // Com dois alojamentos, vale o pior estado: aquele em que ainda não tem quarto.
  const stay = mine.find((a) => !roomIn(a)) || mine[0];
  const room = roomIn(stay);
  return {
    stayId: stay.id,
    hotel: stay.name || stay.hotel || '',
    quarto: room ? room.label : '',
    checkin: day(stay.checkIn ?? stay.checkin),
    checkout: day(stay.checkOut ?? stay.checkout),
    estado: stay.status || '',
  };
}

// `plano`: o plano de cobertura já calculado por quem chama (calcula-se uma vez por desenho da ficha).
export function fairPeople(data = {}, { today = '', plano: given = null } = {}) {
  const fair = data.fair || {};
  const fid = String(fair.id ?? '');
  const inFair = active(data.fair_team).filter((t) => !fid || !t.fairId || String(t.fairId) === fid);
  // Registos duplicados do mesmo trabalhador contam uma só vez (vale o primeiro, o que a linha mostra).
  const team = uniqueTeam(inFair, { perFair: false });
  const teamIds = uniq(team.map((t) => t.workerId));
  // Todos os trabalhadores (arquivados incluídos): quem saiu continua a ter nome nas feiras passadas.
  const workers = new Map(
    (Array.isArray(data.workers) ? data.workers : []).filter(Boolean).map((w) => [String(w.id), w]),
  );
  const plano =
    given ||
    buildFairStaffingPlan({
      fair,
      workers: data.workers || [],
      team: data.allTeam || data.fair_team || [],
      fairs: data.allFairs || [],
      availability: data.availability || [],
    });

  const travel = active(data.travel);
  const pendingFlights = [];
  let bilhetesPorConfirmar = 0;
  let viajantes = 0;
  for (const t of travel) {
    const people = passengers(t);
    viajantes += people.length;
    const pending = people.filter((w) => !TRAVEL_DONE.includes(passengerStatus(t, w)));
    bilhetesPorConfirmar += pending.length;
    if (pending.length) pendingFlights.push(t);
  }

  const stays = active(data.accommodation);
  const covered = new Set(stays.flatMap(accommodationIds).map(String));
  const roomed = new Set(stays.flatMap((a) => accommodationRooms(a).flatMap((r) => r.workerIds)).map(String));
  const alojamentoAplicavel =
    (fair.preparationApplicability || {}).accommodation !== false || stays.length > 0;
  const missingStay = alojamentoAplicavel ? teamIds.filter((id) => !covered.has(id)) : [];
  const roomUnassigned = alojamentoAplicavel
    ? uniq(stays.flatMap((a) => accommodationRoomStats(a).unassigned))
    : [];
  const alojamentosPorAdjudicar = stays.filter((a) => a.status !== 'Adjudicado').length;

  const docMissing = documentMissing(data, teamIds);
  const limite = fairEnd(fair) || addDays(today || localDay(), 30);
  const idValida = (num, expiry) => !!num && !!day(expiry) && day(expiry) >= limite;
  const attendance = active(data.fair_attendance);

  const pessoas = [];
  for (const wid of teamIds) {
    const w = workers.get(wid) || {};
    const rec = team.find((t) => String(t.workerId) === wid) || {};
    const legs = { ida: [], volta: [] };
    for (const t of travel) {
      if (isLeg(t) && passengers(t).includes(wid)) legs[legOf(t, fair)].push(toLeg(t, wid));
    }
    const mine = attendance.filter((a) => String(a.workerId) === wid);
    pessoas.push({
      workerId: wid,
      nome: w.name || 'Trabalhador',
      funcao: rec.role || w.role || '',
      teamId: rec.id,
      passe: { estado: rec.badgeStatus || 'Por pedir', ref: rec.badgeRef || '' },
      identificacao:
        idValida(w.ccNumber, w.ccExpiry) || idValida(w.passportNumber, w.passportExpiry) ? 'ok' : 'atencao',
      documentosEmFalta: docMissing.filter((m) => m.workerId === wid).map((m) => m.type),
      ida: pickLeg(legs.ida, false),
      volta: pickLeg(legs.volta, true),
      alojamento: stayOf(stays, wid),
      presencas: {
        dias: mine.length,
        horas: mine.reduce((s, a) => s + (Number(a.normalHours ?? a.hours) || 0), 0),
      },
      impacto: (plano.impacted && plano.impacted.get(wid)) || '',
    });
  }
  pessoas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));

  const foraDaEquipa = [];
  const seen = new Set(teamIds);
  // O primeiro voo (com número) de cada pessoa, pela data (os sem data ficam no fim): é o que "Fora da equipa" mostra.
  const vooDe = new Map();
  const when = (t) => day(t.departureDate ?? t.date) || '9999-12-31';
  for (const t of [...travel].sort((a, b) => when(a).localeCompare(when(b)))) {
    const num = flightNumber(t);
    if (num) for (const id of passengers(t)) if (!vooDe.has(id)) vooDe.set(id, num);
  }
  const outside = (ids, onde) => {
    for (const id of ids.map(String)) {
      if (seen.has(id)) continue;
      seen.add(id);
      foraDaEquipa.push({
        workerId: id,
        nome: (workers.get(id) || {}).name || 'Trabalhador',
        onde,
        voo: onde === 'viagem' ? vooDe.get(id) || '' : '',
        existe: workers.has(id),
      });
    }
  };
  outside(travel.flatMap(passengers), 'viagem');
  outside(stays.flatMap(accommodationIds), 'alojamento');

  return {
    pessoas,
    foraDaEquipa,
    plano,
    totais: {
      equipa: teamIds.length,
      passesPorEmitir: team.filter((t) => !badgeDone(t.badgeStatus || 'Por pedir')).length,
      documentosEmFalta: docMissing.length,
      pessoasComDocumentosEmFalta: uniq(docMissing.map((m) => m.workerId)).length,
      semIda: pessoas.filter((p) => !p.ida).length,
      semVolta: pessoas.filter((p) => !p.volta).length,
      bilhetesPorConfirmar,
      viajantes,
      semAlojamento: missingStay.length,
      semQuarto: roomUnassigned.length,
      alojamentosPorAdjudicar,
      comPresencas: pessoas.filter((p) => p.presencas.dias > 0).length,
    },
    alojamentoAplicavel,
    team,
    teamIds,
    stays,
    pendingFlights,
    roomed,
    missingStay,
    roomUnassigned,
    docMissing,
  };
}
