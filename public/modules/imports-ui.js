import { askText } from './ask-dialog.js';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
export function createImportsPage(ctx) {
  const { $, $$, getAppConfig, esc, toast, api, file64 } = ctx;
  let bulkImportState = null;
  const protectAction = (button) => {
    if (!button || !button.onclick) return;
    const action = button.onclick;
    let busy = false;
    button.onclick = async (event) => {
      if (busy) return;
      busy = true;
      button.disabled = true;
      try {
        await action(event);
      } catch (e) {
        toast('Não foi possível importar: ' + e.message);
      } finally {
        busy = false;
        if (button.isConnected) button.disabled = false;
      }
    };
  };

  async function renderImports(scope) {
    bulkImportState = null;
    scope?.onCleanup?.(() => {
      bulkImportState = null;
    });
    const cfg = await getAppConfig().catch(() => null);
    $('#view').innerHTML =
      `<div class="page-head"><div><h3>Importar listas</h3><p>CSV, TSV, XLSX ou XLSM. O mapeamento pode ser automático ou ajustado manualmente antes de importar.</p></div></div>
    <div class="import-layout"><section class="card"><h4>1 · Escolher dados</h4><div class="form"><label
      class="full">Tipo de dados<select id="bulkEntity"><option value="worker">Trabalhadores</option><option
      value="supplier">Fornecedores</option><option value="fair">Feiras</option><option
      value="project">Projetos / Stands</option><option value="document">Documentos</option><option
      value="travel">Viagens</option><option value="accommodation">Alojamento</option><option
      value="budget">Orçamento</option><option value="cost">Custos</option></select></label><label
      class="full">Ficheiro<input id="bulkFile" type="file"
      accept=".csv,.tsv,.txt,.xlsx,.xlsm"></label><label class="full">Duplicados<select id="bulkMode"><option
      value="skip">Ignorar existentes</option><option value="update">Atualizar existentes</option></select>
      </label><button class="btn primary" id="bulkPreview" disabled>Pré-visualizar</button></div><div
      class="import-help"><b>Importação assistida</b>
      <p>O programa tenta reconhecer os cabeçalhos. Se o teu Excel usar nomes diferentes, podes escolher manualmente a coluna correspondente no passo seguinte.</p>
      </div></section><section class="card"><h4>2 · Preview e mapeamento</h4><div id="bulkResult"
      class="empty">Seleciona um ficheiro para começar.</div></section></div>`;
    $('#bulkFile').onchange = () => {
      $('#bulkPreview').disabled = !$('#bulkFile').files[0];
      bulkImportState = null;
    };
    $('#bulkEntity').onchange = () => {
      bulkImportState = null;
      $('#bulkResult').innerHTML = '<div class="empty">Volta a pré-visualizar o ficheiro.</div>';
    };
    const paintPreview = (r) => {
      bulkImportState.preview = r;
      $('#bulkResult').innerHTML =
        `<div class="kpis kpis4"><div class="kpi"><span>Linhas</span><b>${r.total}</b></div><div class="kpi">
          <span>Válidas</span><b class="good">${r.valid}</b></div><div class="kpi">
          <span>Duplicados</span><b>${r.duplicates}</b></div><div class="kpi"><span>Erros</span><b
          class="${r.errors ? 'bad' : ''}">${r.errors}</b></div></div><div class="import-map"><div
          class="card-head"><div>
          <b>Mapeamento de colunas</b><small>Ajusta apenas o que o programa não reconheceu corretamente.</small>
          </div><div class="actions"><button class="btn" id="bulkLoadProfile">Usar perfil</button><button
          class="btn" id="bulkSaveProfile">Guardar perfil</button><button class="btn"
          id="bulkApplyMap">Aplicar mapeamento</button></div></div><div
          class="import-mapping-grid">${(r.fields || Object.keys(r.mapping || {}))
            .map(
              (field) => `<label><span>${esc(field)}</span>
          <select data-import-field="${esc(field)}"><option
          value="">— Ignorar —</option>${r.headers
            .map(
              (h, i) => `<option value="${i}"
          ${Number(r.mapping?.[field]) === i ? 'selected' : ''}>${esc(h || `Coluna ${i + 1}`)}</option>`,
            )
            .join('')}</select>
          </label>`,
            )
            .join('')}</div></div><div class="import-preview-table">${r.rows
            .slice(0, 15)
            .map(
              (x) =>
                `<div class="${x.errors.length ? 'bad-row' : x.duplicate ? 'dup-row' : ''}">
                <b>#${x.row}</b><span>${esc(Object.values(x.data).filter(Boolean).slice(0, 6).join(' · '))}</span>` +
                `<small>${x.errors.length ? esc(x.errors.join(', ')) : x.duplicate ? 'Duplicado' : 'OK'}</small>
                </div>`,
            )
            .join(
              '',
            )}</div><button class="btn primary" id="bulkDoImport" ${r.valid ? '' : 'disabled'}>Importar ${__pl(r.valid, 'linha', 'linhas')}</button>`;
      $('#bulkSaveProfile').onclick = async () => {
        const mapping = {};
        $$('[data-import-field]').forEach((sel) => {
          if (sel.value !== '') mapping[sel.dataset.importField] = Number(sel.value);
        });
        const name = await askText(
          'Nome deste perfil de importação:',
          `${$('#bulkEntity').value} · ${bulkImportState?.payload?.fileName || 'ficheiro'}`,
        );
        if (!name) return;
        const all = JSON.parse(localStorage.getItem('sl.importProfiles') || '[]').filter(
          (x) => !(x.name === name && x.entity === $('#bulkEntity').value),
        );
        all.unshift({
          name,
          entity: $('#bulkEntity').value,
          headers: r.headers,
          mapping,
          createdAt: new Date().toISOString(),
        });
        localStorage.setItem('sl.importProfiles', JSON.stringify(all.slice(0, 30)));
        toast('Perfil de importação guardado');
      };
      $('#bulkLoadProfile').onclick = async () => {
        const all = JSON.parse(localStorage.getItem('sl.importProfiles') || '[]').filter(
          (x) => x.entity === $('#bulkEntity').value,
        );
        if (!all.length) return toast('Ainda não tens perfis guardados para este tipo de dados.');
        const name = await askText(
            'Perfil a usar:\n' + all.map((x, i) => `${i + 1} · ${x.name}`).join('\n'),
            '1',
          ),
          idx = Math.max(0, Number(name || 1) - 1),
          profile = all[idx];
        if (!profile) return;
        bulkImportState.payload.mapping = profile.mapping || {};
        const rr = await api('/bulk/preview', { method: 'POST', json: bulkImportState.payload });
        paintPreview(rr);
        toast(`Perfil aplicado: ${profile.name}`);
      };
      $('#bulkApplyMap').onclick = async () => {
        const mapping = {};
        $$('[data-import-field]').forEach((sel) => {
          if (sel.value !== '') mapping[sel.dataset.importField] = Number(sel.value);
        });
        bulkImportState.payload.mapping = mapping;
        const rr = await api('/bulk/preview', { method: 'POST', json: bulkImportState.payload });
        paintPreview(rr);
      };
      $('#bulkDoImport').onclick = async () => {
        if (!bulkImportState) return;
        const mapping = {};
        $$('[data-import-field]').forEach((sel) => {
          if (sel.value !== '') mapping[sel.dataset.importField] = Number(sel.value);
        });
        const result = await api('/bulk/import', {
          method: 'POST',
          json: { ...bulkImportState.payload, mapping, mode: $('#bulkMode').value },
        });
        toast(
          `${__pl(result.imported, 'importado', 'importados')}, ${__pl(result.updated, 'atualizado', 'atualizados')}, ${__pl(result.skipped, 'ignorado', 'ignorados')}`,
        );
        $('#bulkResult').insertAdjacentHTML(
          'beforeend',
          `<div class="health-list ${result.errors.length ? 'warn' : 'good'}">
            <b>Importação concluída</b><span>${result.imported} novos · ${result.updated} atualizados · ${result.skipped} duplicados ignorados · ${result.errors.length} erros</span>
            </div>`,
        );
      };
      for (const id of ['bulkDoImport', 'bulkApplyMap', 'bulkLoadProfile']) protectAction($('#' + id));
    };
    $('#bulkPreview').onclick = async () => {
      const f = $('#bulkFile').files[0];
      if (!f) return;
      const dataBase64 = await file64(f),
        payload = {
          entity: $('#bulkEntity').value,
          fileName: f.name,
          dataBase64,
          defaultCompany: cfg?.defaultInternalCompany || cfg?.companyName || '',
        },
        r = await api('/bulk/preview', { method: 'POST', json: payload });
      bulkImportState = { payload, preview: r };
      paintPreview(r);
    };
    protectAction($('#bulkPreview'));
  }
  return {
    renderImports,
    dispose() {
      bulkImportState = null;
    },
  };
}
