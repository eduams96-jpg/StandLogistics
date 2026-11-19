import { guardFormSave } from './form-save.js';
import { createRenderWindow } from './render-window.js';
import { measureUi } from './ui-performance.js';
import { normalizeSearch, withSearch } from './search-index.js';
import { comboInputHtml, bindComboFields, rememberDynamicValue } from './fair-form-helpers.js';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
/* legacy tokens: workerQualificationsEditorHtml readWorkerQualifications qualificationsProfileHtml qualificationSummary */
export function createWorkerPage(ctx) {
  const {
    $,
    $$,
    loadUiModule,
    records,
    unique,
    statusExpiry,
    uiFilter,
    setUiFilter,
    paintOnInput,
    toast,
    api,
    esc,
    fmtDate,
    getAppConfig,
    modal,
    closeModal,
    renderSetup,
    rememberEntity,
    uploadEntityFile,
    downloadAuth,
    getUser,
    getCurrent,
  } = ctx;
  async function renderWorkers(scope = null) {
    const opt = scope?.signal ? { signal: scope.signal } : {},
      [
        { bulkActionBar, syncVisibleSelection, bindBulkSelection },
        { WORKER_COLUMNS, workerListTable },
        { loadTableState, tableToolsHtml, bindTableTools, sortRows },
        workspace,
      ] = await Promise.all([
        loadUiModule('bulkTable'),
        loadUiModule('listTables'),
        loadUiModule('tableTools'),
        api('/ui/workspace/workers', opt),
      ]);
    if (scope && !scope.active()) return;
    const { workers: ws = [] } = workspace;
    const selected = new Set(),
      canEdit = getUser()?.role !== 'viewer',
      tableState = loadTableState('workers', WORKER_COLUMNS, { sortKey: 'worker', sortDir: 'asc' }),
      renderWindow = createRenderWindow({ size: 80, step: 80, perfLabel: 'workers:table' });
    let lastRows = [];
    const enriched = ws.map((w) => {
      const cc = statusExpiry(w.ccExpiry, !!w.ccNumber),
        pp = statusExpiry(w.passportExpiry, !!w.passportNumber);
      const overall =
        cc.key === 'ok' || pp.key === 'ok'
          ? 'ok'
          : cc.key === 'soon' || pp.key === 'soon'
            ? 'soon'
            : cc.key === 'expired' || pp.key === 'expired'
              ? 'expired'
              : 'missing';
      return withSearch(
        { ...w, _cc: cc, _pp: pp, _overall: overall, _next: w.nextFair || null },
        w.name,
        w.role,
        w.company,
        w.email,
        w.nationality,
      );
    });
    $('#view').innerHTML = `<div class="page-head"><div><h3>Trabalhadores</h3>
        <p>Ficha individual, identificação, vínculo e próxima operação.</p>
        </div>${canEdit ? '<button class="btn primary" id="newWorker">+ Trabalhador</button>' : ''}</div>
      <div class="kpis kpis4"><div class="kpi">
        <span>Ativos</span><b>${enriched.filter((x) => !x.archived).length}</b></div><div class="kpi">
        <span>Externos</span><b>${enriched.filter((x) => !x.archived && x.workerType === 'Externo').length}</b>
        </div><div class="kpi">
        <span>Identificação em dia</span><b>${enriched.filter((x) => !x.archived && x._overall === 'ok').length}</b>
        </div><div class="kpi">
        <span>Atenção</span><b>${enriched.filter((x) => !x.archived && x._overall !== 'ok').length}</b></div>
        </div>
      <div class="toolbar"><input id="workerQ"
        placeholder="Pesquisar nome, função, empresa, nacionalidade..."><select id="workerArchive"><option
        value="active">Ativos</option><option value="archived">Arquivados</option><option
        value="all">Todos</option></select><select id="workerType"><option
        value="">Todos os vínculos</option><option>Interno</option><option>Externo</option></select></div>
        <div id="workerTableTools"></div>${canEdit ? '<div id="workerBulkHost"></div>' : ''}<div class="table"
        id="workerTable"></div><div id="workerWindow"></div>`;
    $('#workerQ').value = uiFilter('workerQ', '');
    $('#workerArchive').value = uiFilter('workerArchive', 'active');
    $('#workerType').value = uiFilter('workerType', '');
    const filters = () => ({
        q: $('#workerQ').value,
        archive: $('#workerArchive').value,
        type: $('#workerType').value,
      }),
      setFilters = (v) => {
        $('#workerQ').value = v.q || '';
        $('#workerArchive').value = v.archive || 'active';
        $('#workerType').value = v.type || '';
      };
    let paint = () => {};
    const refreshTools = () => {
      const host = $('#workerTableTools');
      if (!host) return;
      host.innerHTML = tableToolsHtml({ tableKey: 'workers', columns: WORKER_COLUMNS, state: tableState });
      bindTableTools(host, {
        tableKey: 'workers',
        columns: WORKER_COLUMNS,
        state: tableState,
        getFilters: filters,
        setFilters,
        exportRoot: '#workerTable',
        exportHtml: () => workerListTable(lastRows, { esc, fmtDate, state: tableState, canEdit, selected }),
        exportName: 'stand-logistics-trabalhadores',
        onExport: (r) => toast(`${__pl(r.count, 'Trabalhador exportado', 'Trabalhadores exportados')}`),
        onChange: () => {
          paint();
          refreshTools();
        },
      });
    };
    const refreshBulk = () => {
      if (!canEdit) return;
      const host = $('#workerBulkHost');
      if (!host) return;
      host.innerHTML = bulkActionBar({
        count: selected.size,
        noun: 'Trabalhador',
        actions: [
          { id: 'archive', label: 'Arquivar' },
          { id: 'restore', label: 'Reativar', tone: 'primary' },
        ],
      });
      host.querySelectorAll('[data-bulk-action]').forEach(
        (b) =>
          (b.onclick = async () => {
            if (!selected.size) return;
            const archived = b.dataset.bulkAction === 'archive';
            if (
              !confirm(
                `${archived ? 'Arquivar' : 'Reativar'} ${__pl(selected.size, 'trabalhador', 'trabalhadores')}?`,
              )
            )
              return;
            for (const id of selected) {
              const old = ws.find((x) => String(x.id) === String(id));
              if (old)
                await api('/records/worker/' + encodeURIComponent(id), {
                  method: 'PATCH',
                  json: { archived },
                });
            }
            toast(
              `${__pl(selected.size, 'trabalhador', 'trabalhadores')} ${archived ? 'arquivado(s)' : 'reativado(s)'}`,
            );
            renderWorkers();
          }),
      );
    };
    paint = () => {
      setUiFilter('workerQ', $('#workerQ').value);
      setUiFilter('workerArchive', $('#workerArchive').value);
      setUiFilter('workerType', $('#workerType').value);
      const q = normalizeSearch($('#workerQ').value),
        ar = $('#workerArchive').value,
        wt = $('#workerType').value;
      let xs = enriched.filter(
        (w) =>
          (ar === 'all' || (ar === 'archived' ? w.archived : !w.archived)) &&
          (!wt || w.workerType === wt) &&
          (!q || w._search.includes(q)),
      );
      syncVisibleSelection(
        selected,
        xs.map((x) => x.id),
      );
      xs = sortRows(xs, tableState, {
        worker: (x) => x.name || '',
        link: (x) => `${x.workerType || ''} ${x.company || ''}`,
        identity: (x) => ({ expired: 0, missing: 1, soon: 2, ok: 3 })[x._overall] ?? 9,
        nextFair: (x) => x._next?.eventStart || '9999-12-31',
      });
      lastRows = xs;
      const windowKey = JSON.stringify([
          q,
          ar,
          wt,
          tableState.sortKey,
          tableState.sortDir,
          (tableState.visible || []).join(','),
        ]),
        shown = renderWindow.slice(xs, windowKey);
      $('#workerTable').innerHTML = measureUi(
        'workers:table',
        () => workerListTable(shown, { esc, fmtDate, state: tableState, canEdit, selected }),
        { rows: shown.length, total: xs.length },
      );
      const windowHost = $('#workerWindow');
      if (windowHost) {
        windowHost.innerHTML = renderWindow.controlsHtml(xs.length, { label: 'trabalhadores' });
        renderWindow.bind(windowHost, xs.length, paint);
      }
      if (canEdit) bindBulkSelection($('#workerTable'), selected, { onChange: refreshBulk });
      refreshBulk();
      const table = $('#workerTable');
      table.onclick = (e) => {
        const edit = e.target.closest('[data-worker-edit]'),
          profile = e.target.closest('[data-worker-profile]');
        if (edit) return editWorker(edit.dataset.workerEdit);
        if (profile) return workerProfile(profile.dataset.workerProfile);
      };
    };
    paintOnInput($('#workerQ'), paint);
    $('#workerArchive').onchange = paint;
    $('#workerType').onchange = paint;
    if ($('#newWorker')) $('#newWorker').onclick = () => editWorker();
    refreshTools();
    paint();
  }
  async function editWorker(id = '') {
    const cfg = await getAppConfig().catch(() => null),
      internalCompany = cfg?.defaultInternalCompany || cfg?.companyName || 'Quality Impact LDA';
    const old = id
      ? (await api('/records/worker/' + encodeURIComponent(id))).item
      : { workerType: 'Interno', company: internalCompany, nationality: 'Portuguesa', archived: false };
    modal(`<div class="modal-head"><h3>${id ? 'Editar trabalhador' : 'Novo trabalhador'}</h3><button class="btn" data-close>Fechar</button></div><form id="workerForm" class="form">
      <label class="full">Nome<input id="wName" value="${esc(old.name || '')}" required></label>
      <label>Função${comboInputHtml({ id: 'wRole', category: 'roles', value: old.role || '', placeholder: 'Selecionar ou escrever função...', esc })}</label>
      <label>Vínculo<select id="wType"><option
        ${old.workerType === 'Interno' ? 'selected' : ''}>Interno</option><option
        ${old.workerType === 'Externo' ? 'selected' : ''}>Externo</option></select></label>
      <label>Empresa<input id="wCompany" value="${esc(old.company || internalCompany)}"></label>
      <label>Nacionalidade${comboInputHtml({ id: 'wNationality', category: 'nationalities', value: old.nationality || '', placeholder: 'Selecionar ou escrever nacionalidade...', esc })}</label>
      <label>Data nascimento<input id="wBirth" type="date" value="${esc(old.birthDate || '')}"></label>
      <label>Telefone<input id="wPhone" value="${esc(old.phone || '')}"></label>
      <label>Email<input id="wEmail" type="email" value="${esc(old.email || '')}"></label>
      <label>Estado<select id="wArchived"><option value="0" ${!old.archived ? 'selected' : ''}>Ativo</option><option value="1" ${old.archived ? 'selected' : ''}>Arquivado</option></select></label>
      <label>N.º CC<input id="wCc" value="${esc(old.ccNumber || '')}"></label><label>Validade CC<input id="wCcExp" type="date" value="${esc(old.ccExpiry || '')}"></label>
      <label>N.º Passaporte<input id="wPass"
        value="${esc(old.passportNumber || '')}"></label><label>Validade Passaporte<input id="wPassExp"
        type="date" value="${esc(old.passportExpiry || '')}"></label>
      <label class="full">Notas<textarea id="wNotes" rows="3">${esc(old.notes || '')}</textarea></label>
      <div class="modal-actions full"><button type="button" class="btn"
        data-close>Cancelar</button>${!id ? '<button class="btn" data-again="1">Guardar + novo</button>' : ''}<button
        class="btn primary">Guardar</button></div></form>`);
    bindComboFields($('#workerForm'));
    const syncCompany = () => {
      if ($('#wType').value === 'Interno') {
        $('#wCompany').value = internalCompany;
        $('#wCompany').readOnly = true;
      } else $('#wCompany').readOnly = false;
    };
    $('#wType').onchange = syncCompany;
    syncCompany();
    $('#workerForm').onsubmit = async (e) => {
      e.preventDefault();
      const again = e.submitter?.dataset.again === '1';
      const role = $('#wRole').value.trim(),
        nationality = $('#wNationality').value.trim();
      rememberDynamicValue('roles', role);
      rememberDynamicValue('nationalities', nationality);
      const data = {
        ...old,
        name: $('#wName').value.trim(),
        role,
        workerType: $('#wType').value,
        company: $('#wCompany').value.trim(),
        nationality,
        birthDate: $('#wBirth').value,
        phone: $('#wPhone').value.trim(),
        email: $('#wEmail').value.trim(),
        ccNumber: $('#wCc').value.trim(),
        ccExpiry: $('#wCcExp').value,
        passportNumber: $('#wPass').value.trim(),
        passportExpiry: $('#wPassExp').value,
        notes: $('#wNotes').value.trim(),
        archived: $('#wArchived').value === '1',
        archivedAt: $('#wArchived').value === '1' ? old.archivedAt || new Date().toISOString() : '',
      };
      if (id) await api('/records/worker/' + encodeURIComponent(id), { method: 'PATCH', json: data });
      else await api('/records/worker', { method: 'POST', json: data });
      closeModal();
      toast('Trabalhador guardado');
      if (again) return editWorker();
      if (getCurrent() === 'setup') return renderSetup();
      if (getCurrent() === 'team' && ctx.go) return ctx.go('team');
      renderWorkers();
    };
    guardFormSave($('#workerForm'), toast);
  }
  async function workerProfile(id) {
    const workspace = await api('/ui/workspace/workers/' + encodeURIComponent(id)),
      w = workspace.worker,
      files = workspace.files || [],
      team = workspace.team || [],
      fairs = workspace.fairs || [],
      travels = workspace.travels || [],
      docs = workspace.documents || [];
    rememberEntity('worker', id, w.name || 'Trabalhador', [w.role, w.company].filter(Boolean).join(' · '));
    const fmap = new Map(fairs.map((x) => [String(x.id), x])),
      assigned = team
        .map((t) => fmap.get(String(t.fairId)))
        .filter(Boolean)
        .sort((a, b) => String(a.eventStart || '').localeCompare(String(b.eventStart || '')));
    const trips = travels
      .filter((t) => (t.workerIds || [t.workerId]).map(String).includes(String(id)))
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    const cc = statusExpiry(w.ccExpiry, !!w.ccNumber),
      pp =
        w.passportNumber || w.passportExpiry
          ? statusExpiry(w.passportExpiry, !!w.passportNumber)
          : { key: 'muted', label: 'Não aplicável' };
    modal(`<div class="modal-head"><div>
      <h3>${esc(w.name || 'Trabalhador')} ${w.archived ? '<span class="tag warn">Arquivado</span>' : ''}</h3>
      <small>${esc(w.role || '')} · ${esc(w.workerType || 'Interno')} · ${esc(w.company || '')}${w.nationality ? ` · ${esc(w.nationality)}` : ''}</small>
      </div><div class="actions">${
        getUser()?.role !== 'viewer'
          ? `<button class="btn"
      id="workerArchiveToggleBtn">${w.archived ? '♻️ Reativar' : '🗄️ Arquivar'}</button><button
      class="btn primary" id="workerEditBtn">Editar ficha</button>`
          : ''
      }<button class="btn"
      data-close>Fechar</button></div></div>
      <div class="profile-grid"><div class="card"><h4>Identificação</h4><div class="info-line">
        <span>CC</span><b>${esc(w.ccNumber || '—')}</b><em class="${cc.key}">${cc.label}</em></div><div
        class="info-line"><span>Passaporte</span><b>${esc(w.passportNumber || '—')}</b><em
        class="${pp.key}">${pp.label}</em></div></div><div class="card"><h4>Contacto & Dados</h4><div
        class="info-line"><span>Telefone</span><b>${esc(w.phone || '—')}</b></div><div class="info-line">
        <span>Email</span><b>${esc(w.email || '—')}</b></div><div class="info-line">
        <span>Nacionalidade</span><b>${esc(w.nationality || '—')}</b></div></div></div>
      <div class="card" style="margin-top:10px"><div class="card-head"><h4>Ficheiros</h4><button class="btn"
        id="workerAddFile">+ Ficheiro</button></div>${
          files
            .map(
              (a) => `<div class="file-item"><div>
        <b>${esc(a.file_name)}</b><small>${esc(a.category || 'Documento')} · ${(a.size / 1024).toFixed(1)} KB</small>
        </div><button class="btn" data-profile-download="${esc(a.id)}">Download</button><button
        class="btn danger" data-profile-del="${esc(a.id)}">Arquivar</button>
        </div>`,
            )
            .join('') || '<div class="empty">Sem ficheiros.</div>'
        }</div>
      <div class="grid2" style="margin-top:10px"><div class="card"><h4>Feiras</h4>${
        assigned
          .map(
            (f) => `<div
        class="mini-row"><b>${esc(f.name)}</b><span>${fmtDate(f.eventStart)}</span>
        </div>`,
          )
          .join('') || '<div class="empty">Sem Feiras.</div>'
      }</div><div class="card"><h4>Viagens</h4>${
        trips
          .slice(0, 12)
          .map(
            (t) =>
              `<div class="mini-row"><b>${esc(t.type || 'Viagem')}</b><span>${fmtDate(t.date)} · ${esc(t.company || '')}</span></div>`,
          )
          .join('') || '<div class="empty">Sem viagens.</div>'
      }</div></div>
      <div class="card" style="margin-top:10px"><h4>Documentos adicionais</h4>${
        docs
          .map(
            (d) => `<div
        class="mini-row">
        <b>${esc(d.type || 'Documento')}</b><span>${fmtDate(d.expiry)} · ${statusExpiry(d.expiry, true).label}</span>
        </div>`,
          )
          .join('') || '<div class="empty">Sem documentos adicionais.</div>'
      }</div>`);
    $('#workerAddFile').onclick = () => {
      closeModal();
      uploadEntityFile('worker', id, { workerId: id });
    };
    if ($('#workerEditBtn'))
      $('#workerEditBtn').onclick = () => {
        closeModal();
        editWorker(id);
      };
    if ($('#workerArchiveToggleBtn'))
      $('#workerArchiveToggleBtn').onclick = async () => {
        const next = !w.archived;
        await api('/records/worker/' + encodeURIComponent(id), {
          method: 'PATCH',
          json: { ...w, archived: next, archivedAt: next ? new Date().toISOString() : '' },
        });
        closeModal();
        toast(next ? 'Trabalhador arquivado' : 'Trabalhador reativado');
        if (getCurrent() === 'workers') renderWorkers();
        else if (getCurrent() === 'team' && ctx.go) ctx.go('team');
      };
    $$('[data-profile-download]').forEach(
      (b) =>
        (b.onclick = () =>
          downloadAuth(`/attachments/${encodeURIComponent(b.dataset.profileDownload)}/download`)),
    );
    $$('[data-profile-del]').forEach(
      (b) =>
        (b.onclick = async () => {
          await api('/attachments/' + encodeURIComponent(b.dataset.profileDel), { method: 'DELETE' });
          closeModal();
          workerProfile(id);
        }),
    );
  }
  return { renderWorkers, editWorker, workerProfile };
}
