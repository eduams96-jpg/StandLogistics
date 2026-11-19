// Pergunta de texto simples em janela própria. Substitui window.prompt(), que a aplicação desktop (Electron) não suporta.
// Devolve uma Promise com o texto escrito, ou null se o utilizador cancelar.
export function askText(label, defaultValue = '') {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'ask-dialog-overlay';
    overlay.innerHTML = `<form class="ask-dialog" role="dialog" aria-modal="true"><label></label><input
      type="text" autocomplete="off"><div class="ask-dialog-actions"><button type="button" class="btn"
      data-ask-cancel>Cancelar</button><button type="submit" class="btn primary">OK</button></div></form>`;
    const form = overlay.querySelector('form'),
      input = overlay.querySelector('input');
    const labelEl = overlay.querySelector('label');
    String(label || '')
      .split('\n')
      .forEach((line, i) => {
        if (i) labelEl.appendChild(document.createElement('br'));
        labelEl.appendChild(document.createTextNode(line));
      });
    input.value = defaultValue ?? '';
    const done = (value) => {
      document.removeEventListener('keydown', onKey, true);
      overlay.remove();
      resolve(value);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        done(null);
      }
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      done(input.value);
    };
    overlay.querySelector('[data-ask-cancel]').onclick = () => done(null);
    overlay.addEventListener('mousedown', (e) => {
      if (e.target === overlay) done(null);
    });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(overlay);
    input.focus();
    input.select();
  });
}
