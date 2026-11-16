// Ficha da Feira: Capa da Feira & Requisitos / Tarefas. Puro: recebe `v`, devolve HTML.
import { phaseAttr } from '../phases.js';

const TASK_STATES = ['Por fazer', 'Em curso', 'Bloqueado', 'Concluído'];
const REQ_STATES = ['Por tratar', 'Em curso', 'Não aplicável', 'Concluído'];

function pointRow(x, { esc, fmtDate }) {
  const isTask = x._type === 'task';
  const current = x.state || (isTask ? 'Por fazer' : 'Por tratar');
  const options = (isTask ? TASK_STATES : REQ_STATES)
    .map((st) => `<option ${st === current ? 'selected' : ''}>${st}</option>`)
    .join('');
  const due = x.due ? `<small style="font-weight:600;color:#2563eb">· 📅 ${fmtDate(x.due)}</small>` : '';
  return (
    `<div class="mini-row action-row"><b>${esc(x.title || x._kind)}</b><span class="inline-state-wrap">` +
    `<span class="tag" style="font-size:10px;margin-right:4px">Trata: ${esc(x.handledBy || 'Nós')}</span>` +
    `<select class="inline-state" data-inline-point-state="${x._type}|${esc(x.id)}">${options}</select>${due}</span>` +
    `<div class="row-actions"><button class="icon-btn" title="Editar" data-fair-point="${x._type}|${esc(x.id)}">✎</button>` +
    `<button class="icon-btn danger" title="Eliminar" data-fair-delete="${x._type}|${esc(x.id)}|${x._kind}">×</button>` +
    `</div></div>`
  );
}

export function tasksSectionHtml(v) {
  const { d, capaRows } = v;
  const points = [
    ...d.requirement.map((x) => ({ ...x, _kind: 'Requisito', _type: 'requirement' })),
    ...d.task.map((x) => ({ ...x, _kind: 'Tarefa', _type: 'task' })),
  ].slice(0, 12);
  const rows =
    points.map((x) => pointRow(x, v)).join('') ||
    `<div class="mini-row"><span><b>${capaRows.filter((c) => c.completed).length}/${capaRows.length}</b> ` +
      `alíneas da Capa concluídas · Clica em <b>📋 Abrir Capa Completa</b> para gerir estados, ` +
      `quem trata (Nós/Cliente) e prazos.</span></div>`;
  return (
    `<section class="card" id="fairSecTasks" ${phaseAttr('fairSecTasks')}><div class="card-head">` +
    `<div><h4>📋 Capa da Feira & Requisitos / Tarefas</h4><small>Alíneas operacionais, Quem Trata (Nós/Cliente) ` +
    `e Datas Limite sincronizadas com Alertas e Hoje</small></div><div class="actions">` +
    `<button class="btn primary" id="fairOpenCapaSection">📋 Abrir Capa Completa</button>` +
    `<button class="btn" id="fairAddPoint">+ Alínea / Ponto</button>` +
    `<button class="btn" id="fairCompleteBulk">Concluir em massa</button></div></div>${rows}</section>`
  );
}
