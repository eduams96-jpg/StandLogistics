// Janelas da aplicação (modal). Todas as chamadas modal(html) passam por aqui; o app.js só delega.
// v0.54: preparação para o painel lateral — nesta etapa o comportamento é o das janelas centradas.

export function createModalHost({
  $ = (s) => document.querySelector(s),
  enhanceView = () => {},
  markForm = () => {},
} = {}) {
  let returnFocus = null;

  function closeModal(restore = true) {
    const m = $('#modal');
    if (!m) return;
    m.remove();
    document.body.classList.remove('modal-open');
    if (restore && returnFocus && document.contains(returnFocus)) returnFocus.focus();
    returnFocus = null;
  }

  function modal(html) {
    closeModal(false);
    returnFocus = document.activeElement;
    const m = document.createElement('div');
    m.className = 'modal';
    m.id = 'modal';
    m.setAttribute('role', 'presentation');
    m.innerHTML = `<div class="modal-box" id="modalContainer" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(m);
    document.body.classList.add('modal-open');
    const box = m.querySelector('.modal-box');
    const heading = box?.querySelector('h3');
    if (heading) {
      heading.id = 'modalTitle';
      box.setAttribute('aria-labelledby', 'modalTitle');
    }
    enhanceView(box, { page: 'modal', label: heading?.textContent || 'Janela' });
    markForm(box);
    m.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => closeModal()));
    m.addEventListener('mousedown', (e) => {
      if (e.target === m) closeModal();
    });
    requestAnimationFrame(() => {
      if (!m.isConnected || m.contains(document.activeElement)) return;
      const target =
        m.querySelector('[autofocus]:not([disabled])') ||
        m.querySelector(
          'input:not([type=hidden]):not([disabled]),select:not([disabled]),textarea:not([disabled])',
        ) ||
        m.querySelector('button:not([disabled])');
      target?.focus();
    });
  }

  return {
    modal,
    closeModal,
    back() {},
    mode: () => 'janela',
    setMode() {},
    isOpen: () => !!$('#modal'),
    // Fecho pedido pelo utilizador (Esc, ×). Devolve false se o utilizador preferir não fechar.
    requestClose() {
      closeModal();
      return true;
    },
  };
}
