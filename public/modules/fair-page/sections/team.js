// Ficha da Feira: Cobertura planeada e Equipa (quadro em people-board.js). Puro: recebe `v`, devolve HTML.
import { phaseAttr } from '../phases.js';
import { peopleBoardHtml, peopleTitle } from './people-board.js';

function staffingHtml({ staffingPlan, staffingCoverageHtml, esc }) {
  return (
    `<section class="card" id="fairSecStaffing" ${phaseAttr('fairSecStaffing')}><div class="card-head">` +
    `<div><h4>Cobertura planeada</h4><small>Necessidade vs. pessoas realmente disponíveis</small></div>` +
    `<button class="btn" id="fairStaffingEdit">Editar necessidades</button></div>` +
    `${staffingCoverageHtml(staffingPlan, { esc })}</section>`
  );
}

function membersHtml(v) {
  const { people } = v;
  const empty = !people.pessoas.length;
  return (
    `<section class="card ${empty ? 'fair-empty-section' : ''}" id="fairSecTeam" ` +
    `${phaseAttr('fairSecTeam')}><div class="card-head"><h4>${peopleTitle(people)}</h4><div class="actions">` +
    `<button class="btn" id="fairCredMatrixBtn" title="Matriz de Credenciação & Passes do Recinto">🪪 Credenciais</button>` +
    `<button class="btn" id="fairTeamBulk">Gerir equipa</button></div></div>${peopleBoardHtml(v)}</section>`
  );
}

export function teamSectionHtml(v) {
  return staffingHtml(v) + membersHtml(v);
}
