// Janelas da aplicação (modal). Todas as chamadas modal(html) passam por aqui; o app.js só delega.
// Modo "lateral" (omissão): painel à direita com a ficha visível; grelhas grandes em largura total.
// Modo "janela": janela centrada, como até à v0.53. Preferência em localStorage.slLitePanelMode.

const MODE_KEY = 'slLitePanelMode';
// Janelas largas, reconhecidas pelo conteúdo (sem mexer nos módulos de origem).
export const WIDE_SELECTORS = [
  '#cpTruckSelect', // Plano de Carga · LDM
  '#credMatrixHost', // Matriz de Credenciação
  '#adjEmailPreview', // Adjudicação de Transporte (quadro + e-mail)
  '#tamHost', // Mapa de Adjudicação de viagens
  '#addQuoteBtn', // Comparador de Cotações de Frete
  '#rlModalHost', // Rooming List
];

function readMode() {
  try {
    return localStorage.getItem(MODE_KEY) === 'janela' ? 'janela' : 'lateral';
  } catch {
    return 'lateral';
  }
}

const wantsWide = (box) => {
  const px = /(\d{3,4})px/.exec(box.style.width || '');
  return !!px && Number(px[1]) >= 900;
};

function makeWide(m, box) {
  if (m.classList.contains('wide')) return;
  m.classList.add('wide');
  box.insertAdjacentHTML(
    'afterbegin',
    '<button type="button" class="btn side-back-main" data-side-back-main>← Voltar à ficha</button>',
  );
  box
    .querySelector('[data-side-back-main]')
    .addEventListener('click', () => m.dispatchEvent(new Event('side-close')));
}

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
    document.body.classList.remove('modal-open', 'side-open');
    if (restore && returnFocus && document.contains(returnFocus)) returnFocus.focus();
    returnFocus = null;
  }

  // Posição do painel: abaixo do cabeçalho; as largas começam à direita do menu lateral.
  function place(m) {
    const header = document.querySelector('main > header');
    const main = document.querySelector('main');
    m.style.setProperty('--side-top', `${Math.max(0, header?.getBoundingClientRect().bottom || 0)}px`);
    m.style.setProperty('--side-left', `${Math.max(0, main?.getBoundingClientRect().left || 0)}px`);
  }

  function modal(html, opts = {}) {
    closeModal(false);
    returnFocus = document.activeElement;
    const lateral = readMode() === 'lateral';
    const m = document.createElement('div');
    m.className = 'modal';
    m.id = 'modal';
    m.setAttribute('role', 'presentation');
    m.innerHTML = `<div class="modal-box" id="modalContainer" role="dialog" aria-modal="true">${html}</div>`;
    const box = m.querySelector('.modal-box');
    if (lateral) {
      m.classList.add('side');
      if (opts.wide || WIDE_SELECTORS.some((s) => box.querySelector(s))) makeWide(m, box);
      // Janelas que pedem uma largura grande depois de abrir (style="width:…") passam a largas.
      new MutationObserver(() => wantsWide(box) && makeWide(m, box)).observe(box, {
        attributeFilter: ['style'],
      });
      place(m);
    }
    document.body.appendChild(m);
    document.body.classList.add(lateral ? 'side-open' : 'modal-open');
    const heading = box?.querySelector('h3');
    if (heading) {
      heading.id = 'modalTitle';
      box.setAttribute('aria-labelledby', 'modalTitle');
    }
    enhanceView(box, { page: 'modal', label: heading?.textContent || 'Janela' });
    markForm(box);
    m.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => closeModal()));
    m.addEventListener('side-close', () => closeModal());
    if (!lateral) {
      m.addEventListener('mousedown', (e) => {
        if (e.target === m) closeModal();
      });
    }
    requestAnimationFrame(() => {
      if (!m.isConnected || m.contains(document.activeElement)) return;
      const target =
        m.querySelector('[autofocus]:not([disabled])') ||
        m.querySelector(
          'input:not([type=hidden]):not([disabled]),select:not([disabled]),textarea:not([disabled])',
        ) ||
        m.querySelector('button:not([disabled]):not([data-side-back-main])');
      target?.focus();
    });
  }

  return {
    modal,
    closeModal,
    back() {},
    mode: readMode,
    setMode(mode) {
      try {
        localStorage.setItem(MODE_KEY, mode === 'janela' ? 'janela' : 'lateral');
      } catch {}
    },
    isOpen: () => !!$('#modal'),
    // Fecho pedido pelo utilizador (Esc, ×). Devolve false se o utilizador preferir não fechar.
    requestClose() {
      closeModal();
      return true;
    },
  };
}
