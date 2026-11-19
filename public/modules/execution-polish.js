const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
const isoToday = (now = new Date()) => {
  const d = new Date(now);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};
const openRfq = (r) => !['Adjudicado', 'Fechado'].includes(String(r?.status || ''));
const unpaid = (i) => String(i?.status || 'Aguardando') !== 'Paga';

export function procurementFocusModel({ rfqs = [], invoices = [], now = new Date() } = {}) {
  const today = isoToday(now);
  const rfqOverdue = rfqs.filter((r) => openRfq(r) && r.dueDate && String(r.dueDate) < today).length;
  const rfqToday = rfqs.filter((r) => openRfq(r) && String(r.dueDate || '') === today).length;
  const rfqNoSuppliers = rfqs.filter(
    (r) => openRfq(r) && !(r.supplierIds || []).filter(Boolean).length && !r.awardedSupplierId,
  ).length;
  const invoiceOverdue = invoices.filter((i) => unpaid(i) && i.dueDate && String(i.dueDate) < today).length;
  const invoiceReady = invoices.filter((i) =>
    ['Recebida', 'Validada'].includes(String(i.status || '')),
  ).length;
  const invoiceNoDue = invoices.filter((i) => unpaid(i) && !i.dueDate).length;
  const items = [
    {
      key: 'rfq-overdue',
      label: 'Pedidos em atraso',
      count: rfqOverdue,
      tone: rfqOverdue ? 'bad' : 'good',
      tab: 'rfq',
      filters: { rfqDue: 'overdue' },
    },
    {
      key: 'rfq-today',
      label: 'Pedidos a vencer hoje',
      count: rfqToday,
      tone: rfqToday ? 'warn' : 'good',
      tab: 'rfq',
      filters: { rfqDue: 'today' },
    },
    {
      key: 'rfq-no-suppliers',
      label: 'Pedidos sem fornecedores',
      count: rfqNoSuppliers,
      tone: rfqNoSuppliers ? 'warn' : 'good',
      tab: 'rfq',
      filters: { rfqSupplier: '__none__' },
    },
    {
      key: 'invoice-overdue',
      label: 'Faturas vencidas',
      count: invoiceOverdue,
      tone: invoiceOverdue ? 'bad' : 'good',
      tab: 'inv',
      filters: { invoiceDue: 'overdue' },
    },
    {
      key: 'invoice-ready',
      label: 'Faturas por fechar/pagar',
      count: invoiceReady,
      tone: invoiceReady ? 'warn' : 'good',
      tab: 'inv',
      filters: { invoiceStatus: '__ready__' },
    },
    {
      key: 'invoice-no-due',
      label: 'Faturas sem vencimento',
      count: invoiceNoDue,
      tone: invoiceNoDue ? 'warn' : 'good',
      tab: 'inv',
      filters: { invoiceDue: 'none' },
    },
  ];
  return {
    today,
    items,
    openCount: items.reduce((n, x) => n + x.count, 0),
    attentionCount: items.filter((x) => x.count > 0).length,
  };
}

export function procurementFocusHtml(model, { esc = (s) => String(s ?? '') } = {}) {
  const active = model.items.filter((x) => x.count > 0);
  return (
    `<section class="execution-focus ${active.length ? 'has-attention' : 'is-clear'}"><div
    class="execution-focus-head"><div>
    <b>${active.length ? 'Tratar agora' : 'Compras em ordem'}</b>` +
    `<small>${
      active.length
        ? `${__pl(model.openCount, 'ocorrência', 'ocorrências')} ` +
          `em ${__pl(model.attentionCount, 'grupo', 'grupos')}`
        : 'Sem atrasos ou pendências críticas detetadas'
    }</small>
    </div>${active.length ? '<span class="tag">prioridades</span>' : '<span class="tag good">sem bloqueios</span>'}</div>
    <div class="execution-focus-grid">${(active.length ? active : model.items.slice(0, 3))
      .map(
        (x) => `<button
    type="button" class="execution-focus-item ${x.tone}"
    data-proc-focus="${esc(x.key)}"><span>${esc(x.label)}</span><b>${x.count}</b></button>`,
      )
      .join('')}</div>
    </section>`
  );
}

