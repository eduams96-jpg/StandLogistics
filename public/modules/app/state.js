// Estado da sessão e da página (único dono): token, utilizador, página atual, modo local, âmbito da página.
import { createInflightPool, createPageLifecycle } from '../runtime-polish.js';

export const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
export const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
export let token = localStorage.getItem('slLiteToken') || '',
  user = null,
  current = 'today',
  desktopLocalMode = false,
  activePageScope = null;
export function setToken(v) {
  token = v;
}
export function setUser(v) {
  user = v;
}
export function setCurrent(v) {
  current = v;
}
export function setDesktopLocalMode(v) {
  desktopLocalMode = v;
}
export function setActivePageScope(v) {
  activePageScope = v;
}
export const inflightReads = createInflightPool(),
  pageLifecycle = createPageLifecycle();
