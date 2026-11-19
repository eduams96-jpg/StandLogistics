export function selectionCell(id, { checked = false, label = 'Selecionar' } = {}) {
  return `<span class="bulk-select-cell"><input type="checkbox" data-bulk-select="${String(id)}" ${checked ? 'checked' : ''} aria-label="${label}"></span>`;
}

export function selectionHead({ all = false, partial = false, label = 'Selecionar todos' } = {}) {
  return `<span class="bulk-select-cell"><input type="checkbox" data-bulk-select-all ${all ? 'checked' : ''} aria-label="${label}" data-partial="${partial ? '1' : '0'}"></span>`;
}

export function bulkActionBar({ count = 0, noun = 'registo', pluralNoun = '', actions = [] } = {}) {
  const plural = count === 1 ? noun : pluralNoun || `${noun}s`;
  return `<div class="bulk-action-bar ${count ? 'show' : ''}" data-bulk-bar>
    <div><b>${count}</b><span>${plural} selecionado${count === 1 ? '' : 's'}</span></div>
    <div class="actions">${actions.map((a) => `<button class="btn ${a.tone || ''}" data-bulk-action="${a.id}" ${count ? '' : 'disabled'}>${a.label}</button>`).join('')}</div>
  </div>`;
}

export function syncVisibleSelection(selected, visibleIds = []) {
  const visible = new Set(visibleIds.map(String));
  for (const id of [...selected]) if (!visible.has(String(id))) selected.delete(String(id));
  return selected;
}

export function bindBulkSelection(root, selected, { onChange } = {}) {
  if (!root) return;
  const boxes = [...root.querySelectorAll('[data-bulk-select]')];
  const all = root.querySelector('[data-bulk-select-all]');
  const emit = () => onChange?.(selected);
  boxes.forEach((box) => {
    box.checked = selected.has(String(box.dataset.bulkSelect));
    box.closest('.row')?.classList.toggle('bulk-selected', box.checked);
    box.addEventListener('change', () => {
      const id = String(box.dataset.bulkSelect);
      if (box.checked) selected.add(id);
      else selected.delete(id);
      box.closest('.row')?.classList.toggle('bulk-selected', box.checked);
      if (all) {
        const checked = boxes.filter((x) => x.checked).length;
        all.checked = !!boxes.length && checked === boxes.length;
        all.indeterminate = checked > 0 && checked < boxes.length;
      }
      emit();
    });
  });
  if (all) {
    const checked = boxes.filter((x) => x.checked).length;
    all.checked = !!boxes.length && checked === boxes.length;
    all.indeterminate = checked > 0 && checked < boxes.length;
    all.addEventListener('change', () => {
      boxes.forEach((box) => {
        box.checked = all.checked;
        box.closest('.row')?.classList.toggle('bulk-selected', all.checked);
        const id = String(box.dataset.bulkSelect);
        if (all.checked) selected.add(id);
        else selected.delete(id);
      });
      all.indeterminate = false;
      emit();
    });
  }
}
