// Menu rápido "＋ Criar" da ficha da Feira (botão no painel "O que falta" e tecla "+").
// O Mapa de Controlo antigo foi substituído pelo painel "O que falta" (fair-status-panel.js).

export const QUICK_ADD = [
  ['#fairAddTravel', '✈️ Viagem / Hotel / Carro'],
  ['#fairAddStay', '🏨 Alojamento'],
  ['#fairAddTruck', '🚛 Camião'],
  ['#fairAddTransportDoc', '📄 Documento de transporte'],
  ['#fairAddProject', '📐 Projeto / Stand'],
  ['#fairAddPoint', '📋 Tarefa / ponto'],
  ['#fairAddFile', '📎 Ficheiro'],
  ['#fairAddContact', '👤 Contacto'],
  ['#fairAddOccurrence', '⚠️ Ocorrência'],
];

let quickBound = false;

// Tecla "+" (só na ficha da Feira, fora de campos de texto e sem janela aberta).
export function bindQuickAdd() {
  if (quickBound) return;
  quickBound = true;
  document.addEventListener('keydown', (e) => {
    if (e.key !== '+' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!document.querySelector('#fairStatusPanel') || document.querySelector('#modal')) return;
    if (e.target.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    e.preventDefault();
    openQuickAdd();
  });
}

export function openQuickAdd() {
  document.querySelector('#cmQuick')?.remove();
  const box = document.createElement('div');
  box.id = 'cmQuick';
  box.className = 'cm-quick';
  const items = QUICK_ADD.filter(([id]) => document.querySelector(id))
    .map(
      ([id, label], i) =>
        `<button type="button" data-quick="${id}">${i < 9 ? `<kbd>${i + 1}</kbd>` : ''}${label}</button>`,
    )
    .join('');
  box.innerHTML = `<div class="cm-quick-box" role="menu"><b>Criar na feira</b>${items}<small>Esc para fechar</small></div>`;
  document.body.appendChild(box);
  const close = () => {
    box.remove();
    document.removeEventListener('keydown', onKey, true);
  };
  const run = (id) => {
    close();
    document.querySelector(id)?.click();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
    const n = Number(e.key);
    if (n >= 1 && n <= 9) {
      const b = box.querySelectorAll('[data-quick]')[n - 1];
      if (b) {
        e.preventDefault();
        run(b.dataset.quick);
      }
    }
  };
  document.addEventListener('keydown', onKey, true);
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-quick]');
    if (b) run(b.dataset.quick);
    else if (e.target === box) close();
  });
  box.querySelector('[data-quick]')?.focus();
}
