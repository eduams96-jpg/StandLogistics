import { rubricStandLines } from '../money/direct-amount.js';
import { formatMoney } from '../money/currency.js';

export function openRubricStandBudgetModal({
  fairId,
  rubric,
  projects = [],
  budgets = [],
  ctx = {},
  onSaved,
} = {}) {
  const { $, $$, esc, euro, api, modal, closeModal, toast } = ctx;
  const saved = rubricStandLines(budgets, fairId, rubric);
  const direct = (budgets || []).find(
    (b) =>
      !b.archived &&
      String(b.fairId) === String(fairId) &&
      String(b.category || b.rubric || '').trim() === rubric &&
      b.isDirectRubricEntry,
  );
  const fmt = (n) => (euro ? euro(n) : formatMoney(n));
  const projName = (p) => (p ? p.projectName || p.name || 'Stand' : '');
  const labelOf = (b) =>
    String(b.description || '')
      .split(' · ')
      .slice(1)
      .join(' · ') ||
    (b.projectId ? projName(projects.find((p) => String(p.id) === String(b.projectId))) : 'Geral da feira');
  let lines = saved.map((b) => ({
    id: b.id,
    projectId: b.projectId || '',
    label: labelOf(b),
    amount: Number(b.amount || 0),
  }));
  if (!lines.length)
    lines =
      direct && Number(direct.amount) > 0
        ? [{ projectId: '', label: 'Geral da feira', amount: Number(direct.amount) }]
        : [
            {
              projectId: projects[0]?.id || '',
              label: projName(projects[0]) || 'Geral da feira',
              amount: '',
            },
          ];
  const lineHtml = (l, i) => `<div class="rsl-row" data-rsl="${i}">
      <select data-rsl-proj aria-label="Stand"><option value="">Geral da feira / outro</option>${projects
        .map(
          (p) =>
            `<option value="${esc(p.id)}" ${
              String(p.id) === String(l.projectId) ? 'selected' : ''
            }>${esc(projName(p))}${p.stand ? ` · ${esc(p.stand)}` : ''}</option>`,
        )
        .join('')}</select>
      <input data-rsl-label value="${esc(l.label)}" placeholder="Descrição (ex.: Geral da feira)" aria-label="Descrição">
      <input type="number" step="0.01" min="0" data-rsl-amount value="${l.amount === '' ? '' : esc(l.amount)}" placeholder="0.00" aria-label="Valor">
      <button type="button" class="icon-btn danger" data-rsl-del title="Remover linha">×</button>
    </div>`;
  const read = () => {
    lines = $$('[data-rsl]').map((row) => ({
      id: lines[Number(row.dataset.rsl)]?.id,
      projectId: row.querySelector('[data-rsl-proj]').value,
      label: row.querySelector('[data-rsl-label]').value.trim(),
      amount:
        row.querySelector('[data-rsl-amount]').value === ''
          ? ''
          : Math.max(0, Number(row.querySelector('[data-rsl-amount]').value)),
    }));
  };
  const total = () => lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const draw = () => {
    $('#rslRows').innerHTML = lines.map(lineHtml).join('');
    $('#rubricStandTotal').textContent = fmt(total());
    $$('[data-rsl-amount]').forEach((i) => {
      i.oninput = () => {
        read();
        $('#rubricStandTotal').textContent = fmt(total());
      };
    });
    $$('[data-rsl-proj]').forEach((sel) => {
      sel.onchange = () => {
        const row = sel.closest('[data-rsl]'),
          lab = row.querySelector('[data-rsl-label]');
        const p = projects.find((x) => String(x.id) === sel.value);
        lab.value = p ? projName(p) : 'Geral da feira';
        read();
      };
    });
    $$('[data-rsl-label]').forEach((i) => {
      i.oninput = read;
    });
    $$('[data-rsl-del]').forEach((b) => {
      b.onclick = () => {
        read();
        lines.splice(Number(b.closest('[data-rsl]').dataset.rsl), 1);
        draw();
      };
    });
  };
  modal(
    `<div class="modal-head"><div><h3>${esc(rubric)} · orçamento em linhas</h3>` +
      `<small>Uma linha por stand, um valor geral da feira, ou ambos. O Orçamentado da rubrica é a soma.</small></div><button class="btn" data-close>Fechar</button></div>
  <form id="rubricStandForm" class="rubric-stand-form">
    <div class="rsl-head"><span>Stand</span><span>Descrição</span><span>Valor (€)</span><span></span></div>
    <div id="rslRows"></div>
    <div class="rsl-add"><button type="button" class="btn compact" id="rslAddStand">+ Linha de stand</button>` +
      `<button type="button" class="btn compact" id="rslAddGeneral">+ Valor geral da feira</button></div>
    <div class="rubric-stand-total"><span>Total da rubrica</span><b id="rubricStandTotal"></b></div>
    ${
      direct && Number(direct.amount) > 0
        ? `<div class="muted rub-prior-note">O valor geral anterior (${fmt(direct.amount)}) passa a ser uma linha deste quadro.</div>`
        : ''
    }
    <div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div>
  </form>`,
  );
  draw();
  $('#rslAddStand').onclick = () => {
    read();
    const used = new Set(lines.map((l) => String(l.projectId)));
    const p = projects.find((x) => !used.has(String(x.id)));
    lines.push({ projectId: p?.id || '', label: p ? projName(p) : '', amount: '' });
    draw();
    $$('[data-rsl-amount]').at(-1)?.focus();
  };
  $('#rslAddGeneral').onclick = () => {
    read();
    lines.push({ projectId: '', label: 'Geral da feira', amount: '' });
    draw();
    $$('[data-rsl-amount]').at(-1)?.focus();
  };
  $('#rubricStandForm').onsubmit = async (e) => {
    e.preventDefault();
    read();
    const keep = lines.filter((l) => Number(l.amount) > 0);
    const ops = [];
    const keptIds = new Set(keep.map((l) => l.id).filter(Boolean));
    for (const old of saved)
      if (!keptIds.has(old.id))
        ops.push(api('/records/budget/' + encodeURIComponent(old.id), { method: 'DELETE' }));
    for (const l of keep) {
      const amount = Math.round(Number(l.amount) * 100) / 100;
      const json = {
        fairId,
        projectId: l.projectId || '',
        category: rubric,
        description: `${rubric} · ${l.label || (l.projectId ? 'Stand' : 'Geral da feira')}`,
        amount,
        isStandBudget: true,
      };
      const old = saved.find((b) => b.id === l.id);
      ops.push(
        old
          ? api('/records/budget/' + encodeURIComponent(old.id), {
              method: 'PATCH',
              json: { ...old, ...json },
            })
          : api('/records/budget', { method: 'POST', json }),
      );
    }
    if (keep.length && direct)
      ops.push(api('/records/budget/' + encodeURIComponent(direct.id), { method: 'DELETE' }));
    await Promise.all(ops);
    closeModal();
    toast(
      keep.length
        ? `Orçamento de ${rubric}: ${keep.length} ${keep.length === 1 ? 'linha' : 'linhas'} · ${fmt(total())}`
        : `Orçamento de ${rubric} limpo`,
    );
    onSaved?.();
  };
}
