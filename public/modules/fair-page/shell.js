// Ficha da Feira: separadores de fase (Orçamentar · Preparar · Montar · Feira · Fechar · Ver tudo).
// O separador ativo vive em `.fair-page[data-tab]`; o CSS (styles/fair-page.css) esconde as secções
// cujo `data-phases` não inclui essa fase. Guardado por feira em sessionStorage.
import { PHASES, PHASE_ACTIONS, TABS, TAB_LABELS, tabCounts } from './phases.js';

const storageKey = (fairId) => `slFairTab:${fairId}`;

export function fairTabsHtml(status, active) {
  const counts = tabCounts(status);
  const tabs = TABS.map((tab) => {
    const n = counts[tab] ? ` <span class="fair-tab-count">${counts[tab]}</span>` : '';
    return (
      `<button type="button" role="tab" class="fair-tab" id="fairTab-${tab}" data-fair-tab="${tab}" ` +
      `aria-controls="fairTabPanel" aria-selected="${tab === active}" tabindex="${tab === active ? 0 : -1}">${TAB_LABELS[tab]}${n}</button>`
    );
  });
  return `<nav class="fair-tabs" role="tablist" aria-label="Fases da feira">${tabs.join('')}</nav>`;
}

// Atributos do painel das secções (todas desenhadas; o CSS esconde as que não são da fase ativa).
export const fairPanelAttrs = (active) =>
  ` id="fairTabPanel" role="tabpanel" aria-labelledby="fairTab-${active}"`;

// Fase atual em destaque no cabeçalho da ficha.
export function phaseTagHtml(fase) {
  if (!PHASES.includes(fase)) return '';
  return `<span class="tag fair-phase-tag" data-fair-phase="${fase}">Fase: ${TAB_LABELS[fase]}</span>`;
}

// Barra de ações por fase, por baixo dos separadores (o CSS mostra só a da fase ativa; "Ver tudo" mostra as 5).
// move = o próprio botão vive aqui (mesmo id); proxy = data-phase-click clica no botão original da ficha.
export function phaseBarsHtml(fairActive) {
  return PHASES.map((fase) => {
    const buttons = PHASE_ACTIONS[fase]
      .filter((a) => a.id !== 'fairClose' || fairActive)
      .map((a) => {
        const title = a.title ? ` title="${a.title}"` : '';
        const ref = a.kind === 'move' ? `id="${a.id}"` : `data-phase-click="${a.id}"`;
        return `<button class="btn${a.primary ? ' primary' : ''}" ${ref}${title}>${a.label}</button>`;
      });
    return (
      `<div class="fair-phase-bar" data-phases="${fase}">` +
      `<span class="fair-phase-bar-label">${TAB_LABELS[fase]}</span>${buttons.join('')}</div>`
    );
  }).join('');
}

// Clique programático num botão da ficha (salto): marca data-jump durante o clique, para quem o trata poder
// distinguir do clique do utilizador (ex.: "Ver todas as linhas" só abre, nunca fecha).
// `data` (ex.: { passo }) fica em data-* só durante o clique (o painel Transporte abre nesse passo).
export function jumpClick(btn, data = {}) {
  const keys = Object.keys(data).filter((k) => data[k]);
  btn.dataset.jump = '1';
  for (const k of keys) btn.dataset[k] = data[k];
  try {
    btn.click();
  } finally {
    delete btn.dataset.jump;
    for (const k of keys) delete btn.dataset[k];
  }
}

// Esconde os atalhos cujo botão original não existe nesta feira; o clique num atalho clica no original.
export function bindPhaseBars(page, { toast } = {}) {
  if (!page) return;
  page.querySelectorAll('[data-phase-click]').forEach((b) => {
    b.hidden = !document.getElementById(b.dataset.phaseClick);
    b.addEventListener('click', () => {
      const target = document.getElementById(b.dataset.phaseClick);
      if (target) jumpClick(target);
      else toast?.('Esta ação não está disponível nesta feira.');
    });
  });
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
  page.querySelectorAll('[data-fair-tab]').forEach((b) => {
    b.setAttribute('aria-selected', String(b.dataset.fairTab === tab));
    b.tabIndex = b.dataset.fairTab === tab ? 0 : -1;
  });
  page.querySelector('#fairTabPanel')?.setAttribute('aria-labelledby', `fairTab-${tab}`);
  try {
    sessionStorage.setItem(storageKey(fairId), tab);
  } catch {}
}

// Camiões de volta escondidos em Preparar, de ida em Fechar (styles/fair-page.css): separador que mostra cada perna.
const LEG_HIDDEN_IN = { volta: 'preparar', ida: 'fechar' };
const LEG_TAB = { volta: 'fechar', ida: 'preparar' };

// Garante que `el` fica visível na ficha: se o separador ativo o esconde, muda para `prefer` (se o elemento
// existir nessa fase) ou para a primeira fase do elemento. Sem elemento (secção que esta feira não tem), muda
// para `prefer`. Em "Ver tudo" não muda nada.
export function revealFairElement(el, prefer) {
  const page = el ? el.closest('.fair-page') : document.querySelector('.fair-page');
  if (!page || page.dataset.tab === 'tudo') return;
  const show = (tab) => showFairTab(page, tab, page.dataset.fairId);
  if (!el) {
    if (PHASES.includes(prefer) && prefer !== page.dataset.tab) show(prefer);
    return;
  }
  const phases = (el.closest('[data-phases]')?.dataset.phases || '')
    .split(' ')
    .filter((p) => PHASES.includes(p));
  if (phases.length && !phases.includes(page.dataset.tab)) show(phases.includes(prefer) ? prefer : phases[0]);
  const leg = el.closest('[data-leg]')?.dataset.leg;
  if (leg && LEG_HIDDEN_IN[leg] === page.dataset.tab) show(LEG_TAB[leg]);
}

// Os separadores ficam fixos logo abaixo do cabeçalho da ficha, cuja altura muda com a largura.
// Devolve a função que desliga o ResizeObserver (chamada ao redesenhar ou sair da ficha).
function trackStickyOffsets(page) {
  const head = page.querySelector('.fair-detail-head');
  if (!head) return () => {};
  const update = () => {
    const appHeader = document.querySelector('main > header');
    if (appHeader) page.style.setProperty('--fair-top', `${appHeader.offsetHeight}px`);
    page.style.setProperty('--fair-head-h', `${head.offsetHeight}px`);
  };
  update();
  if (typeof ResizeObserver !== 'function') return () => {};
  const observer = new ResizeObserver(update);
  observer.observe(head);
  return () => observer.disconnect();
}

export function bindFairTabs(page, fairId) {
  if (!page) return () => {};
  page.dataset.fairId = fairId;
  page.querySelector('.fair-tabs')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fair-tab]');
    if (b) showFairTab(page, b.dataset.fairTab, fairId);
  });
  // Teclado (padrão WAI-ARIA de separadores): setas mudam e focam o separador; Home/End o primeiro/último.
  page.querySelector('.fair-tabs')?.addEventListener('keydown', (e) => {
    const i = TABS.indexOf(e.target.closest('[data-fair-tab]')?.dataset.fairTab);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (i < 0 || next === undefined) return;
    e.preventDefault();
    const tab = TABS[(next + TABS.length) % TABS.length];
    showFairTab(page, tab, fairId);
    page.querySelector(`[data-fair-tab="${tab}"]`)?.focus();
  });
  return trackStickyOffsets(page);
}
