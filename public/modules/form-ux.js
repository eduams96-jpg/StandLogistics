// Pequenas ajudas de interface partilhadas pela aplicação (fora do app.js para respeitar o orçamento de tamanho).

// Asterisco de campo obrigatório junto ao nome do campo (e não numa linha por baixo).
export function markRequiredLabels(root) {
  root?.querySelectorAll('label').forEach((l) => {
    if (
      l.querySelector('.req-mark') ||
      !l.querySelector('input[required],select[required],textarea[required]')
    )
      return;
    const t = [...l.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    const mark = '<span class="req-mark"> *</span>';
    if (t) {
      const w = document.createElement('span');
      w.className = 'label-text';
      w.textContent = t.textContent.trim();
      w.insertAdjacentHTML('beforeend', mark);
      t.replaceWith(w);
    } else {
      const first = l.querySelector(':scope>span,:scope>b');
      if (first) first.insertAdjacentHTML('beforeend', mark);
    }
  });
}

// Abre um anexo: na aplicação desktop no programa predefinido do Windows; no browser num separador novo.
export async function openAttachment(path, { api, toast }) {
  const m = String(path || '').match(/^\/attachments\/([^/]+)\/download$/);
  if (!m) return toast('Ficheiro inválido');
  try {
    const r = await api(`/attachments/${encodeURIComponent(decodeURIComponent(m[1]))}/download-ticket`, {
      method: 'POST',
    });
    const url = `${location.origin}/api/attachments/download?ticket=${encodeURIComponent(r.ticket)}&inline=1`;
    if (window.standDesktop?.openAttachment) await window.standDesktop.openAttachment(url);
    else window.open(url, '_blank', 'noopener');
  } catch {
    toast('Não foi possível abrir o ficheiro');
  }
}

// Data final anterior à inicial? Só compara horas quando ambas as têm (um dia com hora de início e sem hora de fim é válido).
export function endBeforeStart(start, end) {
  const s = String(start || ''),
    e = String(end || '');
  return s.includes('T') && e.includes('T') ? e < s : e.slice(0, 10) < s.slice(0, 10);
}

// Marca os campos obrigatórios da janela e volta a marcar quando o conteúdo muda.
export function mark(box) {
  if (!box) return;
  markRequiredLabels(box);
  new MutationObserver(() => markRequiredLabels(box)).observe(box, { childList: true, subtree: true });
}
