// Moldura comum dos blocos "Por feira" (Viagens e Transportes): um pedido, recolher guardado, linha destacada.
import { openFairAt } from './open-fair.js';

const storageKey = (area) => `slAreaOverviewCollapsed:${area}`;

function readCollapsed(area) {
  try {
    return localStorage.getItem(storageKey(area)) === '1';
  } catch {
    return false;
  }
}

function saveCollapsed(area, collapsed) {
  try {
    localStorage.setItem(storageKey(area), collapsed ? '1' : '0');
  } catch {}
}

// Zeros como "·"; números > 0 são botões que abrem a ficha.
export function countCell(col, n, go) {
  const v = Number(n) || 0;
  const inner =
    v > 0 ? `<button type="button" class="area-overview-link" data-area-go="${go}">${v}</button>` : '·';
  return `<td class="num" data-col="${col}">${inner}</td>`;
}

// dd/mm de uma data ISO.
export const dayMonth = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');

function markSelected(host, fairId) {
  host.querySelectorAll('[data-area-fair]').forEach((tr) => {
    tr.classList.toggle('is-selected', !!fairId && tr.dataset.areaFair === String(fairId));
  });
}

// area: 'travel' | 'fleet'; head: <th>…; row(fair, esc): <tr data-area-fair> …; targets: data-area-go → { fase, seccao }.
export async function renderAreaBlock(host, ctx, { area, selectId, selectedFairId, head, row, targets }) {
  if (!host) return;
  let fairs;
  try {
    fairs = (await ctx.api('/areas/overview')).fairs || [];
  } catch {
    fairs = [];
  }
  if (!host.isConnected) return;
  if (!fairs.length) {
    host.innerHTML = '';
    return;
  }
  const collapsed = readCollapsed(area);
  const bodyId = `areaOverviewBody-${area}`;
  host.innerHTML =
    `<section class="card area-overview-card"><div class="area-overview-head"><h4>Por feira</h4>` +
    `<button type="button" class="btn compact" data-area-toggle aria-controls="${bodyId}" ` +
    `aria-expanded="${!collapsed}">${collapsed ? 'Mostrar' : 'Recolher'}</button></div>` +
    `<div class="area-overview-body" id="${bodyId}"${collapsed ? ' hidden' : ''}>` +
    `<table class="area-overview"><thead><tr>${head}</tr></thead>` +
    `<tbody>${fairs.map((f) => row(f, ctx.esc)).join('')}</tbody></table></div></section>`;
  markSelected(host, selectedFairId);
  host.onclick = (e) => {
    const toggle = e.target.closest('[data-area-toggle]');
    if (toggle) {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? 'Recolher' : 'Mostrar';
      host.querySelector('.area-overview-body').hidden = !open;
      return saveCollapsed(area, !open);
    }
    const go = e.target.closest('[data-area-go]');
    const fairId = go?.closest('[data-area-fair]')?.dataset.areaFair;
    if (fairId)
      openFairAt(ctx, fairId, targets[go.dataset.areaGo] || {}).catch((err) =>
        ctx.toast?.(err?.message || 'Não foi possível abrir a feira.'),
      );
  };
  // O filtro/seletor da página só destaca a linha (o bloco não filtra a tabela da página).
  const select = document.getElementById(selectId);
  select?.addEventListener('change', () => markSelected(host, select.value));
}
