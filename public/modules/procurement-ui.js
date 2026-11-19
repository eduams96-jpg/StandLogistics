import { normalizeSearch, withSearch } from './search-index.js';
import { procurementFocusModel, procurementFocusHtml } from './execution-polish.js';
import { openInvoiceForm } from './money/invoice-form.js';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
export function createProcurementPage(ctx) {
  const {
    $,
    $$,
    loadUiModule,
    records,
    api,
    euro,
    esc,
    fmtDate,
    uiFilter,
    setUiFilter,
    toast,
    uploadEntityFile,
    paintOnInput,
    selectOptions,
    modal,
    closeModal,
    getUser,
    rerender,
  } = ctx;
  let activeScope = null;
  const pageActive = () => !activeScope || activeScope.active(),
    pageApi = (path, opt = {}) => {
      const method = String(opt.method || 'GET').toUpperCase();
      return api(
        path,
        method === 'GET' && activeScope?.signal ? { ...opt, signal: activeScope.signal } : opt,
      );
    };
  async function renderProcurement(scope = null, { host, tab = 'rfq', onTab } = {}) {
    if (scope) {
      activeScope = scope;
      scope.onCleanup?.(() => {
        if (activeScope === scope) activeScope = null;
      });
    }
    const [
      { bulkActionBar, syncVisibleSelection, bindBulkSelection },
      { loadTableState, tableToolsHtml, bindTableTools, sortRows },
      { RFQ_COLUMNS, INVOICE_COLUMNS, rfqTable, invoiceTable },
      { dueMatches, rfqBulkPlan, invoiceStatusPlan },
      { filterCountText },
      { procurementFilterContext, procurementFilterContextHtml },
    ] = await Promise.all([
      loadUiModule('bulkTable'),
      loadUiModule('tableTools'),
      loadUiModule('procurementTables'),
      loadUiModule('procurementOps'),
      loadUiModule('workflowPolish'),
      loadUiModule('flowPolish'),
    ]);
    const workspace = await pageApi('/procurement/workspace');
    if (!pageActive()) return;
    const rfqs = workspace.rfqs || [],
      invoices = workspace.invoices || [],
      fs = workspace.fairs || [],
      ps = workspace.projects || [],
      ss = workspace.suppliers || [],
      costs = workspace.costs || [],
      overview = workspace.overview || {};
    const fm = new Map(fs.map((x) => [String(x.id), x])),
      sm = new Map(ss.map((x) => [String(x.id), x])),
      cm = new Map(costs.map((x) => [String(x.id), x]));
    for (const r of rfqs)
      withSearch(
        r,
        r.service,
        r.description,
        fm.get(String(r.fairId))?.name,
        (r.supplierIds || []).map((id) => sm.get(String(id))?.name || ''),
      );
    for (const i of invoices) {
      const c = cm.get(String(i.costId)),
        supplierId = String(i.supplierId || c?.supplierId || '');
      withSearch(i, i.number, sm.get(supplierId)?.name || c?.vendor, fm.get(String(i.fairId))?.name);
    }
    for (const q of overview.quoteHistory || []) withSearch(q, q.supplierName, q.service, q.fairName);
    const canEdit = getUser()?.role !== 'viewer',
      rfqSelected = new Set(),
      invoiceSelected = new Set(),
      procFocus = procurementFocusModel({ rfqs, invoices });
    const rfqState = loadTableState('procurement-rfq', RFQ_COLUMNS, { sortKey: 'due', sortDir: 'asc' }),
      invoiceState = loadTableState('procurement-invoices', INVOICE_COLUMNS, {
        sortKey: 'due',
        sortDir: 'asc',
      });
    const fairFilterOptions = fs
        .slice()
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-PT'))
        .map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`)
        .join(''),
      supplierFilterOptions = ss
        .slice()
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-PT'))
        .map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`)
        .join('');
    host.innerHTML = `${procurementFocusHtml(procFocus, { esc })}<div id="procHost"></div>`;
    const bindCommon = () => {
      const root = $('#procHost');
      if (!root) return;
      root.onclick = (e) => {
        const editRfqBtn = e.target.closest('[data-rfq-edit]'),
          compare = e.target.closest('[data-rfq-compare]'),
          files = e.target.closest('[data-rfq-files]'),
          editInv = e.target.closest('[data-inv-edit]');
        if (editRfqBtn) return editRfq(editRfqBtn.dataset.rfqEdit, fs, ps, ss);
        if (compare) return openRfqComparison(compare.dataset.rfqCompare, ss);
        if (files) {
          const r = rfqs.find((x) => String(x.id) === String(files.dataset.rfqFiles));
          return uploadEntityFile('rfq', files.dataset.rfqFiles, {
            fairId: r?.fairId || '',
            supplierId: r?.awardedSupplierId || '',
          });
        }
        if (editInv) return editInvoice(editInv.dataset.invEdit, costs, fs, ss);
      };
    };
    const show = (tab) => {
      setUiFilter('procTab', tab);
      if (tab === 'rfq') {
        $('#procHost').innerHTML =
          `<div class="toolbar procurement-filters"><input id="rfqQ" placeholder="Pesquisar serviço, Feira ou fornecedor..."><select id="rfqStatus"><option value="">Todos os estados</option>${['Aberto', 'Propostas recebidas', 'Adjudicado', 'Fechado'].map((x) => `<option>${x}</option>`).join('')}</select><select id="rfqFair"><option value="">Todas as Feiras</option>${fairFilterOptions}</select><select id="rfqSupplier"><option value="">Todos os fornecedores</option><option value="__none__">Sem fornecedores</option>${supplierFilterOptions}</select><select id="rfqDue"><option value="">Todos os prazos</option><option value="overdue">Em atraso</option><option value="today">Vence hoje</option><option value="7">Próximos 7 dias</option><option value="30">Próximos 30 dias</option><option value="none">Sem prazo</option></select><button class="btn" id="rfqResetFilters">Limpar</button><span class="filter-count" id="rfqFilterCount"></span></div><div id="rfqFilterContext"></div><div id="rfqTableTools"></div>${canEdit ? '<div id="rfqBulkHost"></div>' : ''}<div class="table" id="rfqTable"></div>`;
        const ids = ['rfqQ', 'rfqStatus', 'rfqFair', 'rfqSupplier', 'rfqDue'];
        for (const id of ids) $('#' + id).value = uiFilter(id, '');
        const filters = () => ({
            q: $('#rfqQ').value,
            status: $('#rfqStatus').value,
            fair: $('#rfqFair').value,
            supplier: $('#rfqSupplier').value,
            due: $('#rfqDue').value,
          }),
          setFilters = (v) => {
            const map = {
              rfqQ: v.q || '',
              rfqStatus: v.status || '',
              rfqFair: v.fair || '',
              rfqSupplier: v.supplier || '',
              rfqDue: v.due || '',
            };
            for (const [id, value] of Object.entries(map)) {
              setUiFilter(id, value);
              if ($('#' + id)) $('#' + id).value = value;
            }
          };
        const refreshBulk = () => {
          if (!canEdit) return;
          const host = $('#rfqBulkHost');
          if (!host) return;
          host.innerHTML = bulkActionBar({
            count: rfqSelected.size,
            noun: 'Pedido',
            pluralNoun: 'Pedidos',
            actions: [
              { id: 'open', label: 'Reabrir' },
              { id: 'quotes', label: 'Propostas recebidas' },
              { id: 'close', label: 'Fechar', tone: 'primary' },
              { id: 'delete', label: 'Eliminar seguros', tone: 'danger' },
            ],
          });
          host.querySelectorAll('[data-bulk-action]').forEach(
            (b) =>
              (b.onclick = async () => {
                if (!rfqSelected.size) return;
                const action = b.dataset.bulkAction,
                  label =
                    action === 'delete'
                      ? 'eliminar os pedidos selecionados sem adjudicação'
                      : action === 'open'
                        ? 'reabrir os pedidos selecionados'
                        : action === 'quotes'
                          ? 'marcar os pedidos como propostas recebidas'
                          : 'fechar os pedidos selecionados';
                if (!confirm(`Confirmas ${label}?`)) return;
                let changed = 0,
                  protectedCount = 0;
                for (const id of rfqSelected) {
                  const old = rfqs.find((x) => String(x.id) === String(id));
                  if (!old) continue;
                  const plan = rfqBulkPlan(old, action);
                  if (!plan.allowed) {
                    protectedCount++;
                    continue;
                  }
                  if (plan.delete) await api('/records/rfq/' + encodeURIComponent(id), { method: 'DELETE' });
                  else
                    await api('/records/rfq/' + encodeURIComponent(id), {
                      method: 'PATCH',
                      json: plan.patch,
                    });
                  changed++;
                }
                toast(
                  `${__pl(changed, 'pedido atualizado', 'pedidos atualizados')}${protectedCount ? ` · ${__pl(protectedCount, 'protegido', 'protegidos')} por adjudicação/custo` : ''}`,
                );
                rerender();
              }),
          );
        };
        const paint = () => {
          const f = filters();
          for (const [id, value] of Object.entries({
            rfqQ: f.q,
            rfqStatus: f.status,
            rfqFair: f.fair,
            rfqSupplier: f.supplier,
            rfqDue: f.due,
          }))
            setUiFilter(id, value);
          const q = normalizeSearch(f.q);
          let xs = rfqs.filter(
            (r) =>
              (!f.status || r.status === f.status) &&
              (!f.fair || String(r.fairId) === f.fair) &&
              (!f.supplier ||
                (f.supplier === '__none__'
                  ? !(r.supplierIds || []).filter(Boolean).length && !r.awardedSupplierId
                  : (r.supplierIds || []).map(String).includes(f.supplier) ||
                    String(r.awardedSupplierId || '') === f.supplier)) &&
              dueMatches(r.dueDate, f.due) &&
              (!q || r._search.includes(q)),
          );
          syncVisibleSelection(
            rfqSelected,
            xs.map((x) => x.id),
          );
          xs = sortRows(xs, rfqState, {
            service: (x) => x.service || '',
            fair: (x) => fm.get(String(x.fairId))?.name || '',
            suppliers: (x) => (x.supplierIds || []).length,
            due: (x) => x.dueDate || '9999-12-31',
            status: (x) => x.status || '',
            award: (x) => Number(x.awardedAmount || 0),
          });
          $('#rfqFilterCount').textContent = filterCountText(xs.length, rfqs.length, 'pedidos');
          $('#rfqFilterContext').innerHTML = procurementFilterContextHtml(
            procurementFilterContext({
              kind: 'rfq',
              filters: f,
              visible: xs.length,
              total: rfqs.length,
              fairMap: fm,
              supplierMap: sm,
            }),
            { esc },
          );
          $$('#rfqFilterContext [data-clear-proc-filter]').forEach(
            (b) =>
              (b.onclick = () => {
                const key = b.dataset.clearProcFilter;
                const id = {
                  q: 'rfqQ',
                  status: 'rfqStatus',
                  fair: 'rfqFair',
                  supplier: 'rfqSupplier',
                  due: 'rfqDue',
                }[key];
                if (id && $('#' + id)) {
                  $('#' + id).value = '';
                  paint();
                }
              }),
          );
          $('#rfqTable').innerHTML = rfqTable(xs, {
            esc,
            euro,
            fmtDate,
            fairMap: fm,
            supplierMap: sm,
            state: rfqState,
            canEdit,
            selected: rfqSelected,
          });
          if (canEdit) {
            const table = $('#rfqTable');
            bindBulkSelection(table, rfqSelected, { onChange: refreshBulk });
            table.onchange = async (e) => {
              const sel = e.target.closest('[data-quick-rfq-status]');
              if (!sel) return;
              const r = rfqs.find((x) => String(x.id) === String(sel.dataset.quickRfqStatus));
              if (!r) return;
              const prev = r.status || 'Aberto',
                action = { Aberto: 'open', 'Propostas recebidas': 'quotes', Fechado: 'close' }[sel.value],
                plan = rfqBulkPlan(r, action);
              if (!plan.allowed) {
                sel.value = prev;
                toast('Este pedido está protegido por uma adjudicação.');
                return;
              }
              sel.disabled = true;
              try {
                const res = await api('/records/rfq/' + encodeURIComponent(r.id), {
                  method: 'PATCH',
                  json: plan.patch,
                });
                Object.assign(r, res.item || plan.patch);
                toast(`Pedido atualizado para ${r.status}`);
                paint();
              } catch (error) {
                sel.value = prev;
                sel.disabled = false;
                toast('Não foi possível atualizar o pedido');
              }
            };
          }
          refreshBulk();
          bindCommon();
        };
        const tools = $('#rfqTableTools');
        tools.innerHTML = tableToolsHtml({
          tableKey: 'procurement-rfq',
          columns: RFQ_COLUMNS,
          state: rfqState,
        });
        bindTableTools(tools, {
          tableKey: 'procurement-rfq',
          columns: RFQ_COLUMNS,
          state: rfqState,
          getFilters: filters,
          setFilters,
          exportRoot: '#rfqTable',
          exportName: 'stand-logistics-pedidos-propostas',
          onExport: (r) => toast(`${__pl(r.count, 'pedido exportado', 'pedidos exportados')}`),
          onChange: () => show('rfq'),
        });
        ids.forEach((id) => {
          $('#' + id)[id === 'rfqQ' ? 'oninput' : 'onchange'] = paint;
        });
        $('#rfqResetFilters').onclick = () => {
          setFilters({});
          paint();
        };
        paint();
        return;
      }
      if (tab === 'inv') {
        $('#procHost').innerHTML =
          `<div class="toolbar procurement-filters"><input id="invoiceQ" placeholder="Pesquisar fatura, fornecedor ou Feira..."><select id="invoiceStatus"><option value="">Todos os estados</option><option value="__ready__">Recebida / Validada</option>${['Aguardando', 'Recebida', 'Validada', 'Paga'].map((x) => `<option>${x}</option>`).join('')}</select><select id="invoiceFair"><option value="">Todas as Feiras</option>${fairFilterOptions}</select><select id="invoiceSupplier"><option value="">Todos os fornecedores</option>${supplierFilterOptions}</select><select id="invoiceDue"><option value="">Todos os vencimentos</option><option value="overdue">Em atraso</option><option value="today">Vence hoje</option><option value="7">Próximos 7 dias</option><option value="30">Próximos 30 dias</option><option value="none">Sem vencimento</option></select><button class="btn" id="invoiceResetFilters">Limpar</button><span class="filter-count" id="invoiceFilterCount"></span></div><div id="invoiceFilterContext"></div><div id="invoiceTableTools"></div>${canEdit ? '<div id="invoiceBulkHost"></div>' : ''}<div class="table" id="invoiceTable"></div>`;
        const ids = ['invoiceQ', 'invoiceStatus', 'invoiceFair', 'invoiceSupplier', 'invoiceDue'];
        for (const id of ids) $('#' + id).value = uiFilter(id, '');
        const filters = () => ({
            q: $('#invoiceQ').value,
            status: $('#invoiceStatus').value,
            fair: $('#invoiceFair').value,
            supplier: $('#invoiceSupplier').value,
            due: $('#invoiceDue').value,
          }),
          setFilters = (v) => {
            const map = {
              invoiceQ: v.q || '',
              invoiceStatus: v.status || '',
              invoiceFair: v.fair || '',
              invoiceSupplier: v.supplier || '',
              invoiceDue: v.due || '',
            };
            for (const [id, value] of Object.entries(map)) {
              setUiFilter(id, value);
              if ($('#' + id)) $('#' + id).value = value;
            }
          };
        const refreshBulk = () => {
          if (!canEdit) return;
          const host = $('#invoiceBulkHost');
          if (!host) return;
          host.innerHTML = bulkActionBar({
            count: invoiceSelected.size,
            noun: 'Fatura',
            pluralNoun: 'Faturas',
            actions: [
              { id: 'waiting', label: 'Aguardando' },
              { id: 'received', label: 'Recebida' },
              { id: 'validated', label: 'Validada' },
              { id: 'paid', label: 'Paga', tone: 'primary' },
            ],
          });
          host.querySelectorAll('[data-bulk-action]').forEach(
            (b) =>
              (b.onclick = async () => {
                if (!invoiceSelected.size) return;
                const action = b.dataset.bulkAction,
                  target = {
                    waiting: 'Aguardando',
                    received: 'Recebida',
                    validated: 'Validada',
                    paid: 'Paga',
                  }[action];
                if (!target) return;
                const impact = ['Validada', 'Paga'].includes(target)
                  ? ' Os custos associados passam para Gasto.'
                  : ' Os custos associados serão sincronizados com este estado.';
                if (
                  !confirm(
                    `Alterar ${__pl(invoiceSelected.size, 'fatura', 'faturas')} para “${target}”?${impact}`,
                  )
                )
                  return;
                let changed = 0;
                for (const id of invoiceSelected) {
                  const inv = invoices.find((x) => String(x.id) === String(id));
                  if (!inv) continue;
                  const cost = cm.get(String(inv.costId)),
                    plan = invoiceStatusPlan(inv, cost, action);
                  if (!plan.allowed) continue;
                  await api('/records/invoice/' + encodeURIComponent(id), {
                    method: 'PATCH',
                    json: plan.invoice,
                  });
                  if (cost && plan.cost)
                    await api('/records/cost/' + encodeURIComponent(cost.id), {
                      method: 'PATCH',
                      json: plan.cost,
                    });
                  changed++;
                }
                toast(`${__pl(changed, 'fatura atualizada', 'faturas atualizadas')} para ${target}`);
                rerender();
              }),
          );
        };
        const paint = () => {
          const f = filters();
          for (const [id, value] of Object.entries({
            invoiceQ: f.q,
            invoiceStatus: f.status,
            invoiceFair: f.fair,
            invoiceSupplier: f.supplier,
            invoiceDue: f.due,
          }))
            setUiFilter(id, value);
          const q = normalizeSearch(f.q);
          let xs = invoices.filter((i) => {
            const c = cm.get(String(i.costId)),
              supplierId = String(i.supplierId || c?.supplierId || '');
            return (
              (!f.status ||
                (f.status === '__ready__'
                  ? ['Recebida', 'Validada'].includes(i.status)
                  : i.status === f.status)) &&
              (!f.fair || String(i.fairId) === f.fair) &&
              (!f.supplier || supplierId === f.supplier) &&
              dueMatches(i.dueDate, f.due) &&
              (!q || i._search.includes(q))
            );
          });
          syncVisibleSelection(
            invoiceSelected,
            xs.map((x) => x.id),
          );
          xs = sortRows(xs, invoiceState, {
            invoice: (x) => x.number || '',
            supplier: (x) => sm.get(String(x.supplierId))?.name || cm.get(String(x.costId))?.vendor || '',
            fair: (x) => fm.get(String(x.fairId))?.name || '',
            adjudicated: (x) => Number(x.adjudicatedAmount ?? cm.get(String(x.costId))?.amount ?? 0),
            amount: (x) => Number(x.amount || 0),
            variance: (x) =>
              Number(x.amount || 0) - Number(x.adjudicatedAmount ?? cm.get(String(x.costId))?.amount ?? 0),
            due: (x) => x.dueDate || '9999-12-31',
            status: (x) => x.status || '',
          });
          $('#invoiceFilterCount').textContent = filterCountText(xs.length, invoices.length, 'faturas');
          $('#invoiceFilterContext').innerHTML = procurementFilterContextHtml(
            procurementFilterContext({
              kind: 'invoice',
              filters: f,
              visible: xs.length,
              total: invoices.length,
              fairMap: fm,
              supplierMap: sm,
            }),
            { esc },
          );
          $$('#invoiceFilterContext [data-clear-proc-filter]').forEach(
            (b) =>
              (b.onclick = () => {
                const key = b.dataset.clearProcFilter;
                const id = {
                  q: 'invoiceQ',
                  status: 'invoiceStatus',
                  fair: 'invoiceFair',
                  supplier: 'invoiceSupplier',
                  due: 'invoiceDue',
                }[key];
                if (id && $('#' + id)) {
                  $('#' + id).value = '';
                  paint();
                }
              }),
          );
          $('#invoiceTable').innerHTML = invoiceTable(xs, {
            esc,
            euro,
            fmtDate,
            fairMap: fm,
            supplierMap: sm,
            costMap: cm,
            state: invoiceState,
            canEdit,
            selected: invoiceSelected,
          });
          if (canEdit) {
            const table = $('#invoiceTable');
            bindBulkSelection(table, invoiceSelected, { onChange: refreshBulk });
            table.onchange = async (e) => {
              const sel = e.target.closest('[data-quick-invoice-status]');
              if (!sel) return;
              const inv = invoices.find((x) => String(x.id) === String(sel.dataset.quickInvoiceStatus));
              if (!inv) return;
              const prev = inv.status || 'Aguardando',
                cost = cm.get(String(inv.costId)),
                plan = invoiceStatusPlan(inv, cost, sel.value);
              if (!plan.allowed) {
                sel.value = prev;
                return;
              }
              sel.disabled = true;
              try {
                const res = await api('/records/invoice/' + encodeURIComponent(inv.id), {
                  method: 'PATCH',
                  json: plan.invoice,
                });
                Object.assign(inv, res.item || plan.invoice);
                if (cost && plan.cost) {
                  const cRes = await api('/records/cost/' + encodeURIComponent(cost.id), {
                    method: 'PATCH',
                    json: plan.cost,
                  });
                  Object.assign(cost, cRes.item || plan.cost);
                }
                toast(`Fatura atualizada para ${inv.status}`);
                paint();
              } catch (error) {
                sel.value = prev;
                sel.disabled = false;
                toast('Não foi possível atualizar a fatura');
              }
            };
          }
          refreshBulk();
          bindCommon();
        };
        const tools = $('#invoiceTableTools');
        tools.innerHTML = tableToolsHtml({
          tableKey: 'procurement-invoices',
          columns: INVOICE_COLUMNS,
          state: invoiceState,
        });
        bindTableTools(tools, {
          tableKey: 'procurement-invoices',
          columns: INVOICE_COLUMNS,
          state: invoiceState,
          getFilters: filters,
          setFilters,
          exportRoot: '#invoiceTable',
          exportName: 'stand-logistics-faturas',
          onExport: (r) => toast(`${__pl(r.count, 'fatura exportada', 'faturas exportadas')}`),
          onChange: () => show('inv'),
        });
        ids.forEach((id) => {
          $('#' + id)[id === 'invoiceQ' ? 'oninput' : 'onchange'] = paint;
        });
        $('#invoiceResetFilters').onclick = () => {
          setFilters({});
          paint();
        };
        paint();
        return;
      }
      $('#procHost').innerHTML =
        `<div class="toolbar"><input id="quoteHistoryQ" placeholder="Pesquisar fornecedor, serviço ou Feira..."></div><div id="quoteHistoryHost"></div>`;
      const paint = () => {
        const q = normalizeSearch($('#quoteHistoryQ')?.value || ''),
          xs = (overview.quoteHistory || []).filter((x) => !q || x._search.includes(q));
        $('#quoteHistoryHost').innerHTML =
          `<div class="table"><div class="row head quote-history-row"><span>Fornecedor</span><span>Serviço / Feira</span><span>Preço</span><span>Prazo</span><span>Resultado</span></div>${xs.map((x) => `<div class="row quote-history-row"><span><b>${esc(x.supplierName)}</b><small>${fmtDate(x.date)}</small></span><span><b>${esc(x.service || '—')}</b><small>${esc(x.fairName || '')}</small></span><span>${euro(x.amount)}</span><span>${x.leadDays ? x.leadDays + ' dias' : '—'}</span><span><span class="tag ${x.awarded ? 'good' : ''}">${x.awarded ? 'Adjudicada' : esc(x.status || 'Recebida')}</span></span></div>`).join('') || '<div class="empty">Sem propostas históricas.</div>'}</div>`;
      };
      paintOnInput($('#quoteHistoryQ'), paint);
      paint();
    };
    const activateProcFocus = (key) => {
      const item = procFocus.items.find((x) => x.key === key);
      if (!item) return;
      const ids =
        item.tab === 'rfq'
          ? ['rfqQ', 'rfqStatus', 'rfqFair', 'rfqSupplier', 'rfqDue']
          : ['invoiceQ', 'invoiceStatus', 'invoiceFair', 'invoiceSupplier', 'invoiceDue'];
      for (const id of ids) setUiFilter(id, '');
      for (const [id, value] of Object.entries(item.filters || {})) setUiFilter(id, value);
      onTab(item.tab);
    };
    $$('[data-proc-focus]').forEach((b) => (b.onclick = () => activateProcFocus(b.dataset.procFocus)));
    show(tab);
  }
  async function editRfq(id = '', fairs = [], projects = [], suppliers = []) {
    const old = id
      ? (await api('/records/rfq/' + encodeURIComponent(id))).item
      : { status: 'Aberto', supplierIds: [], quotes: {} };
    const selected = new Set((old.supplierIds || []).map(String));
    modal(
      `<div class="modal-head"><h3>${id ? 'Editar pedido' : 'Novo pedido'}</h3><button class="btn" data-close>Fechar</button></div><form id="rfqForm" class="form"><label>Feira<select id="rFair" required>${selectOptions(fairs, old.fairId, (x) => x.name)}</select></label><label>Projeto<select id="rProject">${selectOptions(
        projects.filter((p) => !old.fairId || String(p.fairId) === String(old.fairId)),
        old.projectId,
        (x) => x.projectName || x.name,
        'Geral da Feira',
      )}</select></label><label>Serviço<input id="rService" value="${esc(old.service || '')}" required></label><label>Prazo<input id="rDue" type="date" value="${esc(old.dueDate || '')}"></label><label>Estado<select id="rStatus">${['Aberto', 'Propostas recebidas', 'Adjudicado', 'Fechado'].map((x) => `<option ${x === old.status ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>Valor adjudicado<input id="rAwardAmount" type="number" step="0.01" value="${esc(old.awardedAmount || '')}"></label><label class="full">Descrição<textarea id="rDesc" rows="2">${esc(old.description || '')}</textarea></label><label class="full">Fornecedores<div class="person-grid" id="rfqSuppliers">${suppliers
        .filter((s) => !s.archived)
        .map(
          (s) =>
            `<div class="person-pick"><label><input type="checkbox" value="${esc(s.id)}" ${selected.has(String(s.id)) ? 'checked' : ''}> ${esc(s.name)}</label><input type="number" step="0.01" min="0" placeholder="Proposta €" data-quote-for="${esc(s.id)}" value="${esc(old.quotes?.[s.id]?.amount || '')}"></div>`,
        )
        .join('')}</div></label><label>Adjudicado a<select id="rAwardSupplier">${selectOptions(
        suppliers.filter((s) => !s.archived),
        old.awardedSupplierId,
        (x) => x.name,
        'Ainda não adjudicado',
      )}</select></label><div></div><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    $('#rFair').onchange = () =>
      ($('#rProject').innerHTML = selectOptions(
        projects.filter((p) => String(p.fairId) === String($('#rFair').value)),
        old.projectId,
        (x) => x.projectName || x.name,
        'Geral da Feira',
      ));
    $('#rfqForm').onsubmit = async (e) => {
      e.preventDefault();
      const ids = $$('#rfqSuppliers input[type=checkbox]:checked').map((x) => x.value),
        quotes = { ...old.quotes };
      ids.forEach((sid) => {
        const input = $(`[data-quote-for="${CSS.escape(sid)}"]`);
        if (input?.value)
          quotes[sid] = {
            ...(quotes[sid] || {}),
            amount: Number(input.value),
            receivedAt: quotes[sid]?.receivedAt || new Date().toISOString().slice(0, 10),
          };
      });
      let data = {
        ...old,
        fairId: $('#rFair').value,
        projectId: $('#rProject').value,
        service: $('#rService').value.trim(),
        dueDate: $('#rDue').value,
        status: $('#rStatus').value,
        description: $('#rDesc').value.trim(),
        supplierIds: ids,
        quotes,
        awardedSupplierId: $('#rAwardSupplier').value,
        awardedAmount: Number($('#rAwardAmount').value) || 0,
        updatedAt: new Date().toISOString(),
        createdAt: old.createdAt || new Date().toISOString(),
      };
      const saved = id
        ? await api('/records/rfq/' + encodeURIComponent(id), { method: 'PATCH', json: data })
        : await api('/records/rfq', { method: 'POST', json: data });
      data = saved.item;
      if (data.status === 'Adjudicado' && data.awardedSupplierId && Number(data.awardedAmount) > 0) {
        const sup = suppliers.find((s) => String(s.id) === String(data.awardedSupplierId));
        let costId = data.costId || '';
        let cost = costId ? await api('/records/cost/' + encodeURIComponent(costId)).catch(() => null) : null;
        const costData = {
          ...(cost?.item || {}),
          fairId: data.fairId,
          projectId: data.projectId || '',
          supplierId: data.awardedSupplierId,
          category: data.service || 'Outro',
          description: data.description || data.service || 'Adjudicação',
          amount: Number(data.awardedAmount) || 0,
          vendor: sup?.name || '',
          date: new Date().toISOString().slice(0, 10),
          costStage: 'Adjudicado',
          rfqId: data.id,
        };
        const cSaved =
          costId && cost?.item
            ? await api('/records/cost/' + encodeURIComponent(costId), { method: 'PATCH', json: costData })
            : await api('/records/cost', { method: 'POST', json: costData });
        costId = cSaved.item.id;
        if (costId !== data.costId) {
          data = { ...data, costId };
          await api('/records/rfq/' + encodeURIComponent(data.id), { method: 'PATCH', json: data });
        }
      }
      closeModal();
      toast('Pedido guardado');
      rerender();
    };
  }
  async function awardRfqRecord(rfq, supplierId, amount, suppliers = []) {
    const sup = suppliers.find((s) => String(s.id) === String(supplierId));
    let data = {
      ...rfq,
      status: 'Adjudicado',
      awardedSupplierId: String(supplierId),
      awardedAmount: Number(amount) || 0,
      updatedAt: new Date().toISOString(),
    };
    let costId = data.costId || '',
      cost = costId ? await api('/records/cost/' + encodeURIComponent(costId)).catch(() => null) : null;
    const costData = {
      ...(cost?.item || {}),
      fairId: data.fairId,
      projectId: data.projectId || '',
      supplierId: data.awardedSupplierId,
      category: data.service || 'Outro',
      description: data.description || data.service || 'Adjudicação',
      amount: Number(data.awardedAmount) || 0,
      vendor: sup?.name || '',
      date: new Date().toISOString().slice(0, 10),
      costStage: 'Adjudicado',
      rfqId: data.id,
    };
    const cSaved =
      costId && cost?.item
        ? await api('/records/cost/' + encodeURIComponent(costId), { method: 'PATCH', json: costData })
        : await api('/records/cost', { method: 'POST', json: costData });
    costId = cSaved.item.id;
    data = { ...data, costId };
    return (await api('/records/rfq/' + encodeURIComponent(data.id), { method: 'PATCH', json: data })).item;
  }
  async function openRfqComparison(id, suppliers = []) {
    if (!suppliers.length) suppliers = await records('supplier', { archived: 'all' });
    let rfq = (await api('/records/rfq/' + encodeURIComponent(id))).item;
    const selected = (rfq.supplierIds || []).map(String),
      sm = new Map(suppliers.map((x) => [String(x.id), x]));
    if (!selected.length) return toast('Adiciona fornecedores ao pedido antes de comparar propostas.');
    modal(
      `<div class="modal-head"><div><h3>Comparar propostas · ${esc(rfq.service || 'Pedido')}</h3><small>Compara preço, prazo e condições. A escolha final é sempre tua.</small></div><button class="btn" data-close>Fechar</button></div><div class="rfq-compare-wrap"><table class="rfq-compare"><thead><tr><th>Fornecedor</th><th>Preço €</th><th>Prazo (dias)</th><th>Validade</th><th>Estado</th><th>Condições / notas</th><th></th></tr></thead><tbody>${selected
        .map((sid) => {
          const q = rfq.quotes?.[sid] || {},
            won = String(rfq.awardedSupplierId || '') === sid;
          return `<tr class="${won ? 'won' : ''}" data-quote-row="${esc(sid)}"><td><b>${won ? '★ ' : ''}${esc(sm.get(sid)?.name || 'Fornecedor')}</b></td><td><input type="number" step="0.01" min="0" data-q="amount" value="${esc(q.amount ?? '')}"></td><td><input type="number" min="0" step="1" data-q="leadDays" value="${esc(q.leadDays ?? '')}"></td><td><input type="date" data-q="validityDate" value="${esc(q.validityDate || '')}"></td><td><select data-q="status">${['Pendente', 'Recebida', 'Em análise', 'Excluída'].map((x) => `<option ${x === (q.status || (!q.amount ? 'Pendente' : 'Recebida')) ? 'selected' : ''}>${x}</option>`).join('')}</select></td><td><textarea rows="2" data-q="conditions" placeholder="Condições, observações...">${esc(q.conditions || q.notes || '')}</textarea></td><td><button class="btn primary" data-award="${esc(sid)}" ${!q.amount ? 'disabled' : ''}>Adjudicar</button></td></tr>`;
        })
        .join(
          '',
        )}</tbody></table></div><div class="modal-actions"><button class="btn" data-close>Fechar</button><button class="btn primary" id="saveRfqComparison">Guardar propostas</button></div>`,
    );
    const collect = () => {
      const quotes = { ...(rfq.quotes || {}) };
      $$('[data-quote-row]').forEach((row) => {
        const sid = row.dataset.quoteRow,
          q = quotes[sid] || {};
        quotes[sid] = {
          ...q,
          amount: Number(row.querySelector('[data-q=amount]').value) || 0,
          leadDays: Number(row.querySelector('[data-q=leadDays]').value) || 0,
          validityDate: row.querySelector('[data-q=validityDate]').value,
          status: row.querySelector('[data-q=status]').value,
          conditions: row.querySelector('[data-q=conditions]').value.trim(),
          receivedAt:
            q.receivedAt ||
            (Number(row.querySelector('[data-q=amount]').value) > 0
              ? new Date().toISOString().slice(0, 10)
              : ''),
        };
      });
      return quotes;
    };
    $('#saveRfqComparison').onclick = async () => {
      rfq = (
        await api('/records/rfq/' + encodeURIComponent(id), {
          method: 'PATCH',
          json: {
            ...rfq,
            quotes: collect(),
            status: rfq.status === 'Aberto' ? 'Propostas recebidas' : rfq.status,
            updatedAt: new Date().toISOString(),
          },
        })
      ).item;
      closeModal();
      toast('Propostas guardadas');
      rerender();
    };
    $$('[data-award]').forEach(
      (b) =>
        (b.onclick = async () => {
          const quotes = collect(),
            q = quotes[b.dataset.award],
            amount = Number(q?.amount) || 0;
          if (!amount) return toast('Regista primeiro o valor da proposta.');
          if (
            !confirm(
              `Adjudicar a ${sm.get(String(b.dataset.award))?.name || 'este fornecedor'} por ${euro(amount)}?`,
            )
          )
            return;
          rfq = (
            await api('/records/rfq/' + encodeURIComponent(id), { method: 'PATCH', json: { ...rfq, quotes } })
          ).item;
          await awardRfqRecord(rfq, b.dataset.award, amount, suppliers);
          closeModal();
          toast('Pedido adjudicado');
          rerender();
        }),
    );
  }
  async function editInvoice(id = '', costs = [], fairs = [], suppliers = []) {
    return openInvoiceForm({ id, costs, fairs, suppliers, ctx, onSaved: () => rerender() });
  }
  return {
    renderProcurement,
    editRfq,
    awardRfqRecord,
    openRfqComparison,
    editInvoice,
    dispose() {
      activeScope = null;
    },
  };
}
