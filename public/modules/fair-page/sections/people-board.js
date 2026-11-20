// Ficha da Feira: Quadro da equipa (conteúdo da secção #fairSecTeam). Puro: `v` = { people, esc, canEdit }.
// Só desenha; o comportamento vem dos data-attributes (ver people-board-bind e fair-project-ui).
import { BADGE_STATUSES } from '../../people/badges.js';

const shortDate = (iso) => {
  const m = String(iso || '').match(/^\d{4}-(\d{2})-(\d{2})/);
  return m ? `${m[2]}/${m[1]}` : '';
};
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function summaryText(t, pessoas) {
  const parts = [];
  if (t.passesPorEmitir) parts.push(plural(t.passesPorEmitir, 'passe por emitir', 'passes por emitir'));
  if (t.semVolta && pessoas.some((p) => p.ida)) parts.push(`${t.semVolta} sem volta`);
  if (t.semAlojamento) parts.push(`${t.semAlojamento} sem alojamento`);
  return parts.length ? ` · ${parts.join(' · ')}` : '';
}

function badgeCell(p, { esc, canEdit }) {
  const estado = p.passe.estado;
  if (!canEdit) return `<span class="people-badge">${esc(estado)}</span>`;
  const list = BADGE_STATUSES.includes(estado) ? BADGE_STATUSES : [...BADGE_STATUSES, estado];
  const options = list
    .map((s) => `<option value="${esc(s)}"${s === estado ? ' selected' : ''}>${esc(s)}</option>`)
    .join('');
  return `<select class="people-badge" data-people-badge="${esc(p.teamId)}" aria-label="Passe de ${esc(p.nome)}">${options}</select>`;
}

function docsCell(p, { esc }) {
  const n = p.documentosEmFalta.length;
  const open = `data-fair-worker="${esc(p.workerId)}"`;
  if (n) {
    const tipos = esc(p.documentosEmFalta.join(', '));
    return `<button class="link-btn people-docs warn" ${open} title="${tipos}">⚠ ${n}</button>`;
  }
  if (p.identificacao !== 'ok') {
    return `<button class="link-btn people-docs warn" ${open} title="Identificação a renovar">⚠ ID</button>`;
  }
  return `<button class="link-btn people-docs ok" ${open} title="Documentos em dia">✓</button>`;
}

function legCell(p, key, { esc, canEdit }) {
  const leg = p[key];
  if (leg) {
    const text = [shortDate(leg.data), leg.voo].filter(Boolean).join(' ');
    const mark = leg.confirmada ? '✓' : '⏳';
    const title = [leg.rota, leg.estado].filter(Boolean).join(' · ');
    return (
      `<button class="link-btn people-leg ${leg.confirmada ? 'ok' : 'warn'}" data-fair-travel="${esc(leg.travelId)}" ` +
      `title="${esc(title)}">${esc(text)} ${mark}</button>`
    );
  }
  if (!canEdit) return '<span class="people-none">—</span>';
  return (
    `<button class="link-btn people-add-leg" data-people-leg="${key}" data-people-worker="${esc(p.workerId)}">` +
    `+ ${key}</button>`
  );
}

function stayCell(p, applicable, { esc, canEdit }) {
  if (!applicable) return '<span class="people-none">—</span>';
  const a = p.alojamento;
  if (a) {
    if (a.quarto) return `<span class="people-stay">${esc(a.hotel)} · ${esc(a.quarto)}</span>`;
    const room = canEdit
      ? `<button class="link-btn warn" data-people-room="${esc(a.stayId)}">sem quarto</button>`
      : '<span class="warn">sem quarto</span>';
    return `<span class="people-stay">${esc(a.hotel)} · ${room}</span>`;
  }
  if (!canEdit) return '<span class="people-none">—</span>';
  return `<button class="link-btn people-add-leg" data-people-stay="${esc(p.workerId)}">+ alojamento</button>`;
}

function personRow(p, applicable, v) {
  const { esc, canEdit } = v;
  const conflito = p.impacto
    ? ` <span class="tag warn people-conflict" title="${esc(p.impacto)}">⚠ conflito</span>`
    : '';
  const edit = canEdit
    ? `<button class="icon-btn" title="Editar função na Feira" data-fair-role="${esc(p.workerId)}">✎</button>`
    : '';
  return (
    `<tr data-people-row="${esc(p.workerId)}"><td class="people-col-name">` +
    `<button class="link-btn" data-fair-worker="${esc(p.workerId)}"><b>${esc(p.nome)}</b></button>${conflito}</td>` +
    `<td class="people-col-role">${esc(p.funcao)} ${edit}</td>` +
    `<td>${badgeCell(p, v)}</td><td>${docsCell(p, v)}</td>` +
    `<td>${legCell(p, 'ida', v)}</td><td>${legCell(p, 'volta', v)}</td>` +
    `<td>${stayCell(p, applicable, v)}</td></tr>`
  );
}

function outsideHtml(list, { esc, canEdit }) {
  if (!list.length) return '';
  const items = list
    .map((o) => {
      const add =
        canEdit && o.existe
          ? ` <button class="btn compact" data-people-add="${esc(o.workerId)}">Adicionar à equipa</button>`
          : '';
      return `<li><b>${esc(o.nome)}</b> (${esc(o.voo ? `voo ${o.voo}` : o.onde)})${add}</li>`;
    })
    .join('');
  return `<div class="people-outside"><span>Fora da equipa:</span><ul>${items}</ul></div>`;
}

export function peopleBoardHtml(v) {
  const { people } = v;
  const n = people.pessoas.length;
  if (!n) return '<div class="empty">Sem equipa atribuída.</div>' + outsideHtml(people.foraDaEquipa, v);
  const head =
    '<thead><tr><th>Nome</th><th class="people-col-role">Função</th><th>Passe</th><th>Docs</th>' +
    '<th>Ida</th><th>Volta</th><th>Hotel · quarto</th></tr></thead>';
  const rows = people.pessoas.map((p) => personRow(p, people.alojamentoAplicavel, v)).join('');
  return (
    `<div class="people-summary" data-people-summary>${plural(n, 'pessoa', 'pessoas')}${summaryText(people.totais, people.pessoas)}</div>` +
    `<div class="people-board"><table class="people-table">${head}<tbody>${rows}</tbody></table></div>` +
    outsideHtml(people.foraDaEquipa, v)
  );
}

export function peopleTitle(people) {
  return `Equipa · ${plural(people.pessoas.length, 'pessoa', 'pessoas')}`;
}
