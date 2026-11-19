const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
const norm = (s) => String(s ?? '');
const fairStart = (f) => f?.anticipationStart || f?.buildStart || f?.eventStart || '';

export function fairReviewModel(fairs = [], currentId = '') {
  const rows = (fairs || [])
    .filter((f) => !f?.archived && !f?.isClosed && f?.state !== 'Concluída')
    .slice()
    .sort(
      (a, b) =>
        norm(fairStart(a) || '9999-12-31').localeCompare(norm(fairStart(b) || '9999-12-31')) ||
        norm(a?.name).localeCompare(norm(b?.name), 'pt-PT'),
    );
  const idx = rows.findIndex((f) => norm(f?.id) === norm(currentId));
  if (idx < 0) return { position: 0, total: rows.length, prev: null, next: null };
  return { position: idx + 1, total: rows.length, prev: rows[idx - 1] || null, next: rows[idx + 1] || null };
}

export function fairReviewNavHtml(model, { esc = (s) => String(s ?? '') } = {}) {
  if (!model?.total || model.total < 2) return '';
  return `<div class="fair-review-nav"><button type="button" class="btn"
    data-fair-review="${esc(model.prev?.id || '')}" ${model.prev ? '' : 'disabled'}
    title="Feira anterior">←</button><span><b>${model.position}/${model.total}</b><small>Feiras ativas</small></span><button
    type="button" class="btn" data-fair-review="${esc(model.next?.id || '')}" ${model.next ? '' : 'disabled'}
    title="Feira seguinte">→</button></div>`;
}

export function financeVisibleSummary({ budgets = [], costs = [] } = {}) {
  const budget = budgets.reduce((n, x) => n + Number(x?.amount || 0), 0);
  const awarded = costs
    .filter((x) => String(x?.costStage || 'Gasto') === 'Adjudicado')
    .reduce((n, x) => n + Number(x?.amount || 0), 0);
  const spent = costs
    .filter((x) => String(x?.costStage || 'Gasto') !== 'Adjudicado')
    .reduce((n, x) => n + Number(x?.amount || 0), 0);
  return {
    budget,
    awarded,
    spent,
    committed: awarded + spent,
    budgetRows: budgets.length,
    costRows: costs.length,
  };
}

export function financeVisibleSummaryHtml(model, { euro = (n) => String(n ?? 0) } = {}) {
  return (
    `<div class="filtered-summary">
    <span><small>Vista atual</small><b>${__pl(model.budgetRows, 'orçamento', 'orçamentos')} ` +
    `· ${__pl(model.costRows, 'custo', 'custos')}</b></span><span><small>Orçamento visível</small><b>${euro(model.budget)}</b>` +
    `</span><span><small>Adjudicado</small><b>${euro(model.awarded)}</b></span><span><small>Gasto</small>` +
    `<b>${euro(model.spent)}</b></span><span><small>Comprometido</small><b>${euro(model.committed)}</b></span>
    </div>`
  );
}

const dueLabel = (v) =>
  ({ overdue: 'Em atraso', today: 'Hoje', 7: 'Próx. 7 dias', 30: 'Próx. 30 dias', none: 'Sem prazo' })[
    String(v || '')
  ] || '';
export function procurementFilterContext({
  kind = 'rfq',
  filters = {},
  visible = 0,
  total = 0,
  fairMap = new Map(),
  supplierMap = new Map(),
} = {}) {
  const chips = [];
  if (filters.q) chips.push({ key: 'q', label: `Pesquisa: ${filters.q}` });
  if (filters.status)
    chips.push({
      key: 'status',
      label: `Estado: ${filters.status === '__ready__' ? 'Recebida / Validada' : filters.status}`,
    });
  if (filters.fair)
    chips.push({ key: 'fair', label: `Feira: ${fairMap.get(String(filters.fair))?.name || filters.fair}` });
  if (filters.supplier)
    chips.push({
      key: 'supplier',
      label: `Fornecedor: ${filters.supplier === '__none__' ? 'Sem fornecedores' : supplierMap.get(String(filters.supplier))?.name || filters.supplier}`,
    });
  if (filters.due) chips.push({ key: 'due', label: `Prazo: ${dueLabel(filters.due)}` });
  return { kind, visible: Number(visible || 0), total: Number(total || 0), chips };
}

export function procurementFilterContextHtml(model, { esc = (s) => String(s ?? '') } = {}) {
  const noun = model.kind === 'invoice' ? 'faturas' : 'pedidos';
  return `<div class="filter-context ${model.chips.length ? 'active' : ''}">
    <span><b>${model.visible}</b> de ${model.total} ${noun}</span>${
      model.chips.length
        ? `<div>${model.chips
            .map(
              (x) => `<button
    type="button" data-clear-proc-filter="${esc(x.key)}"
    title="Remover filtro">${esc(x.label)} ×</button>`,
            )
            .join('')}</div>`
        : '<small>Sem filtros ativos</small>'
    }</div>`;
}
