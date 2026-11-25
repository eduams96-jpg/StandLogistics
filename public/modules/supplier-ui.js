import { guardFormSave } from './form-save.js';
import { createRenderWindow } from './render-window.js';
import { measureUi } from './ui-performance.js';
import { normalizeSearch, withSearch } from './search-index.js';
import { __pl } from './fair-page/pl.js';
function normalizeSupplierContacts(s = {}) {
  const arr = Array.isArray(s.contacts)
    ? s.contacts
        .map((c) => ({
          name: String(c?.name || '').trim(),
          role: String(c?.role || '').trim(),
          phone: String(c?.phone || '').trim(),
          email: String(c?.email || '').trim(),
        }))
        .filter((c) => c.name || c.role || c.phone || c.email)
    : [];
  if (arr.length) return arr;
  if (s.contact || s.phone || s.email) {
    return [
      {
        name: String(s.contact || '').trim(),
        role: '',
        phone: String(s.phone || '').trim(),
        email: String(s.email || '').trim(),
      },
    ];
  }
  return [];
}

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
      const contacts = normalizeSupplierContacts(s);
      return withSearch(
        { ...s, _uses: Number(st.uses || 0), _spent: Number(st.spent || 0) },
        s.name,
        s.categories,
        s.contact,
        s.email,
        s.phone,
        ...contacts.flatMap((c) => [c.name, c.role, c.phone, c.email]),
      );
    });
    const allCats = [
      ...new Set(enriched.flatMap((s) => (Array.isArray(s.categories) ? s.categories : [])).filter(Boolean)),
    ].sort((a, b) => a.localeCompare(b, 'pt'));
    const activeCount = enriched.filter((s) => !s.archived).length;
    const prefCount = enriched.filter((s) => !s.archived && s.preferred).length;
    const histCount = enriched.filter((s) => !s.archived && s._uses > 0).length;
    const totalSpent = enriched.reduce((sum, s) => sum + (s._spent || 0), 0);
    const archivedCount = enriched.filter((s) => s.archived).length;
    $('#view').innerHTML = `<div class="page-head"><div><h3>Fornecedores</h3>
        <p>Serviços, contactos, preferência e histórico operacional.</p>
        </div>${canEdit ? '<button class="btn primary" id="newSupplier">+ Fornecedor</button>' : ''}</div>
        <div class="kpis kpis4 fairs-kpis" id="supplierKpis">
          <button type="button" class="kpi fairs-kpi-btn kpi-active" data-sup-kpi="active"><span>Ativos</span><b>${activeCount}</b></button>
          <button type="button" class="kpi fairs-kpi-btn kpi-course" data-sup-kpi="preferred"><span>Preferenciais</span><b>${prefCount}</b></button>
          <button type="button" class="kpi fairs-kpi-btn kpi-prep" data-sup-kpi="used"><span>Com histórico (${euro(totalSpent)})</span><b>${histCount}</b></button>
          <button type="button" class="kpi fairs-kpi-btn kpi-closed" data-sup-kpi="archived"><span>Arquivados</span><b>${archivedCount}</b></button>
        </div>
        <div class="toolbar"><input id="supplierQ" placeholder="Pesquisar fornecedor, categoria, contacto...">
        <select id="supplierCategory"><option value="">Todas as categorias</option>${allCats
          .map((c) => `<option value="${esc(c)}">${esc(c)}</option>`)
          .join('')}</select>
        <select id="supplierState"><option value="active">Ativos</option><option
        value="archived">Arquivados</option><option value="all">Todos</option></select>
        <select id="supplierFocus"><option value="">Todos os perfis</option><option
        value="preferred">Só preferenciais</option><option value="used">Com histórico</option></select>
        <button class="btn" id="supplierClear">Limpar</button></div><div
        id="supplierTableTools"></div>${canEdit ? '<div id="supplierBulkHost"></div>' : ''}<div class="table"
        id="supplierTable"></div><div id="supplierWindow"></div>`;
    $('#supplierQ').value = uiFilter('supplierQ', '');
    $('#supplierCategory').value = uiFilter('supplierCategory', '');
    $('#supplierState').value = uiFilter('supplierState', 'active');
    $('#supplierFocus').value = uiFilter('supplierFocus', '');
    const filters = () => ({
        q: $('#supplierQ').value,
        category: $('#supplierCategory').value,
        state: $('#supplierState').value,
        focus: $('#supplierFocus').value,
      }),
      setFilters = (v) => {
        $('#supplierQ').value = v.q || '';
        $('#supplierCategory').value = v.category || '';
        $('#supplierState').value = v.state || 'active';
        $('#supplierFocus').value = v.focus || '';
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
      setUiFilter('supplierCategory', $('#supplierCategory').value);
      setUiFilter('supplierState', $('#supplierState').value);
      setUiFilter('supplierFocus', $('#supplierFocus').value);
      const q = normalizeSearch($('#supplierQ').value),
        cat = $('#supplierCategory').value,
        state = $('#supplierState').value,
        focus = $('#supplierFocus').value;
      $$('#supplierKpis [data-sup-kpi]').forEach((b) => {
        const k = b.dataset.supKpi;
        const on =
          (k === 'archived' && state === 'archived') ||
          (k === 'preferred' && state === 'active' && focus === 'preferred') ||
          (k === 'used' && state === 'active' && focus === 'used') ||
          (k === 'active' && state === 'active' && !focus);
        b.classList.toggle('active', on);
      });
      let xs = enriched.filter(
        (s) =>
          (state === 'all' || (state === 'archived' ? s.archived : !s.archived)) &&
          (!cat || (Array.isArray(s.categories) && s.categories.includes(cat))) &&
          (!focus || (focus === 'preferred' ? s.preferred : s._uses > 0)) &&
          (!q || s._search.includes(q)),
      );
      syncVisibleSelection(
        selected,
        xs.map((x) => x.id),
      );
      xs = sortRows(xs, tableState, {
        supplier: (x) => x.name || '',
        categories: (x) => (x.categories || []).join(' '),
        contact: (x) => {
          const c = normalizeSupplierContacts(x)[0];
          return `${c?.name || x.contact || ''} ${c?.email || x.email || ''}`;
        },
        uses: (x) => x._uses || 0,
        spent: (x) => x._spent || 0,
      });
      lastRows = xs;
      const windowKey = JSON.stringify([
          q,
          cat,
          state,
          focus,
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
    $('#supplierCategory').onchange = paint;
    $('#supplierState').onchange = paint;
    $('#supplierFocus').onchange = paint;
    $('#supplierClear').onclick = () => {
      setFilters({ q: '', category: '', state: 'active', focus: '' });
      paint();
    };
    $$('#supplierKpis [data-sup-kpi]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.supKpi;
        if (k === 'archived') {
          $('#supplierState').value = 'archived';
          $('#supplierFocus').value = '';
        } else {
          $('#supplierState').value = 'active';
          $('#supplierFocus').value =
            k === 'preferred' || k === 'used' ? ($('#supplierFocus').value === k ? '' : k) : '';
        }
        paint();
      };
    });
    if ($('#newSupplier')) $('#newSupplier').onclick = () => editSupplier();
    refreshTools();
    paint();
  }
  async function editSupplier(id = '') {
    const old = id
      ? (await api('/records/supplier/' + encodeURIComponent(id))).item
      : { categories: [], archived: false, preferred: false, contacts: [] };
    const initialContacts = normalizeSupplierContacts(old);
    const contacts = initialContacts.length
      ? initialContacts
      : [{ name: '', role: '', phone: '', email: '' }];
    const contactRowHtml = (c = {}) => `<div class="sup-contact-row">
      <input class="sup-c-name" value="${esc(c.name || '')}" placeholder="Nome do contacto">
      <input class="sup-c-role" value="${esc(c.role || '')}" placeholder="Função / Dept.">
      <input class="sup-c-phone" value="${esc(c.phone || '')}" placeholder="Telefone">
      <input class="sup-c-email" type="text" inputmode="email" value="${esc(c.email || '')}" placeholder="Email">
      <button type="button" class="icon-btn danger sup-c-del" title="Remover contacto">×</button>
    </div>`;
    modal(
      `<div class="modal-head"><h3>${id ? 'Editar fornecedor' : 'Novo fornecedor'}</h3><button class="btn"
        data-close>Fechar</button></div><form id="supplierForm" class="form"><label class="full">Nome<input
        id="sName" value="${esc(old.name || '')}" required></label><label class="full">Categorias<input
        id="sCats" value="${esc((old.categories || []).join(', '))}"
        placeholder="Hotel, Transportadora, Viagens..."></label><div class="full sup-contacts-wrap">
        <div class="sup-contacts-head"><span>Contactos</span>
        <button type="button" class="btn compact" id="addSupplierContact">+ Adicionar contacto</button></div>
        <div id="supplierContactsList">${contacts.map(contactRowHtml).join('')}</div>
        </div><label>NIF<input id="sVat" value="${esc(old.vat || old.nif || '')}"></label>
        <label>Preferencial<select id="sPreferred"><option value="0"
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
    const listEl = $('#supplierContactsList');
    $('#addSupplierContact').onclick = () => {
      listEl.insertAdjacentHTML('beforeend', contactRowHtml());
      listEl.lastElementChild?.querySelector('.sup-c-name')?.focus();
    };
    listEl.addEventListener('click', (e) => {
      const del = e.target.closest('.sup-c-del');
      if (!del) return;
      const rows = listEl.querySelectorAll('.sup-contact-row');
      if (rows.length > 1) del.closest('.sup-contact-row').remove();
      else
        del
          .closest('.sup-contact-row')
          .querySelectorAll('input')
          .forEach((i) => (i.value = ''));
    });
    $('#supplierForm').onsubmit = async (e) => {
      e.preventDefault();
      const again = e.submitter?.dataset.again === '1';
      const nextContacts = [...listEl.querySelectorAll('.sup-contact-row')]
        .map((row) => ({
          name: row.querySelector('.sup-c-name').value.trim(),
          role: row.querySelector('.sup-c-role').value.trim(),
          phone: row.querySelector('.sup-c-phone').value.trim(),
          email: row.querySelector('.sup-c-email').value.trim(),
        }))
        .filter((c) => c.name || c.role || c.phone || c.email);
      const first = nextContacts[0] || { name: '', phone: '', email: '' };
      const data = {
        ...old,
        name: $('#sName').value.trim(),
        categories: $('#sCats')
          .value.split(/[,;|]/)
          .map((x) => x.trim())
          .filter(Boolean),
        contacts: nextContacts,
        contact: first.name,
        phone: first.phone,
        email: first.email,
        vat: $('#sVat').value.trim(),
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
    const contactsList = normalizeSupplierContacts(s);
    const contactsHtml = contactsList.length
      ? contactsList
          .map((c) => {
            const links = [
              c.phone ? `<a href="tel:${esc(c.phone)}">📞 ${esc(c.phone)}</a>` : '',
              c.email ? `<a href="mailto:${esc(c.email)}">✉️ ${esc(c.email)}</a>` : '',
            ]
              .filter(Boolean)
              .join(' · ');
            return `<div class="sup-profile-contact">
              <b>${esc(c.name || 'Contacto')}${c.role ? ` <small class="muted">· ${esc(c.role)}</small>` : ''}</b>
              <div>${links}</div>
            </div>`;
          })
          .join('')
      : '<p class="muted">Sem contactos registados.</p>';
    const canEdit = getUser()?.role !== 'viewer';
    modal(
      `<div class="modal-head"><div><h3>${esc(s.name)}</h3>
        <small>${esc((s.categories || []).join(' · '))}</small></div><div class="actions">${canEdit ? '<button class="btn" id="supProfileEdit">✎ Editar</button>' : ''}<button class="btn"
        data-close>Fechar</button></div></div><div class="kpis kpis4"><div class="kpi">
        <span>Gasto</span><b>${euro(spent)}</b></div><div class="kpi">
        <span>Adjudicado</span><b>${euro(ad)}</b></div><div class="kpi">
        <span>Operações</span><b>${operationCount}</b></div><div class="kpi">
        <span>Ficheiros</span><b>${files.length}</b></div></div><div class="grid2"><div class="card">
        <h4>Contactos</h4>
        ${contactsHtml}
        ${s.vat || s.nif ? `<p class="sup-profile-meta"><b>NIF:</b> ${esc(s.vat || s.nif)}</p>` : ''}
        ${s.address ? `<p class="sup-profile-meta"><b>Morada:</b> ${esc(s.address)}</p>` : ''}
        </div><div class="card"><div class="card-head"><h4>Ficheiros</h4><button class="btn"
        id="supAddFile">+ Ficheiro</button></div>${
          files
            .map(
              (a) => `<div class="mini-row">
        <b>${esc(a.file_name)}</b><button class="btn" data-sup-download="${esc(a.id)}">Download</button>
        </div>`,
            )
            .join('') || '<div class="empty">Sem ficheiros.</div>'
        }</div></div><div class="grid2 ux-stack-gap"><div class="card"><h4>Custos recentes</h4>${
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
    if ($('#supProfileEdit'))
      $('#supProfileEdit').onclick = () => {
        closeModal();
        editSupplier(id);
      };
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
