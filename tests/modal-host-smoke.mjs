// Janelas (modal-host.js): o gancho `onClose` só corre quando o utilizador fecha a janela,
// nunca num fecho programático (closeModal(), nova janela por cima, mudar de página, terminar sessão).
// DOM mínimo de mentira: o módulo só precisa de um nó #modal, do corpo e de alguns globais.
import assert from 'node:assert/strict';

let current = null;
const listeners = (el) => (el.listeners ||= {});
function fakeEl() {
  const el = {
    dataset: {},
    classList: { add() {}, remove() {}, contains: () => false },
    attributes: [],
    isConnected: false,
    setAttribute() {},
    addEventListener(type, fn) {
      (listeners(el)[type] ||= []).push(fn);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    contains: () => false,
    getClientRects: () => [],
    insertAdjacentHTML() {
      el.lastElementChild = fakeEl();
    },
    remove() {
      el.isConnected = false;
      if (current === el) current = null;
    },
  };
  return el;
}
const fire = (el, type, e = {}) => (listeners(el)[type] || []).forEach((fn) => fn({ target: el, ...e }));
globalThis.window = { scrollY: 0, scrollTo() {} };
globalThis.document = {
  body: {
    classList: { add() {}, remove() {} },
    appendChild(el) {
      el.isConnected = true;
      current = el;
    },
  },
  activeElement: null,
  contains: () => false,
  createElement: fakeEl,
  querySelector: () => null,
};
globalThis.localStorage = { getItem: () => 'janela', setItem() {} };
globalThis.CSS = { escape: (s) => s };
globalThis.requestAnimationFrame = () => 0;
let asked = 0;
let answer = true;
globalThis.confirm = () => (asked++, answer);

const { createModalHost } = await import('../public/modules/modal-host.js');
const host = createModalHost({
  $: (s) => (s === '#modal' ? current : s === '#modalContainer' ? current?.lastElementChild : null),
});
await new Promise((r) => setTimeout(r, 20)); // side-panel.js carrega em segundo plano

let ran = 0;
const open = () => host.modal('<h3>X</h3>', { onClose: () => void ran++ });

// closeModal() programático: não corre o gancho
open();
host.closeModal();
assert.equal(ran, 0);
assert.equal(current, null);

// Nova janela por cima (modo janela): fechar a anterior não corre o gancho dela
open();
open();
assert.equal(ran, 0);

// Fecho do utilizador (Esc, ×, Cancelar): corre uma só vez
assert.equal(host.requestClose(), true);
assert.equal(ran, 1);
assert.equal(current, null);

// Mudar de página (leave) fecha sem redesenhar a ficha por cima da página nova
open();
assert.equal(host.leave(), true);
assert.equal(ran, 1);

// Alterações por gravar: recusar mantém a janela e não corre o gancho; aceitar corre
open();
current.lastElementChild.dataset.dirty = '1';
answer = false;
assert.equal(host.requestClose(), false);
assert.equal(ran, 1);
assert.ok(current);
answer = true;
assert.equal(host.requestClose(), true);
assert.equal(ran, 2);
assert.equal(asked, 2);

// Clicar fora da janela (modo janela) é fecho do utilizador
open();
const m = current;
fire(m, 'mousedown', { target: m });
assert.equal(ran, 3);

console.log('modal-host-smoke OK');
