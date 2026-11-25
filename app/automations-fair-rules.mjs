// Alertas por feira que leem os modelos da ficha: viagens e alojamento (fairPeople), transporte por
// perna (fairTransport) e orçamento total (fairMoney). Os ids mantêm as partes de antes, para os
// estados guardados (visto/resolvido/adiado) continuarem a valer. Spec 2026-11-18-redesign-3a §6 e §11.
import { fairPeople } from '../public/modules/people/fair-people.js';
import { fairTransport } from '../public/modules/transport/fair-transport.js';
import { fairMoney } from '../public/modules/money/fair-money.js';
import { TRAVEL_DONE, passengerStatus } from '../public/modules/people/legs.js';
import { formatMoney } from '../public/modules/money/currency.js';

const pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
const eur = (n) => formatMoney(n);
const day = (v) => {
  const s = String(v || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
};
const daysBetween = (from, to) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 864e5);
const passengers = (t) => (t.workerIds || [t.workerId]).map(String);
const TRANSPORT_DAYS = 14;
const TRANSPORT_PAST = -2;

function travelAlerts(ctx, people, travels) {
  const { fair: f, fd, eventId, wm, workerLabel, fairLabel, start } = ctx;
  const out = [];
  const severity = fd <= 7 ? 'high' : 'medium';
  const anyIda = people.pessoas.some((p) => p.ida);
  for (const p of people.pessoas) {
    const wid = p.workerId;
    const who = workerLabel(wm.get(wid));
    const base = {
      type: 'travel',
      severity,
      fairId: f.id,
      workerId: wid,
      dueDate: start,
      entityType: 'fair',
      entityId: f.id,
    };
    const meta = `${fairLabel(f)} · operação em ${pl(fd, 'dia', 'dias')}`;
    if (!p.ida)
      out.push({ ...base, id: eventId('travel-missing', f.id, wid), title: `Sem voo de ida · ${who}`, meta });
    if (!p.volta && anyIda)
      out.push({
        ...base,
        id: eventId('travel-return-missing', f.id, wid),
        title: `Sem voo de volta · ${who}`,
        meta,
      });
    for (const tr of travels.filter((t) => passengers(t).includes(wid))) {
      const st = passengerStatus(tr, wid);
      if (TRAVEL_DONE.includes(st)) continue;
      out.push({
        ...base,
        id: eventId('travel-pending', tr.id, wid),
        title: `Viagem por tratar · ${who}`,
        meta: `${fairLabel(f)} · ${tr.type || 'Viagem'} · ${st}`,
        entityType: 'travel',
        entityId: tr.id,
      });
    }
  }
  return out;
}

function stayAlerts(ctx, people) {
  const { fair: f, fd, eventId, wm, workerLabel, fairLabel, start } = ctx;
  const out = [];
  const roomless = new Set(people.roomUnassigned);
  const base = {
    type: 'accommodation',
    severity: fd <= 7 ? 'high' : 'medium',
    fairId: f.id,
    dueDate: start,
    entityType: 'fair',
    entityId: f.id,
  };
  for (const wid of people.missingStay)
    out.push({
      ...base,
      id: eventId('stay-missing', f.id, wid),
      workerId: wid,
      title: `Alojamento por definir · ${workerLabel(wm.get(wid))}`,
      meta: `${fairLabel(f)} · operação em ${pl(fd, 'dia', 'dias')}`,
    });
  for (const wid of people.teamIds.filter((id) => roomless.has(id)))
    out.push({
      ...base,
      id: eventId('room-missing', f.id, wid),
      workerId: wid,
      title: `Quarto por atribuir · ${workerLabel(wm.get(wid))}`,
      meta: `${fairLabel(f)} · alojamento registado sem quarto`,
    });
  return out;
}

// Data de referência de uma perna: a dela; vazia → ida: início; volta: desmontagem, senão fim do evento.
function legRefDate(perna, fair, start) {
  if (perna.data) return perna.data;
  if (perna.perna === 'ida') return start;
  // "fim" como o fairEnd de automations.mjs: dismantleEnd || eventEnd || buildEnd || início.
  return day(fair.dismantleStart) || day(fair.eventEnd) || day(fair.dismantleEnd || fair.buildEnd) || start;
}

