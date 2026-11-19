import { createRenderWindow } from './render-window.js';
import { withSearch, searchMatch } from './search-index.js';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
export function createDataToolsPage(ctx) {
  const {
    $,
    $$,
    api,
    records,
    fairActive,
    euro,
    fmtDate,
    esc,
    paintOnInput,
    toast,
    bytes,
    unique,
    getAppConfig,
    statusExpiry,
    downloadAuth,
    file64,
    uploadAttachment,
    refreshDataSection,
    modal,
    closeModal,
    selectOptions,
  } = ctx;
  let migrationPkg = null;
  async function renderMigration(scope) {
    migrationPkg = null;
    scope?.onCleanup?.(() => {
      migrationPkg = null;
    });
    const runs = await api('/migration/runs');
    $('#view').innerHTML =
      `<div class="page-head"><div><h3>Migração v0.20.65 → Lite</h3><p>Ensaio, importação e auditoria automática antes de começares a depender da nova base.</p></div></div>
    <div class="migration-drop"><input id="migFile" type="file" accept=".json"><p
      id="migStatus">Nenhum ficheiro selecionado.</p><div class="actions" style="justify-content:center">
      <button class="btn" id="migPreview" disabled>1 · Pré-visualizar</button><button class="btn primary"
      id="migImport" disabled>2 · Importar + Auditar</button><button class="btn" id="migAudit"
      disabled>Auditar novamente</button></div>
      <small>Antes da importação é criado um backup automático. Depois é comparado ID a ID, valores financeiros, ficheiros e integridade.</small>
      </div>
    <div id="migResult"></div>
    <div class="card" style="margin-top:10px">
      <h4>Últimas migrações</h4>${
        runs.items.length
          ? runs.items
              .map(
                (r) => `<div class="file-item"><div>
      <b>${esc(r.source_version || '')}</b><small>${esc(r.created_at)} · ${esc(r.status)}</small></div>
      <span>${Object.values(r.counts || {}).reduce((a, b) => a + Number(b || 0), 0)} registos</span>
      </div>`,
              )
              .join('')
          : '<div class="empty">Nenhuma migração executada.</div>'
      }</div>`;
    const drawAudit = (r) => {
      const typeRows = Object.entries(r.types || {});
      $('#migResult').innerHTML +=
        `<section class="card migration-audit ${r.ok ? 'audit-ok' : 'audit-bad'}" style="margin-top:10px"><div
          class="card-head"><div><h4>Auditoria pós-migração</h4><small>${esc(r.sourceVersion || '')}</small>
          </div><span class="health-badge">${r.ok ? 'VALIDADA' : 'ATENÇÃO'}</span></div>
      <div class="kpis kpis4"><div class="kpi"><span>IDs em falta</span><b
        class="${r.missing?.length ? 'bad' : 'good'}">${r.missing?.length || 0}</b></div><div class="kpi">
        <span>Registos diferentes</span><b
        class="${r.mismatched?.length ? 'bad' : 'good'}">${r.mismatched?.length || 0}</b></div><div
        class="kpi"><span>Ficheiros em falta</span><b
        class="${r.files?.missingBinary?.length || r.files?.missingManifest?.length ? 'bad' : 'good'}">${(r.files?.missingBinary?.length || 0) + (r.files?.missingManifest?.length || 0)}</b>
        </div><div class="kpi"><span>Problemas integridade</span><b
        class="${r.diagnostics?.issues?.length ? 'bad' : 'good'}">${r.diagnostics?.issues?.length || 0}</b>
        </div></div>
      <div class="migration-compare"><div><h5>Entidades</h5>${typeRows
        .map(
          ([k, v]) => `<div
        class="compare-line">
        <span>${esc(k)}</span><b>${v.matched}/${v.expected}</b><small>${v.missing || v.mismatched ? `${v.missing} em falta · ${v.mismatched} diferentes` : 'OK'}</small>
        </div>`,
        )
        .join('')}</div>
      <div><h5>Financeiro</h5>${Object.entries(r.finance?.source || {})
        .map(
          ([k, v]) =>
            `<div class="compare-line"><span>${esc(k)}</span><b>${euro(v)}</b><small>Destino ${euro(r.finance?.target?.[k] || 0)} · diferença ${euro(r.finance?.difference?.[k] || 0)}</small></div>`,
        )
        .join('')}<h5 style="margin-top:12px">Ficheiros</h5><div class="compare-line">
          <span>Binários no pacote</span><b>${r.files?.expectedBinary || 0}</b><small>${r.files?.missingBinary?.length || 0} em falta</small>
          </div><div class="compare-line">
          <span>Manifesto</span><b>${r.files?.manifestCount || 0}</b><small>${r.files?.missingManifest?.length || 0} não reconciliados</small>
          </div></div></div>
      ${
        r.missing?.length
          ? `<div class="health-list bad"><b>IDs em falta</b>${r.missing
              .slice(0, 12)
              .map((x) => `<span>${esc(x.type)} · ${esc(x.label || x.id)}</span>`)
              .join('')}</div>`
          : ''
      }
      ${
        r.mismatched?.length
          ? `<div class="health-list bad"><b>Registos com conteúdo diferente</b>${r.mismatched
              .slice(0, 12)
              .map((x) => `<span>${esc(x.type)} · ${esc(x.label || x.id)}</span>`)
              .join('')}</div>`
          : ''
      }
      ${
        r.diagnostics?.warnings?.length
          ? `<div class="health-list warn"><b>${__pl(r.diagnostics.warnings.length, 'aviso', 'avisos')}</b>${r.diagnostics.warnings
              .slice(0, 8)
              .map((x) => `<span>${esc(x.message)}</span>`)
              .join('')}</div>`
          : ''
      }
    </section>`;
    };
    $('#migFile').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        migrationPkg = JSON.parse(await f.text());
        $('#migStatus').textContent = `${f.name} · ${Math.round(f.size / 1024)} KB`;
        $('#migPreview').disabled = false;
        $('#migImport').disabled = true;
        $('#migAudit').disabled = true;
        $('#migResult').innerHTML = '';
      } catch (err) {
        toast('JSON inválido');
      }
    };
    $('#migPreview').onclick = async () => {
      try {
        const r = await api('/migration/preview', { method: 'POST', json: migrationPkg });
        $('#migResult').innerHTML =
          `<div class="card" style="margin-top:10px"><h4>Preview</h4><div class="kpis"><div class="kpi">
            <span>Total</span><b>${r.total}</b></div><div class="kpi"><span>Erros origem</span><b
            class="${r.integrity?.errors ? 'bad' : 'good'}">${r.integrity?.errors || 0}</b></div><div
            class="kpi"><span>Avisos origem</span><b>${r.integrity?.warnings || 0}</b></div><div class="kpi">
            <span>Ficheiros físicos</span><b>${r.binaryFiles || 0}</b><small>+ ${r.fileManifestCount || 0} manifesto</small>
            </div></div></div>`;
        $('#migImport').disabled = !r.ok;
        $('#migAudit').disabled = false;
        if (r.ok) toast('Pacote pronto para ensaio/importação');
      } catch (e) {
        toast(e.message);
      }
    };
    $('#migImport').onclick = async () => {
      if (!confirm('Importar e auditar este pacote? É criado um backup antes e outro depois.')) return;
      $('#migImport').disabled = true;
      try {
        const r = await api('/migration/import', { method: 'POST', json: migrationPkg });
        toast(r.audit?.ok ? 'Migração validada' : 'Migração concluída com pontos a rever');
        $('#migResult').innerHTML += `<div class="card ${r.audit?.ok ? 'good' : 'bad'}"
            style="margin-top:10px">Importação concluída: ${Object.values(r.imported || {}).reduce((a, b) => a + Number(b || 0), 0)} registos processados.</div>`;
        if (r.audit) drawAudit(r.audit);
      } catch (e) {
        toast(e.message);
      } finally {
        $('#migImport').disabled = false;
      }
    };
    $('#migAudit').onclick = async () => {
      try {
        const r = await api('/migration/audit', { method: 'POST', json: migrationPkg });
        drawAudit(r);
        toast(r.ok ? 'Auditoria validada' : 'Há diferenças para rever');
      } catch (e) {
        toast(e.message);
      }
    };
  }
  async function downloadBundle(payload, name = 'stand-logistics-ficheiros.zip') {
    try {
      const r = await api('/attachments/bundle-ticket', { method: 'POST', json: { ...payload, name } }),
        a = document.createElement('a');
      a.href = `/api/attachments/bundle-download?ticket=${encodeURIComponent(r.ticket)}`;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast('Download preparado');
    } catch (e) {
      toast(e.message === 'no_files' ? 'Não existem ficheiros para exportar.' : 'Erro ao preparar ZIP');
    }
  }
  function workerHasRequiredDoc(w, type, docIndex) {
    const n = String(type || '').toLowerCase();
    if (n === 'cc ou passaporte') return !!(w.ccNumber || w.passportNumber);
    if (n.includes('cartão') || n === 'cc') return !!w.ccNumber;
    if (n.includes('passaporte')) return !!w.passportNumber;
    return docIndex.has(`${String(w.id)}|${n}`);
  }
  async function renderFiles() {
    const [r, fairs, projects, workers, suppliers, team, docs, rules, cfg] = await Promise.all([
        api('/attachments'),
        records('fair', { archived: 'all' }),
        records('project', { archived: 'all' }),
        records('worker', { archived: 'all' }),
        records('supplier', { archived: 'all' }),
        records('fair_team', { archived: 'all' }),
        records('document', { archived: 'all' }),
        records('fair_doc_rule', { archived: 'all' }),
        getAppConfig().catch(() => null),
      ]),
      items = r.items;
    const fm = new Map(fairs.map((x) => [String(x.id), x])),
      pm = new Map(projects.map((x) => [String(x.id), x])),
      wm = new Map(workers.map((x) => [String(x.id), x])),
      sm = new Map(suppliers.map((x) => [String(x.id), x])),
      docIndex = new Set(
        docs
          .filter((d) => statusExpiry(d.expiry, true).key !== 'expired')
          .map((d) => `${String(d.workerId)}|${String(d.type || '').toLowerCase()}`),
      ),
      categories = unique([
        ...(cfg?.fileCategories || []),
        ...items.map((x) => x.category),
        'Geral',
        'Proposta',
        'Fatura',
        'Credencial',
        'Reserva',
        'Transporte',
        'Hotel',
        'Viagem',
        'Documento da Feira',
      ]).sort();
    const entityLabel = (a) => {
      if (a.entity_type === 'fair') return fm.get(String(a.entity_id))?.name || 'Feira';
      if (a.entity_type === 'project') return pm.get(String(a.entity_id))?.projectName || 'Projeto';
      if (a.entity_type === 'worker') return wm.get(String(a.entity_id))?.name || 'Trabalhador';
      if (a.entity_type === 'supplier') return sm.get(String(a.entity_id))?.name || 'Fornecedor';
      return `${a.entity_type} · ${a.entity_id}`;
    };
    const activeFairs = fairs
        .filter(fairActive)
        .sort((a, b) => String(a.eventStart || '').localeCompare(String(b.eventStart || ''))),
      indexedItems = items.map((a) =>
        withSearch({ ...a, _entityLabel: entityLabel(a) }, a.file_name, a.category, entityLabel(a)),
      ),
      selected = new Set(),
      renderWindow = createRenderWindow({ size: 100, step: 100, perfLabel: 'files:table' });
    let lastRows = [];
    $('#view').innerHTML = `<div class="page-head"><div><h3>Central de Ficheiros</h3>
        <p>Documentos físicos por Feira, Projeto, Trabalhador e Fornecedor — pesquisáveis e exportáveis.</p>
        </div><div class="actions"><button class="btn" id="fileCategories">Categorias</button><button
        class="btn" id="fileRules">Documentos obrigatórios</button><button class="btn primary"
        id="uploadBtn">+ Ficheiro</button></div></div>
    <div class="kpis kpis4"><div class="kpi"><span>Ficheiros</span><b>${items.length}</b></div><div
      class="kpi"><span>Espaço</span><b>${bytes(items.reduce((n, x) => n + Number(x.size || 0), 0))}</b>
      </div><div class="kpi"><span>Categorias</span><b>${unique(items.map((x) => x.category)).length}</b>
      </div><div class="kpi">
      <span>Feiras com ficheiros</span><b>${unique(items.map((x) => x.fair_id).filter(Boolean)).length}</b>
      </div></div>
    <div class="file-toolbar"><input id="fileQ" placeholder="Pesquisar nome, categoria, entidade..."><select
      id="fileFair"><option value="">Todas as Feiras</option>${fairs
        .map(
          (f) => `<option
      value="${esc(f.id)}">${esc(f.name)}</option>`,
        )
        .join('')}</select><select id="fileEntity"><option
      value="">Todas as entidades</option>${[
        'fair',
        'project',
        'worker',
        'supplier',
        'document',
        'travel',
        'cost',
        'invoice',
        'other',
      ]
        .map(
          (x) => `<option
      value="${x}">${x}</option>`,
        )
        .join('')}</select><select id="fileCat"><option
      value="">Todas as categorias</option>${categories.map((x) => `<option>${esc(x)}</option>`).join('')}</select>
      <button class="btn" id="fileZipSelected">ZIP selecionados</button><button class="btn"
      id="fileZipFair">ZIP da Feira</button></div>
    <div id="fileCoverage"></div>
    <div id="fileDrop" class="file-center-drop"><b>Arrasta ficheiros para aqui</b><span>Com uma Feira selecionada, ficam automaticamente ligados a essa Feira.</span></div>
    <div class="file-center-list"><div class="file-center-head"><label><input id="fileSelectAll"
      type="checkbox"> Todos visíveis</label><span>Ficheiro</span><span>Ligação</span><span>Categoria</span><span>Tamanho</span><span>Ações</span>
      </div><div id="fileRows"></div></div>`;
    const paintCoverage = () => {
      const fid = $('#fileFair').value,
        host = $('#fileCoverage');
      if (!fid) {
        host.innerHTML = '';
        return;
      }
      const f = fm.get(fid),
        assigned = team
          .filter((x) => String(x.fairId) === fid)
          .map((x) => wm.get(String(x.workerId)))
          .filter(Boolean),
        rule = rules.find((x) => String(x.fairId) === fid),
        required = rule?.types?.length ? rule.types : ['CC ou Passaporte'],
        missing = [];
      for (const w of assigned)
        for (const type of required) if (!workerHasRequiredDoc(w, type, docIndex)) missing.push({ w, type });
      host.innerHTML = `<section class="card file-coverage"><div class="card-head"><div>
        <h4>Cobertura documental · ${esc(f?.name || 'Feira')}</h4>
        <small>${__pl(assigned.length, 'pessoa', 'pessoas')} · ${__pl(required.length, 'requisito', 'requisitos')}</small>
        </div><span class="health-badge">${missing.length ? `${missing.length} em falta` : 'Tudo OK'}</span>
        </div><div
        class="coverage-requirements">${required.map((x) => `<span>${esc(x)}</span>`).join('')}</div>${
          missing.length
            ? `<div class="coverage-missing">${missing
                .slice(0, 20)
                .map((x) => `<span><b>${esc(x.w.name)}</b> · ${esc(x.type)}</span>`)
                .join('')}</div>`
            : '<div class="health-list good"><b>Equipa documentalmente coberta para estes requisitos.</b></div>'
        }</section>`;
    };
    const paint = () => {
      const q = $('#fileQ').value,
        fid = $('#fileFair').value,
        entity = $('#fileEntity').value,
        cat = $('#fileCat').value,
        key = `${q}|${fid}|${entity}|${cat}`,
        xs = indexedItems.filter(
          (a) =>
            (!fid ||
              String(a.fair_id || '') === fid ||
              (a.entity_type === 'fair' && String(a.entity_id) === fid) ||
              (a.entity_type === 'project' && String(pm.get(String(a.entity_id))?.fairId || '') === fid)) &&
            (!entity || a.entity_type === entity) &&
            (!cat || String(a.category || '') === cat) &&
            searchMatch(a, q),
        );
      lastRows = xs;
      const shown = renderWindow.slice(xs, key),
        host = $('#fileRows');
      host.innerHTML =
        (shown
          .map(
            (a) =>
              `<div class="file-center-row"><label><input type="checkbox" data-file-check value="${esc(a.id)}"
                ${selected.has(String(a.id)) ? 'checked' : ''}></label><span><b>${esc(a.file_name)}</b><small>${fmtDate(a.created_at)} · ${esc(
                  String(a.mime_type || '')
                    .split('/')
                    .pop(),
                )}</small></span><span><b>${esc(a._entityLabel)}</b><small>${esc(a.entity_type)}</small></span><span><span
                class="tag">${esc(a.category || 'Geral')}</span></span><span>${bytes(a.size)}</span><span
                class="actions"><button class="btn" data-file-open="${esc(a.id)}">Download</button><button
                class="btn danger" data-file-del="${esc(a.id)}">Arquivar</button></span></div>`,
          )
          .join('') || '<div class="empty">Sem ficheiros com estes filtros.</div>') +
        renderWindow.controlsHtml(xs.length, { label: 'ficheiros' });
      renderWindow.bind(host, xs.length, paint);
      const all = $('#fileSelectAll');
      if (all) {
        const selectedVisible = xs.filter((x) => selected.has(String(x.id))).length;
        all.checked = !!xs.length && selectedVisible === xs.length;
        all.indeterminate = selectedVisible > 0 && selectedVisible < xs.length;
      }
      paintCoverage();
    };
    const fileRows = $('#fileRows');
    fileRows.addEventListener('change', (e) => {
      const c = e.target.closest('[data-file-check]');
      if (!c) return;
      const id = String(c.value);
      if (c.checked) selected.add(id);
      else selected.delete(id);
      const all = $('#fileSelectAll'),
        selectedVisible = lastRows.filter((x) => selected.has(String(x.id))).length;
      if (all) {
        all.checked = !!lastRows.length && selectedVisible === lastRows.length;
        all.indeterminate = selectedVisible > 0 && selectedVisible < lastRows.length;
      }
    });
    fileRows.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-file-open],[data-file-del]');
      if (!b) return;
      if (b.dataset.fileOpen)
        return downloadAuth(`/attachments/${encodeURIComponent(b.dataset.fileOpen)}/download`);
      if (b.dataset.fileDel && confirm('Arquivar este ficheiro?')) {
        await api('/attachments/' + encodeURIComponent(b.dataset.fileDel), { method: 'DELETE' });
        selected.delete(String(b.dataset.fileDel));
        refreshDataSection('files', renderFiles);
      }
    });
    paintOnInput($('#fileQ'), paint);
    $('#fileFair').onchange = paint;
    $('#fileEntity').onchange = paint;
    $('#fileCat').onchange = paint;
    $('#fileSelectAll').onchange = (e) => {
      for (const x of lastRows) {
        const id = String(x.id);
        if (e.target.checked) selected.add(id);
        else selected.delete(id);
      }
      paint();
    };
    paint();
    $('#fileZipSelected').onclick = () => {
      const ids = [...selected];
      if (!ids.length) return toast('Seleciona pelo menos um ficheiro.');
      downloadBundle({ ids }, `stand-logistics-selecionados-${new Date().toISOString().slice(0, 10)}.zip`);
    };
    $('#fileZipFair').onclick = () => {
      const fid = $('#fileFair').value;
      if (!fid) return toast('Seleciona primeiro uma Feira.');
      downloadBundle({ fairId: fid }, `stand-logistics-${safeClientName(fm.get(fid)?.name || 'feira')}.zip`);
    };
    $('#uploadBtn').onclick = () =>
      uploadFile({ fairs, projects, workers, suppliers, categories, defaultFairId: $('#fileFair').value });
    $('#fileCategories').onclick = () => manageFileCategories(cfg, categories);
    $('#fileRules').onclick = () => manageFairDocRules(activeFairs, rules);
    const dz = $('#fileDrop');
    for (const ev of ['dragenter', 'dragover'])
      dz.addEventListener(ev, (e) => {
        e.preventDefault();
        dz.classList.add('over');
      });
    for (const ev of ['dragleave', 'drop'])
      dz.addEventListener(ev, (e) => {
        e.preventDefault();
        dz.classList.remove('over');
      });
    dz.addEventListener('drop', async (e) => {
      const fid = $('#fileFair').value;
      if (!fid) return toast('Seleciona uma Feira antes de largar ficheiros.');
      const files = [...e.dataTransfer.files];
      for (const f of files) {
        if (f.size > 25 * 1024 * 1024) {
          toast(`${f.name}: máximo 25 MB`);
          continue;
        }
        await uploadAttachment(f, {
          entityType: 'fair',
          entityId: fid,
          fairId: fid,
          category: $('#fileCat').value || 'Documento da Feira',
        });
      }
      toast(`${__pl(files.length, 'ficheiro processado', 'ficheiros processados')}`);
      refreshDataSection('files', renderFiles);
    });
  }
  function safeClientName(v) {
    return (
      String(v || 'ficheiros')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80) || 'ficheiros'
    );
  }
  async function manageFileCategories(cfg, categories) {
    modal(
      `<div class="modal-head"><h3>Categorias de ficheiros</h3><button class="btn" data-close>Fechar</button>
        </div><form id="fileCatForm" class="form"><label class="full">Uma categoria por linha<textarea
        id="fileCatList" rows="10">${esc(categories.join('\n'))}</textarea></label><div
        class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button
        class="btn primary">Guardar</button></div></form>`,
    );
    $('#fileCatForm').onsubmit = async (e) => {
      e.preventDefault();
      const list = unique(
          $('#fileCatList')
            .value.split(/\r?\n/)
            .map((x) => x.trim()),
        ).sort(),
        currentCfg = cfg || { id: 'main' };
      if (cfg)
        await api('/records/app_config/main', {
          method: 'PATCH',
          json: { ...currentCfg, fileCategories: list },
        });
      else
        await api('/records/app_config', {
          method: 'POST',
          json: { ...currentCfg, id: 'main', fileCategories: list },
        });
      closeModal();
      toast('Categorias guardadas');
      refreshDataSection('files', renderFiles);
    };
  }
  async function manageFairDocRules(fairs, rules) {
    if (!fairs.length) return toast('Não existem Feiras ativas.');
    modal(
      `<div class="modal-head"><h3>Documentos obrigatórios por Feira</h3><button class="btn"
        data-close>Fechar</button></div><form id="fileRuleForm" class="form"><label class="full">Feira<select
        id="frFair">${selectOptions(fairs, '', (x) => x.name, 'Selecionar Feira')}</select></label><label
        class="full">Documentos obrigatórios <small>um por linha</small><textarea id="frTypes"
        rows="8">CC ou Passaporte\nPasse de Montagem\nPasse de Feira</textarea></label><div
        class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button
        class="btn primary">Guardar regra</button></div></form>`,
    );
    const fill = () => {
      const r = rules.find((x) => String(x.fairId) === String($('#frFair').value));
      $('#frTypes').value = (r?.types?.length ? r.types : ['CC ou Passaporte']).join('\n');
    };
    $('#frFair').onchange = fill;
    fill();
    $('#fileRuleForm').onsubmit = async (e) => {
      e.preventDefault();
      const fairId = $('#frFair').value;
      if (!fairId) return toast('Seleciona uma Feira.');
      const types = unique(
          $('#frTypes')
            .value.split(/\r?\n/)
            .map((x) => x.trim()),
        ),
        old = rules.find((x) => String(x.fairId) === String(fairId));
      if (old)
        await api('/records/fair_doc_rule/' + encodeURIComponent(old.id), {
          method: 'PATCH',
          json: { ...old, types },
        });
      else await api('/records/fair_doc_rule', { method: 'POST', json: { fairId, types } });
      closeModal();
      toast('Requisitos documentais guardados');
      refreshDataSection('files', renderFiles);
    };
  }
  function uploadFile(ctx = {}) {
    const fairs = ctx.fairs || [],
      projects = ctx.projects || [],
      workers = ctx.workers || [],
      suppliers = ctx.suppliers || [],
      categories = ctx.categories || ['Geral'];
    modal(
      `<div class="modal-head"><h3>Adicionar ficheiro</h3><button class="btn" data-close>Fechar</button></div>
        <form id="uploadForm" class="form"><label>Tipo de entidade<select id="uType"><option
        value="fair">Feira</option><option value="project">Projeto</option><option
        value="worker">Trabalhador</option><option value="supplier">Fornecedor</option><option
        value="other">Outro</option></select></label><label>Entidade<select id="uEntity"></select>
        </label><label
        class="full">Feira relacionada <small>opcional para Trabalhadores, Fornecedores e Outros</small>
        <select
        id="uFairLink">${selectOptions(fairs, ctx.defaultFairId || '', (x) => x.name, 'Sem Feira relacionada')}</select>
        </label><label class="full">Ficheiro<input id="uFile" type="file" required></label><label
        class="full">Categoria<input id="uCat" list="uCatList" value="Geral"><datalist
        id="uCatList">${categories.map((x) => `<option value="${esc(x)}"></option>`).join('')}</datalist>
        </label><div class="modal-actions full"><button type="button" class="btn"
        data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    const fill = () => {
      const type = $('#uType').value,
        map = { fair: fairs, project: projects, worker: workers, supplier: suppliers },
        items = map[type] || [];
      $('#uEntity').innerHTML =
        type === 'other'
          ? '<option value="other">Outro</option>'
          : selectOptions(
              items,
              type === 'fair' ? ctx.defaultFairId : '',
              (x) => x.name || x.projectName || x.id,
              'Selecionar...',
            );
      const entityId = $('#uEntity').value;
      if (type === 'fair') {
        $('#uFairLink').value = entityId || ctx.defaultFairId || '';
        $('#uFairLink').disabled = true;
      } else if (type === 'project') {
        const fid =
          projects.find((x) => String(x.id) === String(entityId))?.fairId || ctx.defaultFairId || '';
        $('#uFairLink').value = fid;
        $('#uFairLink').disabled = true;
      } else {
        $('#uFairLink').disabled = false;
      }
    };
    $('#uType').onchange = fill;
    $('#uEntity').onchange = fill;
    fill();
    $('#uploadForm').onsubmit = async (e) => {
      e.preventDefault();
      const f = $('#uFile').files[0],
        entityType = $('#uType').value,
        entityId = $('#uEntity').value;
      if (!entityId) return toast('Seleciona a entidade.');
      if (f.size > 25 * 1024 * 1024) return toast('Máximo 25 MB');
      let fairId = $('#uFairLink').value || '';
      if (entityType === 'fair') fairId = entityId;
      else if (entityType === 'project')
        fairId = projects.find((x) => String(x.id) === String(entityId))?.fairId || fairId;
      await uploadAttachment(f, {
        entityType,
        entityId,
        fairId,
        workerId: entityType === 'worker' ? entityId : '',
        supplierId: entityType === 'supplier' ? entityId : '',
        category: $('#uCat').value.trim() || 'Geral',
      });
      closeModal();
      toast('Ficheiro guardado');
      refreshDataSection('files', renderFiles);
    };
  }
  return {
    renderMigration,
    renderFiles,
    dispose() {
      migrationPkg = null;
    },
  };
}
