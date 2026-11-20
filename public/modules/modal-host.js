// Janelas da aplicação: todas as chamadas modal(html) passam por aqui (o app.js só delega).
// Modo "lateral" (omissão): painel à direita; o resto do painel lateral está em side-panel.js,
// carregado em segundo plano. Modo "janela": janela centrada. Preferência: localStorage.slLitePanelMode.
const MODE_KEY = 'slLitePanelMode';
const FOCUSABLE =
  'button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),a[href],summary,[tabindex]:not([tabindex="-1"])';

function readMode() {
  try {
    return localStorage.getItem(MODE_KEY) === 'janela' ? 'janela' : 'lateral';
  } catch {
    return 'lateral';
  }
}

// Como voltar a achar o botão de origem se a vista for redesenhada (id, ou o primeiro atributo data-*).
function focusKey(el) {
  if (!el?.getAttribute) return '';
  if (el.id) return `#${CSS.escape(el.id)}`;
  const a = [...el.attributes].find((x) => x.name.startsWith('data-'));
  return a ? `[${a.name}="${CSS.escape(a.value)}"]` : '';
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

  // `runHook`: só o fecho pedido pelo utilizador corre o gancho onClose (nunca um fecho programático).
  function close(restore, runHook) {
    const m = $('#modal');
    if (!m) return;
    const [y, key] = [window.scrollY, focusKey(returnFocus)];
    m.remove();
    side?.reset();
    document.body.classList.remove('modal-open', 'side-open');
    if (restore && returnFocus && document.contains(returnFocus)) returnFocus.focus({ preventScroll: true }); // a ficha fica onde estava (o "→" está no topo)
    returnFocus = null;
    const onClose = runHook ? m.slOnClose : null;
    m.slOnClose = null;
    // O gancho pode redesenhar a vista (ex.: Transporte): a ficha fica no mesmo sítio e o foco volta ao botão.
    const redrawn = onClose?.();
    if (restore && redrawn?.then)
      redrawn.then(() => {
        window.scrollTo({ top: y, behavior: 'instant' });
        const lost = !document.activeElement || document.activeElement === document.body;
        if (lost && key) document.querySelector(key)?.focus({ preventScroll: true });
      });
  }

  const closeModal = (restore = true) => close(restore, false);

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
      m.addEventListener('side-close', () => requestClose({ all: true }));
      m.addEventListener('side-back', () => requestClose());
      if (!lateral) m.addEventListener('mousedown', (e) => e.target === m && close(true, true));
      // Gancho de fecho: só na janela criada agora (uma empilhada fecha com a de baixo).
      m.slOnClose = typeof opts.onClose === 'function' ? opts.onClose : null;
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
    } else box.setAttribute('aria-label', 'Janela');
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
      if (target) target.focus();
      else {
        box.tabIndex = -1;
        box.focus({ preventScroll: true });
      }
    });
  }

  // Tab/Shift+Tab ficam presos na janela do topo (chamado pelo atalho global de teclado do app.js).
  function trapTab(e) {
    const box = $('#modalContainer');
    if (!box || e.key !== 'Tab') return;
    const items = [...box.querySelectorAll(FOCUSABLE)].filter((x) => x.getClientRects().length);
    if (!items.length) return e.preventDefault();
    const [first, last] = [items[0], items[items.length - 1]];
    const at = document.activeElement;
    const inside = box.contains(at);
    // Painel lateral: a ficha continua utilizável atrás, o Tab só dá a volta quando o foco já está no painel.
    if (!inside && $('#modal')?.classList.contains('side')) return;
    if (!inside || (e.shiftKey && (at === first || at === box)) || (!e.shiftKey && at === last)) {
      e.preventDefault();
      (e.shiftKey && inside ? last : first).focus();
    }
  }

  // Fecho pedido pelo utilizador (Esc, ×, Cancelar, Voltar à ficha). Devolve false se preferir não fechar.
  // Numa janela aberta a partir de outra, fechar volta à anterior; "all" fecha tudo (Voltar à ficha, mudar de página).
  // `hook`: false ao mudar de página (a ficha não se redesenha por cima da página nova).
  function requestClose({ all = false, hook = true } = {}) {
    const box = $('#modalContainer');
    const ask = () => confirm('Há alterações por gravar. Fechar mesmo assim?');
    if (!all && side?.depth()) {
      if (box?.dataset.dirty && !ask()) return false;
      side.back();
      return true;
    }
    if ((box?.dataset.dirty || side?.anyDirty()) && !ask()) return false;
    close(true, hook);
    return true;
  }

  return {
    modal,
    closeModal,
    trapTab,
    back: () => side?.back(),
    mode: readMode,
    setMode(mode) {
      try {
        localStorage.setItem(MODE_KEY, mode === 'janela' ? 'janela' : 'lateral');
      } catch {}
    },
    isOpen: () => !!$('#modal'),
    requestClose,
    // Antes de mudar de página: false se o utilizador quiser ficar (alterações por gravar).
    leave: () => !$('#modal') || requestClose({ all: true, hook: false }),
  };
}
