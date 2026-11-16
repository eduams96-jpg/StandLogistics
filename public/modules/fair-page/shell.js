// Ficha da Feira: separadores de fase (Orçamentar · Preparar · Montar · Feira · Fechar · Ver tudo).
// O separador ativo vive em `.fair-page[data-tab]`; o CSS (styles/fair-page.css) esconde as secções
// cujo `data-phases` não inclui essa fase. Guardado por feira em sessionStorage.
import { TABS, TAB_LABELS, tabCounts } from './phases.js';

const storageKey = (fairId) => `slFairTab:${fairId}`;

export function fairTabsHtml(status, active) {
  const counts = tabCounts(status);
  const tabs = TABS.map((tab) => {
    const n = counts[tab] ? ` <span class="fair-tab-count">${counts[tab]}</span>` : '';
    return (
      `<button type="button" role="tab" class="fair-tab" data-fair-tab="${tab}" ` +
      `aria-selected="${tab === active}">${TAB_LABELS[tab]}${n}</button>`
    );
  });
  return `<nav class="fair-tabs" role="tablist" aria-label="Fases da feira">${tabs.join('')}</nav>`;
}

export function savedTab(fairId) {
  try {
    return sessionStorage.getItem(storageKey(fairId));
  } catch {
    return null;
  }
}

export function showFairTab(page, tab, fairId) {
  if (!page || !TABS.includes(tab)) return;
  page.dataset.tab = tab;
  page
    .querySelectorAll('[data-fair-tab]')
    .forEach((b) => b.setAttribute('aria-selected', String(b.dataset.fairTab === tab)));
  try {
    sessionStorage.setItem(storageKey(fairId), tab);
  } catch {}
}

// Os separadores ficam fixos logo abaixo do cabeçalho da ficha, cuja altura muda com a largura.
function trackStickyOffsets(page) {
  const head = page.querySelector('.fair-detail-head');
  if (!head) return;
  const update = () => {
    const appHeader = document.querySelector('main > header');
    if (appHeader) page.style.setProperty('--fair-top', `${appHeader.offsetHeight}px`);
    page.style.setProperty('--fair-head-h', `${head.offsetHeight}px`);
  };
  update();
  if (typeof ResizeObserver === 'function') new ResizeObserver(update).observe(head);
}

export function bindFairTabs(page, fairId) {
  if (!page) return;
  trackStickyOffsets(page);
  page.querySelector('.fair-tabs')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fair-tab]');
    if (b) showFairTab(page, b.dataset.fairTab, fairId);
  });
}
