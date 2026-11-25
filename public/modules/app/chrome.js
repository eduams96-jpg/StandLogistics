// Cromado da aplicação: títulos das páginas, aviso (toast), menu, densidade, favoritos e atalhos.
import { frameCoalesce } from '../runtime-polish.js';
import { isActiveFair } from '../fair-status/active.js';
import { favoritePages, recentPages, writeJsonLocal } from './local-store.js';
import { modal } from './modal.js';
import { $, current } from './state.js';

let toastTimer = null;
export const titles = {
  today: 'Hoje',
  fairs: 'Feiras',
  fleet: 'Transportes',
  'cargo-claims': 'Danos de Carga',
  field: 'Painel de Terreno',
  subcontractors: 'Subcontratados',
  projects: 'Projetos',
  planning: 'Planeamento',
  team: 'Equipa & Disponibilidade',
  capacity: 'Capacidade Anual',
  templates: 'Modelos',
  workers: 'Trabalhadores',
  documents: 'Documentação',
  travel: 'Viagens',
  suppliers: 'Fornecedores',
  money: 'Dinheiro',
  alerts: 'Automações & Alertas',
  communications: 'Comunicação',
  activity: 'Atividade',
  data: 'Dados',
  datahealth: 'Dados',
  reports: 'Análises',
  archive: 'Arquivo',
  control: 'Controlo Excel',
  imports: 'Dados',
  migration: 'Dados',
  files: 'Dados',
  setup: 'Configuração inicial',
  settings: 'Definições',
};
const fairActive = isActiveFair;
export function toast(s) {
  const e = $('#toast');
  if (!e) return;
  clearTimeout(toastTimer);
  e.textContent = s;
  e.classList.add('show');
  toastTimer = setTimeout(() => e.classList.remove('show'), 2600);
}
if (typeof window !== 'undefined')
  window.addEventListener('sl-invoiced-costs-kept', (e) => {
    const n = e.detail?.ids?.length || 0;
    // Depois do aviso da própria ação, que costuma chegar logo a seguir.
    setTimeout(
      () =>
        toast(
          n === 1
            ? 'Um custo já faturado foi mantido em Custos como "Gasto".'
            : `${n} custos já faturados foram mantidos em Custos como "Gasto".`,
        ),
      1200,
    );
  });
export function applyNavState() {
  const collapsed = localStorage.getItem('slLiteNavCollapsed') === '1';
  document.body.classList.toggle('nav-collapsed', collapsed);
  const b = $('#navCollapse');
  if (b) {
    b.textContent = collapsed ? '›' : '‹';
    b.setAttribute('aria-expanded', String(!collapsed));
    b.title = collapsed ? 'Expandir menu' : 'Recolher menu';
  }
}
export function toggleNav() {
  localStorage.setItem('slLiteNavCollapsed', localStorage.getItem('slLiteNavCollapsed') === '1' ? '0' : '1');
  applyNavState();
}
export function typingTarget(e) {
  const t = e?.target;
  return !!(t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
}
export function showShortcuts() {
  modal(
    `<div class="modal-head"><div><h3>Atalhos de teclado</h3>` +
      `<small>Os atalhos não são ativados enquanto estás a escrever num campo.</small></div>` +
      `<button class="btn" data-close>Fechar</button></div><div class="shortcut-grid">${[
        ['Ctrl K', 'Pesquisa global'],
        ['Alt N', 'Novo registo'],
        ['Alt H', 'Hoje'],
        ['Alt F', 'Feiras'],
        ['Alt P', 'Planeamento'],
        ['Alt W', 'Trabalhadores'],
        ['Alt A', 'Alertas'],
        ['Alt R', 'Análises'],
        ['Alt D', 'Dados'],
        ['?', 'Mostrar atalhos'],
        ['Esc', 'Fechar janela'],
      ]
        .map(([k, v]) => `<div><kbd>${k}</kbd><span>${v}</span></div>`)
        .join('')}</div>`,
  );
}
export function rememberPage(page) {
  if (!titles[page] || page === 'setup') return;
  const next = [page, ...recentPages().filter((x) => x !== page)].slice(0, 8);
  writeJsonLocal('slLiteRecentPages', next);
}
export function applyDensity() {
  const d = localStorage.getItem('slLiteDensity') || 'normal';
  document.body.classList.toggle('density-compact', d === 'compact');
  if ($('#densityBtn')) $('#densityBtn').textContent = d === 'compact' ? '↔' : '↕';
}
export function toggleDensity() {
  const d = (localStorage.getItem('slLiteDensity') || 'normal') === 'normal' ? 'compact' : 'normal';
  localStorage.setItem('slLiteDensity', d);
  applyDensity();
  toast(d === 'compact' ? 'Modo compacto' : 'Modo confortável');
}
export function toggleFavoritePage() {
  if (!titles[current] || current === 'setup') return;
  const f = favoritePages(),
    next = f.includes(current) ? f.filter((x) => x !== current) : [...f, current];
  writeJsonLocal('slLiteFavoritePages', next);
  refreshHeaderPrefs();
}
export function refreshHeaderPrefs() {
  if ($('#favoritePage')) {
    const active = favoritePages().includes(current);
    $('#favoritePage').textContent = active ? '★' : '☆';
    $('#favoritePage').setAttribute('aria-pressed', String(active));
    $('#favoritePage').title = active ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
  }
}
export function paintOnInput(el, fn) {
  if (!el) return null;
  const wrapped = frameCoalesce(fn);
  el.oninput = wrapped;
  return wrapped;
}
export function applyTheme() {
  const dark = localStorage.getItem('slLiteTheme') === 'dark';
  document.body.classList.toggle('theme-dark', dark);
  const b = $('#themeBtn');
  if (b) {
    b.textContent = dark ? '☀' : '☾';
    b.setAttribute('aria-pressed', String(dark));
    b.title = dark ? 'Alternar para modo claro' : 'Alternar para modo escuro';
  }
}