// O que já existe na perna: cotações e camiões sem adjudicação.
function legFacts(p) {
  const facts = [
    p.cotacoes && pl(p.cotacoes, 'cotação', 'cotações'),
    p.camioes.length && pl(p.camioes.length, 'camião', 'camiões'),
  ];
  return facts.filter(Boolean).join(', ') || 'Sem cotações nem camiões';
}

function transportAlerts(ctx, transport) {
  const { fair: f, today, eventId, fairLabel, start } = ctx;
  const out = [];
  for (const perna of ['ida', 'volta']) {
    const p = transport.pernas[perna];
    if (!p.aplicavel || !['sem_transporte', 'em_cotacao'].includes(p.estado)) continue;
    const ref = legRefDate(p, f, start);
    if (!ref) continue;
    const d = daysBetween(today, ref);
    if (d > TRANSPORT_DAYS || d < TRANSPORT_PAST) continue;
    const title =
      p.estado === 'sem_transporte'
        ? `Sem transporte de ${perna} · ${fairLabel(f)}`
        : `Transporte de ${perna} por adjudicar · ${fairLabel(f)}`;
    const when = d < 0 ? `há ${pl(-d, 'dia', 'dias')}` : `em ${pl(d, 'dia', 'dias')}`;
    out.push({
      id: eventId('transport-unawarded', f.id, perna),
      type: 'travel',
      severity: d <= 7 ? 'high' : 'medium',
      fairId: f.id,
      title,
      meta: `${legFacts(p)} · ${perna} ${when}`,
      dueDate: ref,
      entityType: 'fair',
      entityId: f.id,
    });
  }
  return out;
}

function budgetAlert(ctx, money) {
  const { fair: f, rules, eventId, fairLabel } = ctx;
  const out = [];
  const { orcamentado: b, comprometido: used } = money.totais;
  if (b) {
    const pct = Math.round((used / b) * 100);
    if (pct >= Number(rules.budgetWarningPct || 85))
      out.push({
        id: eventId('budget', f.id, pct >= 100 ? 'over' : 'warning'),
        type: 'budget',
        severity: pct >= 100 ? 'high' : 'medium',
        fairId: f.id,
        title: `Orçamento ${pct >= 100 ? 'ultrapassado' : 'próximo do limite'} · ${fairLabel(f)}`,
        meta: `${pct}% · ${eur(used)} / ${eur(b)}`,
        entityType: 'fair',
        entityId: f.id,
      });
  }
  for (const r of money.rubricas) {
    if (!r.orcamentado) continue;
    const pct = Math.round((r.comprometido / r.orcamentado) * 100);
    if (pct >= 100)
      out.push({
        id: eventId('budget-category', f.id, r.rubrica),
        type: 'budget',
        severity: 'high',
        fairId: f.id,
        title: `Categoria acima do orçamento · ${r.rubrica}`,
        meta: `${fairLabel(f)} · ${pct}% · ${eur(r.comprometido)} / ${eur(r.orcamentado)}`,
        entityType: 'fair',
        entityId: f.id,
      });
  }
  return out;
}

/**
 * Alertas de uma feira ativa a partir dos modelos. `fd` = dias até ao início (null sem datas: só orçamento).
 * Devolve os eventos na forma que `add(...)` de automations.mjs recebe.
 */
export function fairModelAlerts({ fair, ws, today, fd, rules, wm, eventId, workerLabel, fairLabel, start }) {
  if (!ws) return [];
  const ctx = { fair, today, fd, rules, wm, eventId, workerLabel, fairLabel, start };
  const out = [];
  const cats = rules.categories || {};
  if (fd !== null && fd !== undefined) {
    const inHorizon = fd <= Math.max(...rules.horizons, 45) && fd >= -7;
    let people = null;
    const getPeople = () => (people ||= fairPeople(ws, { today }));
    if (cats.travel && inHorizon) {
      const travels = (ws.travel || []).filter((t) => t && !t.archived);
      out.push(...travelAlerts(ctx, getPeople(), travels));
    }
    if (cats.travel) out.push(...transportAlerts(ctx, fairTransport(ws, { today })));
    if (cats.accommodation && inHorizon && getPeople().teamIds.length)
      out.push(...stayAlerts(ctx, getPeople()));
  }
  if (cats.budget) out.push(...budgetAlert(ctx, fairMoney(ws, { today })));
  return out;
}
