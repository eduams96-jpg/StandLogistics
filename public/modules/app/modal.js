// Janela/painel modal da aplicação: o anfitrião é criado por initModalHost() no sítio onde o app.js sempre o criou.
import { createModalHost } from '../modal-host.js';
import { enhanceView } from '../runtime-polish.js';
import { $ } from './state.js';

export let modalHost = null;
export function initModalHost() {
  modalHost = createModalHost({
    $,
    enhanceView,
    markForm: (b) => import('../form-ux.js').then((x) => x.mark(b)),
  });
}
export function modal(h, o) {
  return modalHost.modal(h, o);
}
export function closeModal(r) {
  return modalHost.closeModal(r);
}
