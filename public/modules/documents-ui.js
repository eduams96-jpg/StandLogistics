import { createRenderWindow } from './render-window.js';
import { measureUi } from './ui-performance.js';
import { normalizeSearch, withSearch } from './search-index.js';
import { __pl } from './fair-page/pl.js';
export function createDocumentsPage(ctx) {
  const {
    $,
    $$,
    loadUiModule,
    records,
    statusExpiry,
    unique,
    esc,
    uiFilter,
    setUiFilter,
    paintOnInput,
    toast,
    api,
    fmtDate,
    editWorker,
    uploadEntityFile,
    uploadAttachment,
    selectOptions,
    modal,
    closeModal,
    getUser,
  } = ctx;
  let lastScope = null;
  let lastOpts = {};
  async function promptQuickUpload(workerId, category = 'Documento') {
    const { uploadBinaryAttachment } = await import('./attachment-upload.js');
    modal(
      `<div class="modal-head"><h3>📎 Anexar documento (${esc(category)})</h3><button class="btn" data-close>Fechar</button></div>` +
        `<form id="docQuickUploadForm" class="form"><label class="full">Ficheiro (PDF, Imagem)` +
        `<input id="docQuickFile" type="file" required></label>` +
        `<div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button>` +
        `<button class="btn primary">Carregar</button></div></form>`,
    );
    $('#docQuickUploadForm').onsubmit = async (e) => {
      e.preventDefault();
      const file = $('#docQuickFile')?.files?.[0];
      if (!file) return toast('Seleciona um ficheiro.');
      if (file.size > 25 * 1024 * 1024) return toast('Máximo 25 MB');
      const token = ctx.getToken?.() || localStorage.getItem('slLiteToken') || '';
      await uploadBinaryAttachment(
        file,
        { entityType: 'worker', entityId: workerId, workerId, category },
        token ? { token } : {},
      );
      closeModal();
      toast('Ficheiro anexado');
      renderDocuments(lastScope, lastOpts);
    };
  }
  async function renderDocuments(scope = null, opts = {}) {
    lastScope = scope;
    lastOpts = opts || {};
    const hostEl = opts?.host || $('#view');
    const embedded = Boolean(opts?.embedded && opts?.host);
    const opt = scope?.signal ? { signal: scope.signal } : {},
      [
        { bulkActionBar, syncVisibleSelection, bindBulkSelection },
        { loadTableState, tableToolsHtml, bindTableTools, sortRows },
        { DOCUMENT_COLUMNS, documentTable },
        workspace,
      ] = await Promise.all([
        loadUiModule('bulkTable'),
        loadUiModule('tableTools'),
        loadUiModule('logisticsTables'),
        api('/ui/workspace/documents', opt),
      ]);
    if (scope && !scope.active()) return;
    const { workers: ws = [], documents: docs = [], attachments: atts = [] } = workspace,
      canEdit = getUser()?.role !== 'viewer',
      selected = new Set();
    const byWorkerAtts = new Map(),
      byEntityAtts = new Map();
    for (const a of atts) {
      const wid = String(a.worker_id || (a.entity_type === 'worker' ? a.entity_id : '') || '');
      if (wid) {
        if (!byWorkerAtts.has(wid)) byWorkerAtts.set(wid, []);
        byWorkerAtts.get(wid).push(a);
      }
      const eid = `${a.entity_type}:${a.entity_id}`;
      if (!byEntityAtts.has(eid)) byEntityAtts.set(eid, []);
      byEntityAtts.get(eid).push(a);
    }
    const matchWorkerUpload = (wid, docType) => {
      const list = byWorkerAtts.get(String(wid)) || [];
      if (!list.length) return null;
      const t = String(docType || '').toLowerCase();
      const hit = list.find((a) => {
        const txt = `${a.category || ''} ${a.file_name || ''}`.toLowerCase();
        return t === 'cc'
          ? /cc|cartao|cartão|cidadao|cidadão|id|identifica/.test(txt)
          : t === 'passaporte'
            ? /pass|passaporte/.test(txt)
            : txt.includes(t);
      });
      return hit || list[0];
    };
    const active = ws.filter((w) => !w.archived),
      workerMap = new Map(ws.map((w) => [String(w.id), w])),
      rows = [];
    for (const w of active) {
      const ccAtt = matchWorkerUpload(w.id, 'CC'),
        ppAtt = matchWorkerUpload(w.id, 'Passaporte');
      rows.push({
        id: `cc:${w.id}`,
        workerId: w.id,
        worker: w.name,
        type: 'CC',
        number: w.ccNumber || '',
        expiry: w.ccExpiry || '',
        virtual: true,
        hasUpload: !!ccAtt,
        uploadLabel: ccAtt?.file_name || '',
        status: statusExpiry(w.ccExpiry, !!w.ccNumber),
      });
      if (w.passportNumber || w.passportExpiry || ppAtt) {
        rows.push({
          id: `pass:${w.id}`,
          workerId: w.id,
          worker: w.name,
          type: 'Passaporte',
          number: w.passportNumber || '',
          expiry: w.passportExpiry || '',
          virtual: true,
          hasUpload: !!ppAtt,
          uploadLabel: ppAtt?.file_name || '',
          status: statusExpiry(w.passportExpiry, !!w.passportNumber),
        });
      }
    }
    for (const d of docs) {
      const w = workerMap.get(String(d.workerId));
      if (!w || w.archived) continue;
      const docAtt = (byEntityAtts.get(`document:${d.id}`) || [])[0] || matchWorkerUpload(w.id, d.type);
      const hasUpload = !!(docAtt || String(d.file || '').trim());
      rows.push({
        ...d,
        worker: w.name,
        status: statusExpiry(d.expiry, true),
        virtual: false,
        hasUpload,
        uploadLabel: docAtt?.file_name || d.file || '',
      });
    }
    for (const r of rows) withSearch(r, r.worker, r.type, r.number, r.uploadLabel);
    const noUploadCount = rows.filter((x) => !x.hasUpload).length;
    const counts = {
        ok: rows.filter((x) => x.status.key === 'ok').length,
        soon: rows.filter((x) => x.status.key === 'soon').length,
        expired: rows.filter((x) => x.status.key === 'expired').length,
        missing: rows.filter((x) => x.status.key === 'missing').length,
      },
      tableState = loadTableState('documents', DOCUMENT_COLUMNS, { sortKey: 'expiry', sortDir: 'asc' }),
      renderWindow = createRenderWindow({
        size: 100,
        step: 100,
        perfLabel: 'documents:table',
        minSize: 60,
        maxSize: 180,
      });
    let lastRows = [];
    const headerHtml = embedded
      ? `<div class="dcm-embedded-bar"><div><b>Documentação & Validades</b> <small>Identificação, validades e ficheiros anexados dos trabalhadores.</small></div>${
          canEdit ? '<button class="btn primary" id="newDoc">+ Documento</button>' : ''
        }</div>`
      : `<div class="page-head"><div><h3>Documentação</h3>
        <p>Controlo transversal de identificação, validades e ficheiros anexados dos trabalhadores.</p>
        </div>${canEdit ? '<button class="btn primary" id="newDoc">+ Documento</button>' : ''}</div>`;
    hostEl.innerHTML = `${headerHtml}
      <div class="kpis dcm-kpis" id="docKpis">
        <button type="button" class="kpi fairs-kpi-btn kpi-course" data-doc-kpi="ok"><span>Em dia</span><b>${counts.ok}</b></button>
        <button type="button" class="kpi fairs-kpi-btn kpi-prep" data-doc-kpi="soon"><span>A caducar ≤30d</span><b class="${counts.soon ? 'warn' : ''}">${counts.soon}</b></button>
        <button type="button" class="kpi fairs-kpi-btn kpi-closed" data-doc-kpi="expired"><span>Caducados</span><b class="${counts.expired ? 'bad' : ''}">${counts.expired}</b></button>
        <button type="button" class="kpi fairs-kpi-btn kpi-active" data-doc-kpi="missing"><span>Dados em falta</span><b>${counts.missing}</b></button>
        <button type="button" class="kpi fairs-kpi-btn kpi-prep" data-doc-kpi="no_upload">
          <span class="${noUploadCount ? 'bad' : ''}">⚠️ Sem ficheiro</span>
          <b class="${noUploadCount ? 'bad' : 'good'}">${noUploadCount}</b><small>Sem upload anexado</small>
        </button>
      </div>
      ${
        noUploadCount
          ? `<div class="issue warning ux-row-between dcm-upload-warning">
        <span>⚠️ <b>Atenção:</b> Existem <b>${__pl(noUploadCount, 'registo', 'registos')} de documentação sem upload de ` +
            `ficheiro</b> associado. Usa o botão <b>📎 Upload</b> na linha correspondente para anexar o comprovativo digital.</span>` +
            `<button
        type="button" class="btn" id="docFilterNoUpload">Ver sem ficheiro (${noUploadCount})</button>
        </div>`
          : ''
      }
      <div class="toolbar"><input id="docQ" placeholder="Pesquisar trabalhador/documento..."><select
        id="docStatus"><option value="">Todos os estados</option><option
        value="no_upload">⚠️ Sem upload de ficheiro (${noUploadCount})</option><option
        value="has_upload">📎 Com ficheiro anexado</option><option value="ok">Em dia</option><option
        value="soon">A caducar</option><option value="expired">Caducado</option><option
        value="missing">Em falta</option></select><select id="docType"><option
        value="">Todos os tipos</option>${unique(rows.map((x) => x.type))
          .sort()
          .map((x) => `<option>${esc(x)}</option>`)
          .join('')}</select><button type="button" class="btn" id="docClear">Limpar</button></div>
          <div id="docTableTools"></div>${canEdit ? '<div id="docBulkHost"></div>' : ''}
          <div class="table" id="docTable"></div><div id="docWindow"></div>`;
    $('#docQ').value = uiFilter('docQ', '');
    $('#docStatus').value = uiFilter('docStatus', '');
    $('#docType').value = uiFilter('docType', '');
    if ($('#docFilterNoUpload'))
      $('#docFilterNoUpload').onclick = () => {
        $('#docStatus').value = $('#docStatus').value === 'no_upload' ? '' : 'no_upload';
        paint();
      };
    const filters = () => ({ q: $('#docQ').value, status: $('#docStatus').value, type: $('#docType').value }),
      setFilters = (f) => {
        $('#docQ').value = f.q || '';
        $('#docStatus').value = f.status || '';
        $('#docType').value = f.type || '';
      };
    let paint = () => {};
    const refreshTools = () => {
      const host = $('#docTableTools');
      if (!host) return;
      host.innerHTML = tableToolsHtml({
        tableKey: 'documents',
        columns: DOCUMENT_COLUMNS,
        state: tableState,
      });
      bindTableTools(host, {
        tableKey: 'documents',
        columns: DOCUMENT_COLUMNS,
        state: tableState,
        getFilters: filters,
        setFilters,
        exportRoot: '#docTable',
        exportHtml: () => documentTable(lastRows, { esc, fmtDate, state: tableState, canEdit, selected }),
        exportName: 'stand-logistics-documentacao',
        onExport: (r) => toast(`${__pl(r.count, 'Documento exportado', 'Documentos exportados')}`),
        onChange: () => {
          paint();
          refreshTools();
        },
      });
    };
    const refreshBulk = () => {
      if (!canEdit) return;
      const host = $('#docBulkHost');
      if (!host) return;
      host.innerHTML = bulkActionBar({
        count: selected.size,
        noun: 'Documento',
        actions: [{ id: 'delete', label: 'Eliminar', tone: 'danger' }],
      });
      host.querySelector('[data-bulk-action="delete"]')?.addEventListener('click', async () => {
        if (!selected.size || !confirm(`Eliminar ${__pl(selected.size, 'documento', 'documentos')}?`)) return;
        for (const id of [...selected])
          await api('/records/document/' + encodeURIComponent(id), { method: 'DELETE' });
        toast(`${__pl(selected.size, 'documento eliminado', 'documentos eliminados')}`);
        renderDocuments(lastScope, lastOpts);
      });
    };
    paint = () => {
      const q = normalizeSearch($('#docQ').value),
        st = $('#docStatus').value,
        tp = $('#docType').value;
      setUiFilter('docQ', $('#docQ').value);
      setUiFilter('docStatus', st);
      setUiFilter('docType', tp);
      $$('#docKpis [data-doc-kpi]').forEach((b) => b.classList.toggle('active', b.dataset.docKpi === st));
      let xs = rows.filter(
        (r) =>
          (!st ||
            (st === 'no_upload' ? !r.hasUpload : st === 'has_upload' ? r.hasUpload : r.status.key === st)) &&
          (!tp || r.type === tp) &&
          (!q || r._search.includes(q)),
      );
      syncVisibleSelection(
        selected,
        xs.filter((x) => !x.virtual).map((x) => x.id),
      );
      xs = sortRows(xs, tableState, {
        worker: (x) => x.worker,
        type: (x) => x.type,
        expiry: (x) => x.expiry || '9999-12-31',
        status: (x) => ({ expired: 0, soon: 1, missing: 2, ok: 3 })[x.status.key] ?? 9,
      });
      lastRows = xs;
      const windowKey = JSON.stringify([
          q,
          st,
          tp,
          tableState.sortKey,
          tableState.sortDir,
          (tableState.visible || []).join(','),
        ]),
        shown = renderWindow.slice(xs, windowKey);
      $('#docTable').innerHTML = measureUi(
        'documents:table',
        () => documentTable(shown, { esc, fmtDate, state: tableState, canEdit, selected }),
        { rows: shown.length, total: xs.length },
      );
      const windowHost = $('#docWindow');
      if (windowHost) {
        windowHost.innerHTML = renderWindow.controlsHtml(xs.length, { label: 'documentos' });
        renderWindow.bind(windowHost, xs.length, paint);
      }
      if (canEdit) bindBulkSelection($('#docTable'), selected, { onChange: refreshBulk });
      refreshBulk();
      const table = $('#docTable');
      table.onclick = async (e) => {
        const up = e.target.closest('[data-doc-upload]'),
          worker = e.target.closest('[data-doc-worker]'),
          edit = e.target.closest('[data-doc-edit]'),
          del = e.target.closest('[data-doc-del]');
        if (up)
          return uploadEntityFile
            ? uploadEntityFile('worker', up.dataset.docUpload, {
                workerId: up.dataset.docUpload,
                category: up.dataset.docCat || 'Documento',
              })
            : promptQuickUpload(up.dataset.docUpload, up.dataset.docCat || 'Documento');
        if (worker) return editWorker(worker.dataset.docWorker);
        if (edit) return editDocument(edit.dataset.docEdit, active);
        if (del && confirm('Eliminar este documento?')) {
          await api('/records/document/' + encodeURIComponent(del.dataset.docDel), { method: 'DELETE' });
          renderDocuments(lastScope, lastOpts);
        }
      };
    };
    paintOnInput($('#docQ'), paint);
    $('#docStatus').onchange = paint;
    $('#docType').onchange = paint;
    if ($('#docClear'))
      $('#docClear').onclick = () => {
        setFilters({ q: '', status: '', type: '' });
        paint();
      };
    $$('#docKpis [data-doc-kpi]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.docKpi || '';
        $('#docStatus').value = $('#docStatus').value === k ? '' : k;
        paint();
      };
    });
    if ($('#newDoc')) $('#newDoc').onclick = () => editDocument('', active);
    refreshTools();
    paint();
  }
  async function editDocument(id = '', workers = []) {
    if (!workers.length) workers = (await records('worker', { archived: 'all' })).filter((w) => !w.archived);
    const old = id ? (await api('/records/document/' + encodeURIComponent(id))).item : {};
    modal(
      `<div class="modal-head"><h3>${id ? 'Editar documento' : 'Novo documento'}</h3><button class="btn"
        data-close>Fechar</button></div><form id="docForm" class="form"><label
        class="full">Trabalhador<select id="dWorker"
        required>${selectOptions(workers, old.workerId, (x) => x.name)}</select></label><label>Tipo<input
        id="dType" value="${esc(old.type || '')}" required
        placeholder="ex.: Cartão Europeu, A1, Seguro..."></label><label>Validade<input id="dExpiry"
        type="date" value="${esc(old.expiry || '')}"></label><label>Estado<input id="dState"
        value="${esc(old.state || 'Completo')}"></label><label>Referência / Ficheiro<input id="dFile"
        value="${esc(old.file || '')}"></label><label
        class="full">📎 Anexar Ficheiro / Comprovativo (PDF, Imagem)<input id="dUploadFile"
        type="file"><small>Opcional · até 25 MB. O ficheiro fica anexado automaticamente a este documento e ao trabalhador.</small></label>${
          !old.file
            ? `<div
        class="full issue warning ux-row-between dcm-file-warning">
        <span>⚠️ Este documento ainda não tem referência/upload de ficheiro associado. Seleciona o ficheiro acima antes de guardar.</span>${
          id && old.workerId
            ? `<button
        type="button" class="btn"
        id="docModalUploadBtn">📎 Fazer Upload Separado</button>`
            : ''
        }</div>`
            : ''
        }<div
        class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button
        class="btn primary">Guardar</button></div></form>`,
    );
    if ($('#docModalUploadBtn'))
      $('#docModalUploadBtn').onclick = () => {
        closeModal();
        if (uploadEntityFile)
          uploadEntityFile('worker', old.workerId, {
            workerId: old.workerId,
            category: old.type || 'Documento',
          });
        else promptQuickUpload(old.workerId, old.type || 'Documento');
      };
    $('#docForm').onsubmit = async (e) => {
      e.preventDefault();
      const upFile = $('#dUploadFile')?.files?.[0];
      if (upFile && upFile.size > 25 * 1024 * 1024) return toast('Máximo 25 MB');
      const data = {
        ...old,
        workerId: $('#dWorker').value,
        type: $('#dType').value.trim(),
        expiry: $('#dExpiry').value,
        state: $('#dState').value.trim(),
        file: $('#dFile').value.trim() || (upFile ? upFile.name : ''),
      };
      const res = id
        ? await api('/records/document/' + encodeURIComponent(id), { method: 'PATCH', json: data })
        : await api('/records/document', { method: 'POST', json: data });
      const savedDoc = res?.item || data;
      if (upFile) {
        if (uploadAttachment) {
          await uploadAttachment(upFile, {
            entityType: 'document',
            entityId: savedDoc.id || id,
            workerId: data.workerId,
            category: data.type || 'Documento',
          });
        } else {
          const { uploadBinaryAttachment } = await import('./attachment-upload.js');
          const token = ctx.getToken?.() || localStorage.getItem('slLiteToken') || '';
          await uploadBinaryAttachment(
            upFile,
            {
              entityType: 'document',
              entityId: savedDoc.id || id,
              workerId: data.workerId,
              category: data.type || 'Documento',
            },
            token ? { token } : {},
          );
        }
      }
      closeModal();
      toast(upFile ? 'Documento e ficheiro guardados' : 'Documento guardado');
      renderDocuments(lastScope, lastOpts);
    };
  }
  return { renderDocuments, editDocument };
}
