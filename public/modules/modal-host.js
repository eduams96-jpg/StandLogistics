// Janelas da aplicação: todas as chamadas modal(html) passam por aqui (o app.js só delega).
// Modo "lateral" (omissão): painel à direita; o resto do painel lateral está em side-panel.js,
// carregado em segundo plano. Modo "janela": janela centrada. Preferência: localStorage.slLitePanelMode.
const MODE_KEY = 'slLitePanelMode';

function readMode() {
  try {
    return localStorage.getItem(MODE_KEY) === 'janela' ? 'janela' : 'lateral';
  } catch {
    return 'lateral';
  }
}

export function createModalHost({
  $ = (s) => document.querySelector(s),
  enhanceView = () => {},
  markForm = () => {},
} = {}) {
  let returnFocus = null;
  let side = null;
  import('./side-panel.js').then(
    (x) => (side = x.createSideExtension({ $ })),
    () => {},
  );

  function closeModal(restore = true) {
    const m = $('#modal');
    if (!m) return;
    m.remove();
    side?.reset();
    document.body.classList.remove('modal-open', 'side-open');
    if (restore && returnFocus && document.contains(returnFocus)) returnFocus.focus();
    returnFocus = null;
  }

  function modal(html, opts = {}) {
    const lateral = readMode() === 'lateral';
    let m = $('#modal');
    if (lateral && side && m?.classList.contains('side')) side.push(m, html);
    else {
      closeModal(false);
      returnFocus = document.activeElement;
      m = document.createElement('div');
      m.className = lateral ? 'modal side' : 'modal';
      m.id = 'modal';
      m.setAttribute('role', 'presentation');
      m.addEventListener('side-close', () => requestClose());
      if (!lateral) m.addEventListener('mousedown', (e) => e.target === m && closeModal());
    }
    m.insertAdjacentHTML(
      'beforeend',
      `<div class="modal-box" id="modalContainer" role="dialog" aria-modal="true">${html}</div>`,
    );
    const box = m.lastElementChild;
    if (lateral) side?.decorate(m, box, opts);
    if (!m.isConnected) document.body.appendChild(m);
    document.body.classList.add(lateral ? 'side-open' : 'modal-open');
    const heading = box.querySelector('h3');
    if (heading) {
      heading.id = 'modalTitle';
      box.setAttribute('aria-labelledby', 'modalTitle');
    }
    enhanceView(box, { page: 'modal', label: heading?.textContent || 'Janela' });
    markForm(box);
    box.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => requestClose()));
    // Alterações por gravar: o primeiro input/change marca a janela; fechar pelo utilizador pergunta.
    const dirty = () => (box.dataset.dirty = '1');
    box.addEventListener('input', dirty);
    box.addEventListener('change', dirty);
    requestAnimationFrame(() => {
      if (!m.isConnected || m.contains(document.activeElement)) return;
      const field =
        'input:not([type=hidden]):not([disabled]),select:not([disabled]),textarea:not([disabled])';
      const target =
        m.querySelector('[autofocus]:not([disabled])') ||
        m.querySelector(field) ||
        m.querySelector('button:not([disabled]):not([data-side-back-main])');
      target?.focus();
    });
  }

  // Fecho pedido pelo utilizador (Esc, ×, Cancelar, Voltar à ficha). Devolve false se preferir não fechar.
  function requestClose() {
    const box = $('#modalContainer');
    if (box?.dataset.dirty && !confirm('Há alterações por gravar. Fechar mesmo assim?')) return false;
    closeModal();
    return true;
  }

  return {
    modal,
    closeModal,
    back: () => side?.back(),
    mode: readMode,
    setMode(mode) {
      try {
        localStorage.setItem(MODE_KEY, mode === 'janela' ? 'janela' : 'lateral');
      } catch {}
    },
    isOpen: () => !!$('#modal'),
    requestClose,
  };
}
