const escapeHtml = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

export function createInflightPool() {
  const pending = new Map();
  return {
    run(key, factory) {
      if (pending.has(key)) return pending.get(key);
      const promise = Promise.resolve().then(factory);
      pending.set(key, promise);
      promise
        .finally(() => {
          if (pending.get(key) === promise) pending.delete(key);
        })
        .catch(() => {});
      return promise;
    },
    clear(key) {
      if (key === undefined) pending.clear();
      else pending.delete(key);
    },
    get size() {
      return pending.size;
    },
  };
}

export function frameCoalesce(
  fn,
  { raf = globalThis.requestAnimationFrame, caf = globalThis.cancelAnimationFrame } = {},
) {
  let frame = 0,
    lastArgs = null,
    lastThis = null;
  const request = typeof raf === 'function' ? raf : (cb) => setTimeout(cb, 0);
  const cancel = typeof caf === 'function' ? caf : clearTimeout;
  function wrapped(...args) {
    lastArgs = args;
    lastThis = this;
    if (frame) cancel(frame);
    frame = request(() => {
      frame = 0;
      const a = lastArgs,
        t = lastThis;
      lastArgs = lastThis = null;
      fn.apply(t, a);
    });
  }
  wrapped.cancel = () => {
    if (frame) cancel(frame);
    frame = 0;
    lastArgs = lastThis = null;
  };
  wrapped.flush = () => {
    if (frame) cancel(frame);
    frame = 0;
    if (lastArgs) {
      const a = lastArgs,
        t = lastThis;
      lastArgs = lastThis = null;
      fn.apply(t, a);
    }
  };
  return wrapped;
}

export function pageErrorHtml(label, message) {
  return `<section class="view-error" role="alert"><div class="view-error-icon">!</div><div>
    <span>Não foi possível abrir</span><h3>${escapeHtml(label || 'esta área')}</h3>
    <p>${escapeHtml(message || 'Ocorreu um erro inesperado.')}</p><div class="actions"><button
    class="btn primary" data-view-retry>Tentar novamente</button><button class="btn"
    data-view-home>Voltar ao Hoje</button></div></div></section>`;
}

// Botões cujo texto visível é só um símbolo: nome acessível (o título, se houver; senão o do símbolo).
const ICON_NAMES = {
  '✕': 'Fechar',
  '✖': 'Fechar',
  '×': 'Remover',
  '→': 'Abrir',
  '←': 'Voltar',
  '↑': 'Subir',
  '↓': 'Descer',
  '▾': 'Mostrar opções',
  '▸': 'Expandir',
  '⋯': 'Mais ações',
  '⋮': 'Mais ações',
  '…': 'Mais ações',
  '✎': 'Editar',
  '✏️': 'Editar',
  '🗑': 'Eliminar',
  '🗑️': 'Eliminar',
  '✓': 'Confirmar',
  '+': 'Adicionar',
};
const ICON_ONLY = /^[\s✕✖×→←↑↓▾▸⋯⋮…✎✏️🗑️✓+＋–−-]+$/u;
export function labelIconButtons(root) {
  root.querySelectorAll?.('button,summary').forEach((b) => {
    const text = (b.textContent || '').trim();
    if (!text || !ICON_ONLY.test(text) || b.hasAttribute('aria-label') || b.hasAttribute('aria-labelledby'))
      return;
    const name =
      (b.getAttribute('title') || '').trim() || ICON_NAMES[text.replace(/️/g, '')] || ICON_NAMES[text];
    if (name) b.setAttribute('aria-label', name);
  });
}

// Rotula também o que for desenhado depois (secções da ficha, janelas): observa o corpo da página.
export function watchIconButtons(root = document.body) {
  const label = (n) => {
    if (!n.isConnected) return;
    if (n.matches('button,summary')) labelIconButtons({ querySelectorAll: () => [n] });
    labelIconButtons(n);
  };
  new MutationObserver((list) => {
    for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1) label(n);
  }).observe(root, { childList: true, subtree: true });
  labelIconButtons(root);
}

export function enhanceView(root, { page = '', label = '' } = {}) {
  if (!root) return { tables: 0, buttons: 0 };
  root.dataset.page = page;
  root.classList.add('ux-enhanced');
  root.setAttribute('aria-label', label || page || 'Conteúdo');
  let tables = 0,
    buttons = 0;
  root.querySelectorAll?.('.table').forEach((table, i) => {
    tables++;
    if (!table.hasAttribute('tabindex')) table.tabIndex = 0;
    if (!table.hasAttribute('role')) table.setAttribute('role', 'region');
    if (!table.hasAttribute('aria-label')) {
      const card = table.closest('.card'),
        heading = card?.querySelector('h3,h4')?.textContent?.trim();
      table.setAttribute('aria-label', heading || `Tabela ${i + 1}`);
    }
  });
  root.querySelectorAll?.('button').forEach((button) => {
    buttons++;
    if (button.disabled) button.setAttribute('aria-disabled', 'true');
    else button.removeAttribute('aria-disabled');
  });
  return { tables, buttons };
}

export function createPageLifecycle() {
  let active = null,
    serial = 0;
  const disposeState = (state) => {
    if (!state || state.disposed) return;
    state.disposed = true;
    try {
      state.controller.abort();
    } catch {}
    for (const fn of state.cleanups.splice(0).reverse())
      try {
        fn();
      } catch {}
  };
  return {
    begin(page = '') {
      disposeState(active);
      const state = { id: ++serial, page, controller: new AbortController(), cleanups: [], disposed: false };
      active = state;
      return {
        id: state.id,
        page,
        signal: state.controller.signal,
        active: () => active === state && !state.disposed,
        onCleanup(fn) {
          if (typeof fn !== 'function') return fn;
          if (state.disposed) {
            try {
              fn();
            } catch {}
          } else state.cleanups.push(fn);
          return fn;
        },
      };
    },
    dispose() {
      disposeState(active);
      active = null;
    },
    get activePage() {
      return active?.page || '';
    },
    get activeId() {
      return active?.id || 0;
    },
  };
}
