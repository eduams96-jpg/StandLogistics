// Funções do painel lateral (carregadas em segundo plano pelo modal-host.js, fora do JS de arranque):
// janelas largas, "← voltar" entre painéis e posição abaixo do cabeçalho.

// Janelas largas, reconhecidas pelo conteúdo (sem mexer nos módulos de origem).
export const WIDE_SELECTORS = [
  '#cpTruckSelect', // Plano de Carga · LDM
  '#credMatrixHost', // Matriz de Credenciação
  '#adjEmailPreview', // Adjudicação de Transporte (quadro + e-mail)
  '#tamHost', // Mapa de Adjudicação de viagens
  '#addQuoteBtn', // Comparador de Cotações de Frete
  '#rlModalHost', // Rooming List
  '#npHost', // Bloco de Notas
  '#rtForm', // Nova Deslocação · voos, hotel e rent-a-car
  '#tiModalHost', // Agência de Viagens, Cotações & Itinerários
];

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

// Posição do painel: abaixo do cabeçalho; as largas começam à direita do menu lateral.
function place(m) {
  const header = document.querySelector('main > header');
  const main = document.querySelector('main');
  m.style.setProperty('--side-top', `${Math.max(0, header?.getBoundingClientRect().bottom || 0)}px`);
  m.style.setProperty('--side-left', `${Math.max(0, main?.getBoundingClientRect().left || 0)}px`);
}

export function createSideExtension({ $ = (s) => document.querySelector(s) } = {}) {
  const stack = []; // painéis anteriores: { box, wide }

  // Volta ao painel anterior (o mesmo nó, com os valores e os handlers que tinha).
  function back() {
    const m = $('#modal');
    const prev = stack.pop();
    if (!m || !prev) return;
    m.firstElementChild?.remove();
    m.classList.toggle('wide', prev.wide);
    m.append(prev.box);
    if (prev.opener && prev.box.contains(prev.opener)) prev.opener.focus({ preventScroll: true });
  }

  return {
    back,
    reset: () => (stack.length = 0),
    depth: () => stack.length,
    anyDirty: () => stack.some((x) => x.box.dataset.dirty),
    // Antes de mostrar uma janela com um painel já aberto: o atual vai para a pilha ("← <título>").
    // Redesenhar a mesma janela (mesmo título) substitui-a; o título de uma janela anterior volta a ela.
    push(m, html) {
      const box = m.firstElementChild;
      const next = titleOf(html);
      const earlier = stack.findIndex((x) => titleOf(x.box) === next);
      if (earlier >= 0) stack.length = earlier;
      else if (next !== titleOf(box))
        stack.push({ box, wide: m.classList.contains('wide'), opener: document.activeElement });
      box?.remove();
      m.classList.remove('wide');
    },
    // Depois de inserir a janela: largura, botão "voltar" e posição.
    decorate(m, box, opts = {}) {
      if (opts.wide || WIDE_SELECTORS.some((s) => box.querySelector(s))) makeWide(m, box);
      new MutationObserver(() => m.contains(box) && wantsWide(box) && makeWide(m, box)).observe(box, {
        attributeFilter: ['style'],
      });
      const previous = stack.length ? titleOf(stack[stack.length - 1].box) || 'Voltar' : '';
      if (previous) {
        box.insertAdjacentHTML(
          'afterbegin',
          '<button type="button" class="btn side-back" data-side-back></button>',
        );
        const b = box.querySelector('[data-side-back]');
        b.textContent = `← ${previous}`;
        b.addEventListener('click', () => m.dispatchEvent(new Event('side-back')));
      }
      place(m);
    },
  };
}

// Cartão "Janelas" na página Definições: liga/desliga o painel lateral (preferência deste computador).
export function mountPanelModeSetting(root, host, toast = () => {}) {
  if (!root || root.querySelector('#panelModeSetting')) return;
  // Dentro da grelha das Definições (antes ficava por cima do título da página).
  (root.querySelector('.settings-grid') || root).insertAdjacentHTML(
    'afterbegin',
    '<section class="card" id="panelModeSetting"><h4>Janelas</h4>' +
      '<label class="settings-check"><input type="checkbox" id="panelModeToggle"> Janelas em painel lateral</label>' +
      '<small class="settings-note">Desligado: as janelas abrem ao centro, como antes. Fica guardado neste computador.</small></section>',
  );
  root.dispatchEvent(new CustomEvent('settings:cards-changed'));
  const box = root.querySelector('#panelModeToggle');
  box.checked = host.mode() === 'lateral';
  box.addEventListener('change', () => {
    host.setMode(box.checked ? 'lateral' : 'janela');
    toast('Preferência guardada');
  });
}
