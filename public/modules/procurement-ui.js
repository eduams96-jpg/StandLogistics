import { normalizeSearch, withSearch } from './search-index.js';
import { procurementFocusModel, procurementFocusHtml } from './execution-polish.js';
import { openInvoiceForm } from './money/invoice-form.js';
import { createRfqEditor } from './money-page/rfq-editor.js';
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
  const { editRfq, awardRfqRecord, openRfqComparison } = createRfqEditor(ctx);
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
          `<div class="toolbar procurement-filters"><input id="rfqQ" placeholder="Pesquisar serviço, Feira ou fornecedor..."><select id="rfqStatus">` +
          `<option value="">Todos os estados</option>${[
            'Aberto',
            'Propostas recebidas',
            'Adjudicado',
            'Fechado',
          ]
            .map((x) => `<option>${x}</option>`)
            .join('')}</select><select id="rfqFair">` +
          `<option value="">Todas as Feiras</option>${fairFilterOptions}</select><select id="rfqSupplier">` +
          `<option value="">Todos os fornecedores</option>` +
          `<option value="__none__">Sem fornecedores</option>${supplierFilterOptions}</select>` +
          `<select id="rfqDue"><option value="">Todos os prazos</option><option value="overdue">Em atraso</option>` +
          `<option value="today">Vence hoje</option><option value="7">Próximos 7 dias</option><option value="30">Próximos 30 dias</option>` +
          `<option value="none">Sem prazo</option></select><button class="btn" id="rfqResetFilters">Limpar</button>` +
          `<span class="filter-count" id="rfqFilterCount"></span></div><div id="rfqFilterContext"></div><div id="rfqTableTools"></div>${
            canEdit ? '<div id="rfqBulkHost"></div>' : ''
          }<div class="table" id="rfqTable"></div>`;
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
                  `${__pl(changed, 'pedido atualizado', 'pedidos atualizados')}${
                    protectedCount
                      ? ` · ${__pl(protectedCount, 'protegido', 'protegidos')} por adjudicação/custo`
                      : ''
                  }`,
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
          `<div class="toolbar procurement-filters"><input id="invoiceQ" placeholder="Pesquisar fatura, fornecedor ou Feira...">` +
          `<select id="invoiceStatus"><option value="">Todos os estados</option><option value="__ready__">Recebida / Validada</option>${[
            'Aguardando',
            'Recebida',
            'Validada',
            'Paga',
          ]
            .map((x) => `<option>${x}</option>`)
            .join('')}</select><select id="invoiceFair">` +
          `<option value="">Todas as Feiras</option>${fairFilterOptions}</select><select id="invoiceSupplier">` +
          `<option value="">Todos os fornecedores</option>${supplierFilterOptions}</select><select id="invoiceDue">` +
          `<option value="">Todos os vencimentos</option><option value="overdue">Em atraso</option><option value="today">Vence hoje</option>` +
          `<option value="7">Próximos 7 dias</option><option value="30">Próximos 30 dias</option><option value="none">Sem vencimento</option></select>` +
          `<button class="btn" id="invoiceResetFilters">Limpar</button><span class="filter-count" id="invoiceFilterCount"></span></div>` +
          `<div id="invoiceFilterContext"></div><div id="invoiceTableTools"></div>${
            canEdit ? '<div id="invoiceBulkHost"></div>' : ''
          }<div class="table" id="invoiceTable"></div>`;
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
                    plan = invoiceStatusPlan(inv, cost, action, invoices);
                  if (!plan.allowed) continue;
                  await api('/records/invoice/' + encodeURIComponent(id), {
                    method: 'PATCH',
                    json: plan.invoice,
                  });
                  Object.assign(inv, plan.invoice); // a fatura seguinte do mesmo custo já vê este estado
                  if (cost && plan.cost) {
                    await api('/records/cost/' + encodeURIComponent(cost.id), {
                      method: 'PATCH',
                      json: plan.cost,
                    });
                    Object.assign(cost, plan.cost);
                  }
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
                plan = invoiceStatusPlan(inv, cost, sel.value, invoices);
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
          `<div class="table"><div class="row head quote-history-row"><span>Fornecedor</span><span>Serviço / Feira</span><span>Preço</span>` +
          `<span>Prazo</span><span>Resultado</span></div>${
            xs
              .map(
                (x) =>
                  `<div class="row quote-history-row"><span>` +
                  `<b>${esc(x.supplierName)}</b>` +
                  `<small>${fmtDate(x.date)}</small></span><span>` +
                  `<b>${esc(x.service || '—')}</b>` +
                  `<small>${esc(x.fairName || '')}</small></span>` +
                  `<span>${euro(x.amount)}</span>` +
                  `<span>${x.leadDays ? x.leadDays + ' dias' : '—'}</span><span><span class="tag ${x.awarded ? 'good' : ''}">${
                    x.awarded ? 'Adjudicada' : esc(x.status || 'Recebida')
                  }</span></span></div>`,
              )
              .join('') || '<div class="empty">Sem propostas históricas.</div>'
          }</div>`;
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
