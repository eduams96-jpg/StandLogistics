// Ficha da Feira: Cobertura planeada e Equipa. Puro: recebe `v`, devolve HTML.
import { phaseAttr } from '../phases.js';

function staffingHtml({ staffingPlan, staffingCoverageHtml, esc }) {
  return (
    `<section class="card" id="fairSecStaffing" ${phaseAttr('fairSecStaffing')}><div class="card-head">` +
    `<div><h4>Cobertura planeada</h4><small>Necessidade vs. pessoas realmente disponíveis</small></div>` +
    `<button class="btn" id="fairStaffingEdit">Editar necessidades</button></div>` +
    `${staffingCoverageHtml(staffingPlan, { esc })}</section>`
  );
}

function memberRow(id, { d, wm, esc, statusExpiry, staffingPlan }) {
  const w = wm.get(String(id));
  if (!w) return '';
  const assignment = d.fair_team.find((x) => String(x.workerId) === String(id)),
    role = assignment?.role || w.role || '',
    cc = statusExpiry(w.ccExpiry, !!w.ccNumber),
    pp = statusExpiry(w.passportExpiry, !!w.passportNumber);
  const note = staffingPlan.impacted.has(String(id))
    ? `⚠ ${esc(staffingPlan.impacted.get(String(id)))}`
    : cc.key === 'ok' || pp.key === 'ok'
      ? 'ID em dia'
      : '⚠ ID atenção';
  return (
    `<div class="mini-row action-row"><button class="link-btn" data-fair-worker="${esc(w.id)}">` +
    `<b>${esc(w.name)}</b></button><span>${esc(role)} · ${note}</span><div class="row-actions">` +
    `<button class="icon-btn" title="Editar função na Feira" data-fair-role="${esc(w.id)}">✎</button>` +
    `<button class="icon-btn" title="Abrir ficha" data-fair-worker="${esc(w.id)}">→</button></div></div>`
  );
}

function membersHtml(v) {
  const { r } = v;
  const rows =
    r.teamIds.map((id) => memberRow(id, v)).join('') || '<div class="empty">Sem equipa atribuída.</div>';
  return (
    `<section class="card ${r.teamIds.length ? '' : 'fair-empty-section'}" id="fairSecTeam" ` +
    `${phaseAttr('fairSecTeam')}><div class="card-head"><h4>Equipa</h4><div class="actions">` +
    `<button class="btn" id="fairCredMatrixBtn" title="Matriz de Credenciação & Passes do Recinto">🪪 Credenciais</button>` +
    `<button class="btn" id="fairTeamBulk">Gerir equipa</button></div></div>${rows}</section>`
  );
}

export function teamSectionHtml(v) {
  return staffingHtml(v) + membersHtml(v);
}
