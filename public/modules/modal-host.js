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

// Título de uma janela (h3), a partir do nó ou do HTML ainda por inserir.
function titleOf(boxOrHtml) {
  if (!boxOrHtml) return '';
  let root = boxOrHtml;
  if (typeof boxOrHtml === 'string') {
    root = document.createElement('template');
    root.innerHTML = boxOrHtml;
    root = root.content;
  }
  return root.querySelector('h3')?.textContent?.trim() || '';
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
  const stack = []; // painéis anteriores: { box, wide }

  function closeModal(restore = true) {
    const m = $('#modal');
    if (!m) return;
    m.remove();
    stack.length = 0;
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

  // Volta ao painel anterior (o mesmo nó, com os valores e os handlers que tinha).
  function back() {
    const m = $('#modal');
    const prev = stack.pop();
    if (!m || !prev) return;
    m.firstElementChild?.remove();
    m.classList.toggle('wide', prev.wide);
    m.append(prev.box);
  }

  function modal(html, opts = {}) {
    const lateral = readMode() === 'lateral';
    const open = $('#modal');
    let m;
    let previous = '';
    if (lateral && open?.classList.contains('side')) {
      // Um painel de cada vez: o atual vai para a pilha e fica disponível em "← <título>".
      // Redesenhar a mesma janela (mesmo título) substitui-a; o título de uma janela anterior volta a ela.
      m = open;
      const box = m.firstElementChild;
      const current = titleOf(box);
      const next = titleOf(html);
      const earlier = stack.findIndex((x) => titleOf(x.box) === next);
      if (earlier >= 0) stack.length = earlier;
      else if (next !== current) stack.push({ box, wide: m.classList.contains('wide') });
      box?.remove();
      m.classList.remove('wide');
      previous = stack.length ? titleOf(stack[stack.length - 1].box) || 'Voltar' : '';
    } else {
      closeModal(false);
      returnFocus = document.activeElement;
      m = document.createElement('div');
      m.className = lateral ? 'modal side' : 'modal';
      m.id = 'modal';
      m.setAttribute('role', 'presentation');
      m.addEventListener('side-close', () => closeModal());
      if (!lateral) {
        m.addEventListener('mousedown', (e) => {
          if (e.target === m) closeModal();
        });
      }
    }
    m.insertAdjacentHTML(
      'beforeend',
      `<div class="modal-box" id="modalContainer" role="dialog" aria-modal="true">${html}</div>`,
    );
    const box = m.lastElementChild;
    if (lateral) {
      if (opts.wide || WIDE_SELECTORS.some((s) => box.querySelector(s))) makeWide(m, box);
      // Janelas que pedem uma largura grande depois de abrir (style="width:…") passam a largas.
      new MutationObserver(() => m.contains(box) && wantsWide(box) && makeWide(m, box)).observe(box, {
        attributeFilter: ['style'],
      });
      if (previous) {
        box.insertAdjacentHTML(
          'afterbegin',
          '<button type="button" class="btn side-back" data-side-back></button>',
        );
        const b = box.querySelector('[data-side-back]');
        b.textContent = `← ${previous}`;
        b.addEventListener('click', back);
      }
      place(m);
    }
    if (!m.isConnected) document.body.appendChild(m);
    document.body.classList.add(lateral ? 'side-open' : 'modal-open');
    const heading = box?.querySelector('h3');
    if (heading) {
      heading.id = 'modalTitle';
      box.setAttribute('aria-labelledby', 'modalTitle');
    }
    enhanceView(box, { page: 'modal', label: heading?.textContent || 'Janela' });
    markForm(box);
    box.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => closeModal()));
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
    back,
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
