// Cabeçalho de grupo «por feira» das listas Viagens e Transportes: nome, datas, resumo e avisos clicáveis.
// Cada aviso leva o destino na ficha da feira (fase + secção), como as células da antiga tabela «Por feira».
import { openFairAt } from './open-fair.js';

// dd/mm de uma data ISO.
export const dayMonth = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');

// extraHtml: HTML já escapado pelo chamador (ex.: botões de perna, «+ Camião»).
// badges: [{ label, tone: 'bad'|'warn', target: { fase, seccao } }]
export function groupHeadHtml({ id, name, dates = '', meta = '', extraHtml = '', badges = [], esc }) {
  const badgeHtml = badges
    .map(
      (b) =>
        `<button type="button" class="fair-group-badge tone-${esc(b.tone || 'warn')}" data-group-go="${esc(id)}" ` +
        `data-group-fase="${esc(b.target?.fase || '')}" data-group-seccao="${esc(b.target?.seccao || '')}">${esc(b.label)}</button>`,
    )
    .join('');
  return (
    `<div class="fair-group-head"><button type="button" class="fair-group-name" data-group-go="${esc(id)}" ` +
    `data-group-fase="preparar" data-group-seccao="">${esc(name)}</button>` +
    (dates ? `<span class="fair-group-dates">${esc(dates)}</span>` : '') +
    (meta ? `<span class="fair-group-meta">${esc(meta)}</span>` : '') +
    extraHtml +
    (badgeHtml ? `<span class="fair-group-badges">${badgeHtml}</span>` : '') +
    '</div>'
  );
}

// Trata o clique num nome/aviso de grupo; devolve true se o evento era de um deles.
export function handleGroupClick(e, ctx) {
  const b = e.target.closest?.('[data-group-go]');
  if (!b) return false;
  const target = { fase: b.dataset.groupFase || undefined, seccao: b.dataset.groupSeccao || undefined };
  openFairAt(ctx, b.dataset.groupGo, target).catch((err) =>
    ctx.toast?.(err?.message || 'Não foi possível abrir a feira.'),
  );
  return true;
}