export function financeAttentionModel({ budgets = [], costs = [], fairs = [] } = {}) {
  const fairMap = new Map(fairs.map((f) => [String(f.id), f]));
  const rows = new Map();
  const ensure = (id) => {
    const key = String(id || '');
    if (!rows.has(key))
      rows.set(key, { fairId: key, name: fairMap.get(key)?.name || 'Sem Feira', budget: 0, committed: 0 });
    return rows.get(key);
  };
  for (const b of budgets) ensure(b.fairId).budget += Number(b.amount || 0);
  for (const c of costs) ensure(c.fairId).committed += Number(c.amount || 0);
  const all = [...rows.values()].map((x) => ({ ...x, remaining: x.budget - x.committed }));
  const over = all
    .filter((x) => x.fairId && x.budget > 0 && x.remaining < 0)
    .sort((a, b) => a.remaining - b.remaining);
  const unbudgeted = all
    .filter((x) => x.fairId && x.committed > 0 && !x.budget)
    .sort((a, b) => b.committed - a.committed);
  return { over, unbudgeted, riskCount: over.length + unbudgeted.length };
}

export function financeAttentionHtml(
  model,
  { esc = (s) => String(s ?? ''), euro = (n) => String(n ?? 0) } = {},
) {
  if (!model.riskCount)
    return `<div class="finance-attention-clear"><span>✓</span><div>
      <b>Sem desvios estruturais detetados</b><small>Nenhuma Feira está acima do orçamento e não existem custos sem orçamento.</small>
      </div></div>`;
  const cards = [
    ...model.over.slice(0, 3).map((x) => ({ ...x, kind: 'over' })),
    ...model.unbudgeted.slice(0, 2).map((x) => ({ ...x, kind: 'unbudgeted' })),
  ];
  return `<section class="finance-attention"><div class="execution-focus-head"><div>
    <b>Financeiro · atenção</b><small>${__pl(model.over.length, 'Feira', 'Feiras')} acima do orçamento · ${model.unbudgeted.length} com custos sem orçamento</small>
    </div><span class="tag">${model.riskCount}</span></div><div
    class="finance-attention-list">${cards
      .map(
        (x) =>
          `<button type="button"
    data-fin-risk-fair="${esc(x.fairId)}"><span><b>${esc(x.name)}</b>` +
          `<small>${
            x.kind === 'over'
              ? `Excesso ${euro(Math.abs(x.remaining))}`
              : `Sem orçamento · ${euro(x.committed)} ` + `comprometido`
          }</small></span><strong
    class="${x.kind === 'over' ? 'bad' : 'warn'}">${x.kind === 'over' ? 'Acima' : 'Sem orçamento'}</strong></button>`,
      )
      .join('')}</div>
    </section>`;
}

export function scopedFiltersForFair(page, fairId) {
  const id = String(fairId || '');
  if (page === 'finance') return { finFair: id };
  if (page === 'planning') return { planFair: id };
  if (page === 'procurement') return { procTab: 'rfq', rfqFair: id, invoiceFair: id };
  return {};
}

export function todayInsightsHtml(insights = [], { esc = (s) => String(s ?? '') } = {}) {
  if (!insights.length) return '<div class="secondary-empty">Sem novos insights operacionais.</div>';
  return `<div class="today-intelligence"><div class="today-intelligence-head"><b>✦ Inteligência operacional</b><button class="btn" id="todayIntelligenceAll">Ver análises</button></div><div>${insights
    .slice(0, 3)
    .map(
      (x) =>
        `<button data-smart-fair="${esc(x.fairId || '')}"><span
          class="${esc(x.severity || 'low')}">${x.severity === 'high' ? '!' : x.severity === 'medium' ? '•' : 'i'}</span><b>${esc(x.title)}</b><small>${esc(x.detail)}</small></button>`,
    )
    .join('')}</div></div>`;
}

export function todayActivityHtml(items = [], { esc = (s) => String(s ?? '') } = {}) {
  return `<section class="card today-secondary-card"><div class="card-head"><div><h4>Atividade recente</h4>
    <small>Alterações recentes, sem competir com as prioridades operacionais.</small></div><button class="btn"
    id="todayActivity">Ver atividade</button></div><div class="activity-list">${
      items
        .slice(0, 6)
        .map(
          (a) =>
            `<div><span>${esc(a.action || 'alteração')}</span><b>${esc(a.user_name || a.user_email || 'Sistema')} · ${esc(a.entity_type || 'registo')} · ${esc(a.entity_id || '')}</b><small>${esc(
              String(a.created_at || '')
                .replace('T', ' ')
                .slice(0, 19),
            )}</small></div>`,
        )
        .join('') || '<div class="empty">Ainda sem atividade.</div>'
    }</div></section>`;
}
