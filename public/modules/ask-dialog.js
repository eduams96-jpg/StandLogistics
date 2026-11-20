// Pergunta de texto simples em janela própria. Substitui window.prompt(), que a aplicação desktop (Electron) não suporta.
// Devolve uma Promise com o texto escrito, ou null se o utilizador cancelar.
export function askText(label, defaultValue = '') {
  return new Promise((resolve) => {
    const origin = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'ask-dialog-overlay';
    overlay.innerHTML = `<form class="ask-dialog" role="dialog" aria-modal="true" aria-labelledby="askDialogLabel"><label
      id="askDialogLabel" for="askDialogInput"></label><input
      id="askDialogInput" type="text" autocomplete="off"><div class="ask-dialog-actions"><button type="button" class="btn"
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
      if (origin?.isConnected) origin.focus({ preventScroll: true });
      resolve(value);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        done(null);
      } else if (e.key === 'Tab') {
        // Foco preso na pergunta (e longe do atalho global das janelas).
        e.stopPropagation();
        const items = [...form.querySelectorAll('input,button')];
        const [first, last] = [items[0], items[items.length - 1]];
        if (!form.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey ? document.activeElement === first : document.activeElement === last) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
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
