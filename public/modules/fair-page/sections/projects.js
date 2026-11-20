// Ficha da Feira: Projetos / Stands. Puro: recebe `v`, devolve HTML.
import { phaseAttr } from '../phases.js';

function projectRow(p, { d, esc }) {
  const pf = d.files.find((a) => a.entity_type === 'project' && String(a.entity_id) === String(p.id));
  const plan = pf
    ? `<button class="icon-btn" title="Abrir planta" data-fair-plan="${esc(pf.id)}">📐</button>`
    : '';
  return (
    `<div class="mini-row action-row"><button class="link-btn" data-fair-project-open="${esc(p.id)}">` +
    `<b>${esc(p.projectName || p.name || 'Projeto')}</b></button>` +
    `<span>${esc([p.client, p.hall, p.stand].filter(Boolean).join(' · '))}</span><div class="row-actions">${plan}` +
    `<button class="icon-btn" title="Duplicar Stand e Orçamento" data-fair-project-clone="${esc(p.id)}">⧉</button>` +
    `<button class="icon-btn" title="Editar" data-fair-project-edit="${esc(p.id)}">✎</button>` +
    `<button class="icon-btn danger" title="Eliminar" data-fair-delete="project|${esc(p.id)}|Projeto">×</button>` +
    `</div></div>`
  );
}

export function projectsSectionHtml(v) {
  const { d } = v;
  const add = v.canEdit === false ? '' : '<button class="btn" id="fairAddProject">+ Projeto</button>';
  const rows =
    d.project.map((p) => projectRow(p, v)).join('') ||
    '<div class="empty helpful">Sem projetos. Usa "+ Projeto" para criar o primeiro Stand.</div>';
  return (
    `<section class="card ${d.project.length ? '' : 'fair-empty-section'}" id="fairSecProjects" ` +
    `${phaseAttr('fairSecProjects')}><div class="card-head"><h4>Projetos / Stands</h4><div class="actions">` +
    `<button class="btn" id="fairStandProposalBtn" ` +
    `title="Gerar Proposta Formal de Orçamento de Stand ao Cliente (Quality Impact)">📄 Proposta Stand</button>` +
    `${add}</div></div>${rows}</section>`
  );
}
