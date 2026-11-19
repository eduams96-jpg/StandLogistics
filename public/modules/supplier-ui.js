import { guardFormSave } from './form-save.js';
import { createRenderWindow } from './render-window.js';
import { measureUi } from './ui-performance.js';
import { normalizeSearch, withSearch } from './search-index.js';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
export function createSupplierPage(ctx) {
  const {
    $,
    $$,
    loadUiModule,
    records,
    uiFilter,
    setUiFilter,
    paintOnInput,
    toast,
    api,
    esc,
    euro,
    modal,
    closeModal,
    renderSetup,
    rememberEntity,
    fmtDate,
    uploadEntityFile,
    downloadAuth,
    getUser,
    getCurrent,
  } = ctx;
  async function renderSuppliers(scope = null) {
    const opt = scope?.signal ? { signal: scope.signal } : {},
      [
        { bulkActionBar, syncVisibleSelection, bindBulkSelection },
        { loadTableState, tableToolsHtml, bindTableTools, sortRows },
        { SUPPLIER_COLUMNS, supplierTable },
        workspace,
      ] = await Promise.all([
        loadUiModule('bulkTable'),
        loadUiModule('tableTools'),
        loadUiModule('procurementTables'),
        api('/ui/workspace/suppliers', opt),
      ]);
    if (scope && !scope.active()) return;
    const { suppliers: ss = [], stats: workspaceStats = {} } = workspace,
      canEdit = getUser()?.role !== 'viewer',
      selected = new Set(),
      tableState = loadTableState('suppliers', SUPPLIER_COLUMNS, { sortKey: 'supplier', sortDir: 'asc' }),
      renderWindow = createRenderWindow({ size: 80, step: 80, perfLabel: 'suppliers:table' });
    let lastRows = [];
    const enriched = ss.map((s) => {
      const st = workspaceStats[String(s.id)] || { uses: 0, spent: 0 };
      return withSearch(
        { ...s, _uses: Number(st.uses || 0), _spent: Number(st.spent || 0) },
        s.name,
        s.categories,
        s.contact,
        s.email,
        s.phone,
      );
    });
    $('#view').innerHTML = `<div class="page-head"><div><h3>Fornecedores</h3>
        <p>Serviços, contactos, preferência e histórico operacional.</p>
        </div>${canEdit ? '<button class="btn primary" id="newSupplier">+ Fornecedor</button>' : ''}</div><div
        class="toolbar"><input id="supplierQ" placeholder="Pesquisar fornecedor, categoria, contacto...">
        <select id="supplierState"><option value="active">Ativos</option><option
        value="archived">Arquivados</option><option value="all">Todos</option></select></div><div
        id="supplierTableTools"></div>${canEdit ? '<div id="supplierBulkHost"></div>' : ''}<div class="table"
        id="supplierTable"></div><div id="supplierWindow"></div>`;
    $('#supplierQ').value = uiFilter('supplierQ', '');
    $('#supplierState').value = uiFilter('supplierState', 'active');
    const filters = () => ({ q: $('#supplierQ').value, state: $('#supplierState').value }),
      setFilters = (v) => {
        $('#supplierQ').value = v.q || '';
        $('#supplierState').value = v.state || 'active';
      };
    let paint = () => {};
    const refreshTools = () => {
      const host = $('#supplierTableTools');
      if (!host) return;
      host.innerHTML = tableToolsHtml({
        tableKey: 'suppliers',
        columns: SUPPLIER_COLUMNS,
        state: tableState,
      });
      bindTableTools(host, {
        tableKey: 'suppliers',
        columns: SUPPLIER_COLUMNS,
        state: tableState,
        getFilters: filters,
        setFilters,
        exportRoot: '#supplierTable',
        exportHtml: () => supplierTable(lastRows, { esc, euro, state: tableState, canEdit, selected }),
        exportName: 'stand-logistics-fornecedores',
        onExport: (r) => toast(`${__pl(r.count, 'Fornecedor exportado', 'Fornecedores exportados')}`),
        onChange: () => {
          paint();
          refreshTools();
        },
      });
    };
    const refreshBulk = () => {
      if (!canEdit) return;
      const host = $('#supplierBulkHost');
      if (!host) return;
      host.innerHTML = bulkActionBar({
        count: selected.size,
        noun: 'Fornecedor',
        actions: [
          { id: 'preferred', label: 'Marcar preferencial' },
          { id: 'archive', label: 'Arquivar' },
          { id: 'restore', label: 'Reativar', tone: 'primary' },
        ],
      });
      host.querySelectorAll('[data-bulk-action]').forEach(
        (b) =>
          (b.onclick = async () => {
            if (!selected.size) return;
            const action = b.dataset.bulkAction;
            if (
              !confirm(
                `${action === 'preferred' ? 'Marcar como preferencial' : action === 'archive' ? 'Arquivar' : 'Reativar'} ${__pl(selected.size, 'fornecedor', 'fornecedores')}?`,
              )
            )
              return;
            for (const id of selected) {
              const old = ss.find((x) => String(x.id) === String(id));
              if (!old) continue;
              const patch = action === 'preferred' ? { preferred: true } : { archived: action === 'archive' };
              await api('/records/supplier/' + encodeURIComponent(id), { method: 'PATCH', json: patch });
            }
            toast(`${__pl(selected.size, 'fornecedor atualizado', 'fornecedores atualizados')}`);
            renderSuppliers();
          }),
      );
    };
    paint = () => {
      setUiFilter('supplierQ', $('#supplierQ').value);
      setUiFilter('supplierState', $('#supplierState').value);
      const q = normalizeSearch($('#supplierQ').value),
        state = $('#supplierState').value;
      let xs = enriched.filter(
        (s) =>
          (state === 'all' || (state === 'archived' ? s.archived : !s.archived)) &&
          (!q || s._search.includes(q)),
      );
      syncVisibleSelection(
        selected,
        xs.map((x) => x.id),
      );
      xs = sortRows(xs, tableState, {
        supplier: (x) => x.name || '',
        categories: (x) => (x.categories || []).join(' '),
        contact: (x) => `${x.contact || ''} ${x.email || ''}`,
        uses: (x) => x._uses || 0,
        spent: (x) => x._spent || 0,
        rating: (x) => Number(x.rating || 0),
      });
      lastRows = xs;
      const windowKey = JSON.stringify([
          q,
          state,
          tableState.sortKey,
          tableState.sortDir,
          (tableState.visible || []).join(','),
        ]),
        shown = renderWindow.slice(xs, windowKey);
      $('#supplierTable').innerHTML = measureUi(
        'suppliers:table',
        () => supplierTable(shown, { esc, euro, state: tableState, canEdit, selected }),
        { rows: shown.length, total: xs.length },
      );
      const windowHost = $('#supplierWindow');
      if (windowHost) {
        windowHost.innerHTML = renderWindow.controlsHtml(xs.length, { label: 'fornecedores' });
        renderWindow.bind(windowHost, xs.length, paint);
      }
      if (canEdit) bindBulkSelection($('#supplierTable'), selected, { onChange: refreshBulk });
      refreshBulk();
      const table = $('#supplierTable');
      table.onclick = (e) => {
        const edit = e.target.closest('[data-sup-edit]'),
          profile = e.target.closest('[data-sup-profile]');
        if (edit) return editSupplier(edit.dataset.supEdit);
        if (profile) return supplierProfile(profile.dataset.supProfile);
      };
    };
    paintOnInput($('#supplierQ'), paint);
    $('#supplierState').onchange = paint;
    if ($('#newSupplier')) $('#newSupplier').onclick = () => editSupplier();
    refreshTools();
    paint();
  }
  async function editSupplier(id = '') {
    const old = id
      ? (await api('/records/supplier/' + encodeURIComponent(id))).item
      : { categories: [], rating: 3, archived: false, preferred: false };
    modal(
      `<div class="modal-head"><h3>${id ? 'Editar fornecedor' : 'Novo fornecedor'}</h3><button class="btn"
        data-close>Fechar</button></div><form id="supplierForm" class="form"><label class="full">Nome<input
        id="sName" value="${esc(old.name || '')}" required></label><label class="full">Categorias<input
        id="sCats" value="${esc((old.categories || []).join(', '))}"
        placeholder="Hotel, Transportadora, Viagens..."></label><label>Contacto<input id="sContact"
        value="${esc(old.contact || '')}"></label><label>Telefone<input id="sPhone"
        value="${esc(old.phone || '')}"></label><label>Email<input id="sEmail" type="email"
        value="${esc(old.email || '')}"></label><label>NIF<input id="sVat"
        value="${esc(old.vat || old.nif || '')}"></label><label>Website<input id="sWebsite"
        value="${esc(old.website || '')}"></label><label>Avaliação<select
        id="sRating">${[1, 2, 3, 4, 5]
          .map(
            (x) => `<option value="${x}"
        ${Number(old.rating || 3) === x ? 'selected' : ''}>${x}/5</option>`,
          )
          .join('')}</select>
        </label><label>Preferencial<select id="sPreferred"><option value="0"
        ${!old.preferred ? 'selected' : ''}>Não</option><option value="1"
        ${old.preferred ? 'selected' : ''}>Sim</option></select></label><label>Estado<select id="sArchived">
        <option value="0" ${!old.archived ? 'selected' : ''}>Ativo</option><option value="1"
        ${old.archived ? 'selected' : ''}>Arquivado</option></select></label><label class="full">Morada<input
        id="sAddress" value="${esc(old.address || '')}"></label><label class="full">Notas<textarea
        id="sNotes" rows="3">${esc(old.notes || '')}</textarea></label><div class="modal-actions full">
        <button type="button" class="btn"
        data-close>Cancelar</button>${!id ? '<button class="btn" data-again="1">Guardar + novo</button>' : ''}<button
        class="btn primary">Guardar</button></div></form>`,
    );
    $('#supplierForm').onsubmit = async (e) => {
      e.preventDefault();
      const again = e.submitter?.dataset.again === '1';
      const data = {
        ...old,
        name: $('#sName').value.trim(),
        categories: $('#sCats')
          .value.split(/[,;|]/)
          .map((x) => x.trim())
          .filter(Boolean),
        contact: $('#sContact').value.trim(),
        phone: $('#sPhone').value.trim(),
        email: $('#sEmail').value.trim(),
        vat: $('#sVat').value.trim(),
        website: $('#sWebsite').value.trim(),
        rating: Number($('#sRating').value),
        preferred: $('#sPreferred').value === '1',
        archived: $('#sArchived').value === '1',
        address: $('#sAddress').value.trim(),
        notes: $('#sNotes').value.trim(),
      };
      if (id) await api('/records/supplier/' + encodeURIComponent(id), { method: 'PATCH', json: data });
      else await api('/records/supplier', { method: 'POST', json: data });
      closeModal();
      toast('Fornecedor guardado');
      if (again) return editSupplier();
      getCurrent() === 'setup' ? renderSetup() : renderSuppliers();
    };
    guardFormSave($('#supplierForm'), toast);
  }
  async function supplierProfile(id) {
    const workspace = await api('/ui/workspace/suppliers/' + encodeURIComponent(id)),
      s = workspace.supplier,
      files = workspace.files || [],
      costs = workspace.recentCosts || [],
      summary = workspace.summary || {},
      proc = { quoteHistory: workspace.quoteHistory || [] };
    rememberEntity('supplier', id, s.name || 'Fornecedor', (s.categories || []).join(' · '));
    const spent = Number(summary.spent || 0),
      ad = Number(summary.adjudicated || 0),
      operationCount = Number(summary.operationCount || 0);
    modal(
      `<div class="modal-head"><div><h3>${esc(s.name)}</h3>
        <small>${esc((s.categories || []).join(' · '))}</small></div><button class="btn"
        data-close>Fechar</button></div><div class="kpis kpis4"><div class="kpi">
        <span>Gasto</span><b>${euro(spent)}</b></div><div class="kpi">
        <span>Adjudicado</span><b>${euro(ad)}</b></div><div class="kpi">
        <span>Operações</span><b>${operationCount}</b></div><div class="kpi">
        <span>Ficheiros</span><b>${files.length}</b></div></div><div class="grid2"><div class="card">
        <h4>Contacto</h4>
        <p>${esc(s.contact || '—')}<br>${esc(s.phone || '')}<br>${esc(s.email || '')}<br>${esc(s.address || '')}</p>
        </div><div class="card"><div class="card-head"><h4>Ficheiros</h4><button class="btn"
        id="supAddFile">+ Ficheiro</button></div>${
          files
            .map(
              (a) => `<div class="mini-row">
        <b>${esc(a.file_name)}</b><button class="btn" data-sup-download="${esc(a.id)}">Download</button>
        </div>`,
            )
            .join('') || '<div class="empty">Sem ficheiros.</div>'
        }</div></div><div class="grid2"
        style="margin-top:10px"><div class="card"><h4>Custos recentes</h4>${
          costs
            .slice(0, 15)
            .map(
              (c) =>
                `<div class="mini-row"><b>${esc(c.category || c.description || 'Custo')}</b><span>${euro(c.amount)} · ${esc(c.costStage || 'Gasto')}</span></div>`,
            )
            .join('') || '<div class="empty">Sem custos.</div>'
        }</div><div class="card"><h4>Histórico de propostas</h4>${
          (proc.quoteHistory || [])
            .filter((x) => String(x.supplierId) === String(id))
            .slice(0, 12)
            .map(
              (q) =>
                `<div class="mini-row">
                <span><b>${esc(q.service || 'Proposta')}</b><small>${esc(q.fairName || '')} · ${fmtDate(q.date)}</small></span><span>${euro(q.amount)}${q.awarded ? ' · ★ adjudicada' : ''}</span>
                </div>`,
            )
            .join('') || '<div class="empty">Sem propostas registadas.</div>'
        }</div></div>`,
    );
    $('#supAddFile').onclick = () => {
      closeModal();
      uploadEntityFile('supplier', id, { supplierId: id });
    };
    $$('[data-sup-download]').forEach(
      (b) =>
        (b.onclick = () =>
          downloadAuth(`/attachments/${encodeURIComponent(b.dataset.supDownload)}/download`)),
    );
  }
  return { renderSuppliers, editSupplier, supplierProfile };
}
