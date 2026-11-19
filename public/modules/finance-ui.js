import { guardFormSave } from './form-save.js';
import { financeAttentionModel, financeAttentionHtml } from './execution-polish.js';
import { createRenderWindow } from './render-window.js';
import { measureUi } from './ui-performance.js';
import { normalizeSearch, withSearch } from './search-index.js';
import { financeFairsOverviewHtml } from './money/finance-fairs.js';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
export function createFinancePage(ctx) {
  const {
    $,
    $$,
    loadUiModule,
    records,
    euro,
    esc,
    uiFilter,
    setUiFilter,
    paintOnInput,
    toast,
    api,
    fmtDate,
    selectOptions,
    modal,
    closeModal,
    getUser,
    rerender,
  } = ctx;
  async function renderFinance(scope = null, { host, tab = 'fairs', onTab } = {}) {
    const opt = scope?.signal ? { signal: scope.signal } : {},
      [
        { bulkActionBar, syncVisibleSelection, bindBulkSelection },
        { loadTableState, tableToolsHtml, bindTableTools, sortRows },
        { BUDGET_COLUMNS, COST_COLUMNS, budgetTable, costTable },
        { filterCountText },
        { financeVisibleSummary, financeVisibleSummaryHtml },
        workspace,
        invoices,
      ] = await Promise.all([
        loadUiModule('bulkTable'),
        loadUiModule('tableTools'),
        loadUiModule('logisticsTables'),
        loadUiModule('workflowPolish'),
        loadUiModule('flowPolish'),
        api('/ui/workspace/finance', opt),
        records('invoice', {}, opt),
      ]);
    if (scope && !scope.active()) return;
    const { budgets = [], costs = [], fairs: fs = [], projects: ps = [], suppliers: ss = [] } = workspace,
      canEdit = getUser()?.role !== 'viewer',
      selectedBudgets = new Set(),
      selectedCosts = new Set();
    const fm = new Map(fs.map((x) => [String(x.id), x])),
      pm = new Map(ps.map((x) => [String(x.id), x])),
      sm = new Map(ss.map((x) => [String(x.id), x]));
    for (const x of budgets)
      withSearch(x, x.category, fm.get(String(x.fairId))?.name, pm.get(String(x.projectId))?.projectName);
    for (const x of costs)
      withSearch(
        x,
        x.category,
        x.description,
        x.vendor,
        sm.get(String(x.supplierId))?.name,
        fm.get(String(x.fairId))?.name,
        pm.get(String(x.projectId))?.projectName,
      );
    const budgetState = loadTableState('finance-budget', BUDGET_COLUMNS, {
        sortKey: 'category',
        sortDir: 'asc',
      }),
      costState = loadTableState('finance-cost', COST_COLUMNS, { sortKey: 'date', sortDir: 'desc' }),
      budgetWindow = createRenderWindow({ size: 80, step: 80, perfLabel: 'finance:budgets' }),
      costWindow = createRenderWindow({ size: 80, step: 80, perfLabel: 'finance:costs' });
    let lastBudgets = [],
      lastCosts = [];
    const adjudicated = costs
        .filter((x) => x.costStage === 'Adjudicado')
        .reduce((n, x) => n + Number(x.amount || 0), 0),
      spent = costs
        .filter((x) => x.costStage !== 'Adjudicado')
        .reduce((n, x) => n + Number(x.amount || 0), 0),
      finAttention = financeAttentionModel({ budgets, costs, fairs: fs });
    host.innerHTML = `${financeAttentionHtml(finAttention, { esc, euro })}
      <div class="toolbar"><select id="finFair"><option
        value="">Todas as Feiras</option>${fs
          .map(
            (f) => `<option
        value="${esc(f.id)}">${esc(f.name)}</option>`,
          )
          .join('')}</select><select id="finStage"><option
        value="">Todos os estados</option><option>Adjudicado</option><option>Gasto</option></select><input
        id="finQ" placeholder="Pesquisar categoria, fornecedor..."><button class="btn workflow-clear"
        id="finClear">Limpar</button>${
          tab === 'cost'
            ? `<button type="button" class="btn fin-stage"
        data-fin-stage-filter="Adjudicado">Adjudicado <b
        id="finKpiAwarded">${euro(adjudicated)}</b></button><button type="button" class="btn fin-stage"
        data-fin-stage-filter="Gasto">Gasto <b id="finKpiSpent">${euro(spent)}</b></button>`
            : ''
        }<span
        class="filter-count inline" id="finFilterCount"></span></div><div id="finFairsOverview"
        class="card fin-fairs${tab === 'fairs' ? '' : ' hidden'}"></div><div
        id="finVisibleSummary"${tab === 'fairs' ? ' class="hidden"' : ''}></div><div
        class="grid2 finance-grid modern fin-tabbed" id="finGrid" data-tab="${tab}"><div
        class="card finance-table-card fin-card-budget"><div class="finance-card-head"><h4>Orçamento</h4>
        </div><div id="budgetTableTools"></div>${canEdit ? '<div id="budgetBulkHost"></div>' : ''}<div
        class="finance-table-wrap" id="budgetTable"></div><div id="budgetWindow"></div></div><div
        class="card finance-table-card fin-card-cost"><div class="finance-card-head"><h4>Custos</h4></div>
        <div id="costTableTools"></div>${canEdit ? '<div id="costBulkHost"></div>' : ''}<div
        class="finance-table-wrap" id="costTable"></div><div id="costWindow"></div></div></div>`;
    $('#finFair').value = uiFilter('finFair', '');
    $('#finStage').value = uiFilter('finStage', '');
    $('#finQ').value = uiFilter('finQ', '');
    const filters = () => ({ fair: $('#finFair').value, stage: $('#finStage').value, q: $('#finQ').value }),
      setFilters = (f) => {
        $('#finFair').value = f.fair || '';
        $('#finStage').value = f.stage || '';
        $('#finQ').value = f.q || '';
      };
    let paint = () => {};
    setUiFilter('finTab', tab);
    const fairsOverviewHtml = (fid) =>
      financeFairsOverviewHtml({ fairs: fs, budgets, costs, invoices, fairId: fid }, { esc, euro, fmtDate });
    $('#finFairsOverview').onclick = (e) => {
      const tr = e.target.closest('[data-fin-fair-row]');
      if (tr) {
        setUiFilter('finFair', tr.dataset.finFairRow);
        onTab('cost');
      }
    };
    const refreshOverallKpis = () => {
      const a = costs
          .filter((x) => x.costStage === 'Adjudicado')
          .reduce((n, x) => n + Number(x.amount || 0), 0),
        g = costs.filter((x) => x.costStage !== 'Adjudicado').reduce((n, x) => n + Number(x.amount || 0), 0);
      if ($('#finKpiAwarded')) $('#finKpiAwarded').textContent = euro(a);
      if ($('#finKpiSpent')) $('#finKpiSpent').textContent = euro(g);
    };
    const renderTools = () => {
      for (const [hostId, key, columns, state, exportRoot, exportName] of [
        [
          'budgetTableTools',
          'finance-budget',
          BUDGET_COLUMNS,
          budgetState,
          '#budgetTable',
          'stand-logistics-orcamento',
        ],
        ['costTableTools', 'finance-cost', COST_COLUMNS, costState, '#costTable', 'stand-logistics-custos'],
      ]) {
        const host = $('#' + hostId);
        if (!host) continue;
        host.innerHTML = tableToolsHtml({ tableKey: key, columns, state });
        bindTableTools(host, {
          tableKey: key,
          columns,
          state,
          getFilters: filters,
          setFilters,
          exportRoot,
          exportHtml: () =>
            key === 'finance-budget'
              ? budgetTable(lastBudgets, {
                  esc,
                  euro,
                  fairMap: fm,
                  projectMap: pm,
                  state: budgetState,
                  canEdit,
                  selected: selectedBudgets,
                })
              : costTable(lastCosts, {
                  esc,
                  euro,
                  fmtDate,
                  fairMap: fm,
                  projectMap: pm,
                  supplierMap: sm,
                  state: costState,
                  canEdit,
                  selected: selectedCosts,
                }),
          exportName,
          onExport: (r) => toast(`${__pl(r.count, 'linha exportada', 'linhas exportadas')}`),
          onChange: () => {
            paint();
            renderTools();
          },
        });
      }
    };
    const refreshBudgetBulk = () => {
      if (!canEdit) return;
      const host = $('#budgetBulkHost');
      if (!host) return;
      host.innerHTML = bulkActionBar({
        count: selectedBudgets.size,
        noun: 'Orçamento',
        actions: [{ id: 'delete', label: 'Eliminar', tone: 'danger' }],
      });
      host.querySelector('[data-bulk-action="delete"]')?.addEventListener('click', async () => {
        if (
          !selectedBudgets.size ||
          !confirm(`Eliminar ${__pl(selectedBudgets.size, 'linha', 'linhas')} de orçamento?`)
        )
          return;
        for (const id of selectedBudgets)
          await api('/records/budget/' + encodeURIComponent(id), { method: 'DELETE' });
        toast(`${__pl(selectedBudgets.size, 'orçamento eliminado', 'orçamentos eliminados')}`);
        rerender();
      });
    };
    const refreshCostBulk = () => {
      if (!canEdit) return;
      const host = $('#costBulkHost');
      if (!host) return;
      host.innerHTML = bulkActionBar({
        count: selectedCosts.size,
        noun: 'Custo',
        actions: [
          { id: 'award', label: 'Adjudicado' },
          { id: 'spent', label: 'Gasto', tone: 'primary' },
          { id: 'delete', label: 'Eliminar', tone: 'danger' },
        ],
      });
      host.querySelectorAll('[data-bulk-action]').forEach(
        (b) =>
          (b.onclick = async () => {
            if (!selectedCosts.size) return;
            const action = b.dataset.bulkAction;
            if (action === 'delete') {
              if (
                !confirm(`Eliminar ${__pl(selectedCosts.size, 'custo', 'custos')} não ligados a RFQ/fatura?`)
              )
                return;
              let deleted = 0,
                protectedCount = 0;
              for (const id of selectedCosts) {
                const old = costs.find((x) => String(x.id) === String(id));
                if (!old) continue;
                if (old.rfqId || old.invoiceId || old.invoiceNumber) {
                  protectedCount++;
                  continue;
                }
                await api('/records/cost/' + encodeURIComponent(id), { method: 'DELETE' });
                deleted++;
              }
              toast(
                `${__pl(deleted, 'custo eliminado', 'custos eliminados')}${protectedCount ? ` · ${__pl(protectedCount, 'protegido', 'protegidos')}` : ''}`,
              );
              return rerender();
            }
            const costStage = action === 'award' ? 'Adjudicado' : 'Gasto';
            let changed = 0,
              protectedCount = 0;
            for (const id of selectedCosts) {
              const old = costs.find((x) => String(x.id) === String(id));
              if (!old) continue;
              if (old.invoiceId || old.invoiceNumber) {
                protectedCount++;
                continue;
              }
              await api('/records/cost/' + encodeURIComponent(id), { method: 'PATCH', json: { costStage } });
              changed++;
            }
            toast(
              `${__pl(changed, 'custo atualizado', 'custos atualizados')} para ${costStage}${protectedCount ? ` · ${__pl(protectedCount, 'protegido', 'protegidos')} por fatura` : ''}`,
            );
            rerender();
          }),
      );
    };
    paint = () => {
      const fid = $('#finFair').value,
        stage = $('#finStage').value,
        qRaw = $('#finQ').value,
        q = normalizeSearch(qRaw);
      setUiFilter('finFair', fid);
      setUiFilter('finStage', stage);
      setUiFilter('finQ', qRaw);
      let bs = budgets.filter((x) => (!fid || String(x.fairId) === fid) && (!q || x._search.includes(q))),
        cs = costs.filter(
          (x) =>
            (!fid || String(x.fairId) === fid) &&
            (!stage || (x.costStage || 'Gasto') === stage) &&
            (!q || x._search.includes(q)),
        );
      syncVisibleSelection(
        selectedBudgets,
        bs.map((x) => x.id),
      );
      syncVisibleSelection(
        selectedCosts,
        cs.map((x) => x.id),
      );
      bs = sortRows(bs, budgetState, {
        category: (x) => x.category || '',
        context: (x) =>
          `${fm.get(String(x.fairId))?.name || ''} ${pm.get(String(x.projectId))?.projectName || ''}`,
        amount: (x) => Number(x.amount || 0),
      });
      cs = sortRows(cs, costState, {
        item: (x) => `${x.category || ''} ${x.description || ''}`,
        supplier: (x) => x.vendor || sm.get(String(x.supplierId))?.name || '',
        context: (x) =>
          `${fm.get(String(x.fairId))?.name || ''} ${pm.get(String(x.projectId))?.projectName || ''}`,
        stage: (x) => x.costStage || 'Gasto',
        date: (x) => x.date || '',
        amount: (x) => Number(x.amount || 0),
      });
      $('#finFairsOverview').innerHTML = fairsOverviewHtml(fid);
      $('#finFilterCount').textContent =
        `${filterCountText(bs.length, budgets.length, 'orçamentos')} · ${filterCountText(cs.length, costs.length, 'custos')}`;
      $('#finVisibleSummary').innerHTML = financeVisibleSummaryHtml(
        financeVisibleSummary({ budgets: bs, costs: cs }),
        { euro },
      );
      $$('[data-fin-stage-filter]').forEach((b) =>
        b.classList.toggle('active', b.dataset.finStageFilter === stage),
      );
      lastBudgets = bs;
      lastCosts = cs;
      const budgetKey = JSON.stringify([
          fid,
          q,
          budgetState.sortKey,
          budgetState.sortDir,
          (budgetState.visible || []).join(','),
        ]),
        costKey = JSON.stringify([
          fid,
          stage,
          q,
          costState.sortKey,
          costState.sortDir,
          (costState.visible || []).join(','),
        ]),
        shownBudgets = budgetWindow.slice(bs, budgetKey),
        shownCosts = costWindow.slice(cs, costKey);
      $('#budgetTable').innerHTML = measureUi(
        'finance:budgets',
        () =>
          budgetTable(shownBudgets, {
            esc,
            euro,
            fairMap: fm,
            projectMap: pm,
            state: budgetState,
            canEdit,
            selected: selectedBudgets,
          }),
        { rows: shownBudgets.length, total: bs.length },
      );
      $('#costTable').innerHTML = measureUi(
        'finance:costs',
        () =>
          costTable(shownCosts, {
            esc,
            euro,
            fmtDate,
            fairMap: fm,
            projectMap: pm,
            supplierMap: sm,
            state: costState,
            canEdit,
            selected: selectedCosts,
          }),
        { rows: shownCosts.length, total: cs.length },
      );
      const budgetHost = $('#budgetWindow'),
        costHost = $('#costWindow');
      if (budgetHost) {
        budgetHost.innerHTML = budgetWindow.controlsHtml(bs.length, { label: 'orçamentos' });
        budgetWindow.bind(budgetHost, bs.length, paint);
      }
      if (costHost) {
        costHost.innerHTML = costWindow.controlsHtml(cs.length, { label: 'custos' });
        costWindow.bind(costHost, cs.length, paint);
      }
      if (canEdit) {
        bindBulkSelection($('#budgetTable'), selectedBudgets, { onChange: refreshBudgetBulk });
        bindBulkSelection($('#costTable'), selectedCosts, { onChange: refreshCostBulk });
      }
      refreshBudgetBulk();
      refreshCostBulk();
      const budgetTableEl = $('#budgetTable'),
        costTableEl = $('#costTable');
      budgetTableEl.onclick = (e) => {
        const b = e.target.closest('[data-budget-edit]');
        if (b) editBudget(b.dataset.budgetEdit, fs, ps);
      };
      costTableEl.onclick = (e) => {
        const b = e.target.closest('[data-cost-edit]');
        if (b) editCost(b.dataset.costEdit, fs, ps, ss, budgets);
      };
      costTableEl.onchange = async (e) => {
        const sel = e.target.closest('[data-quick-cost-status]');
        if (!sel) return;
        const old = costs.find((x) => String(x.id) === String(sel.dataset.quickCostStatus));
        if (!old) return;
        const prev = old.costStage || 'Gasto',
          next = sel.value;
        if (prev === next) return;
        sel.disabled = true;
        try {
          const res = await api('/records/cost/' + encodeURIComponent(old.id), {
            method: 'PATCH',
            json: { costStage: next },
          });
          Object.assign(old, res.item || { costStage: next });
          toast(`Custo atualizado para ${next}`);
          refreshOverallKpis();
          if ($('#finStage').value || costState.sortKey === 'stage') paint();
          else {
            sel.disabled = false;
            $('#finVisibleSummary').innerHTML = financeVisibleSummaryHtml(
              financeVisibleSummary({ budgets: lastBudgets, costs: lastCosts }),
              { euro },
            );
          }
        } catch (error) {
          sel.value = prev;
          sel.disabled = false;
          toast('Não foi possível atualizar o custo');
        }
      };
    };
    $('#finFair').onchange = paint;
    $('#finStage').onchange = paint;
    paintOnInput($('#finQ'), paint);
    $('#finClear').onclick = () => {
      setFilters({});
      paint();
    };
    $$('[data-fin-stage-filter]').forEach(
      (b) =>
        (b.onclick = () => {
          $('#finStage').value =
            $('#finStage').value === b.dataset.finStageFilter ? '' : b.dataset.finStageFilter;
          paint();
        }),
    );
    $$('[data-fin-risk-fair]').forEach(
      (b) =>
        (b.onclick = () => {
          setUiFilter('finFair', b.dataset.finRiskFair || '');
          setUiFilter('finStage', '');
          setUiFilter('finQ', '');
          onTab('cost');
        }),
    );
    renderTools();
    paint();
  }
  async function editBudget(id = '', fairs = [], projects = []) {
    if (!fairs.length)
      [fairs, projects] = await Promise.all([
        records('fair', { archived: 'all' }),
        records('project', { archived: 'all' }),
      ]);
    const old = id ? (await api('/records/budget/' + encodeURIComponent(id))).item : {};
    const RUBRICS = [
      { cat: 'Camiões', hint: 'Frete internacional/nacional, 1 FTL (13.6 LDM) ou grupagem' },
      { cat: 'Empilhador', hint: 'Serviço de empilhador na carga/descarga no recinto' },
      { cat: 'Armazenamento', hint: 'Recolha e guarda de taras/caixas vazias no pavilhão' },
      { cat: 'Antecipações', hint: 'Taxas de entrada antecipada no recinto' },
      { cat: 'Porta Paletes Elétrico / Manual Lift', hint: 'Aluguer de equipamento de apoio em feira' },
      { cat: 'Hotel', hint: 'Alojamento da equipa de montagem/desmontagem' },
      { cat: 'Despesas de Mobilidade', hint: 'Carrinhas de apoio, combustível, portagens, táxis' },
      { cat: 'Viagens', hint: 'Passagens aéreas e deslocações da equipa' },
    ];
    let mode = 'single';
    modal(`<div class="modal-head"><div>
      <h3>${id ? 'Editar rubrica de orçamento' : 'Novo orçamento da Feira / Stand'}</h3>
      <small>Planeamento estruturado de custos previstos de logística e montagem por Feira e Projeto.</small>
      </div><button class="btn" data-close>Fechar</button></div>
      <form id="budgetForm" class="form budget-redesign-form">
        <fieldset class="fair-phase-row full" style="grid-template-columns:1fr 1fr 1fr">
          <legend>1. Contexto da Operação</legend>
          <label>Feira<select id="bFair" required>${selectOptions(fairs, old.fairId || $('#finFair')?.value || '', (x) => x.name)}</select></label>
          <label>Projeto / Stand<select id="bProject">${selectOptions(
            projects.filter(
              (p) =>
                !(old.fairId || $('#finFair')?.value) ||
                String(p.fairId) === String(old.fairId || $('#finFair')?.value),
            ),
            old.projectId,
            (x) => x.projectName || x.name,
            'Geral da Feira (Todos os Stands)',
          )}</select></label>
          <label>Ref. Proposta / Orçamento<input id="bProposalRef" value="${esc(old.proposalRef || '')}" placeholder="Ex.: PROP-2026-042"></label>
        </fieldset>
        ${
          !id
            ? `<div class="full budget-mode-bar"
              style="display:flex;justify-content:space-between;align-items:center;gap:10px;background:#f8fafc;border:1px solid #e2e8f0;padding:10px 14px;border-radius:10px">
          <div><b style="font-size:12px">Modo de Preenchimento</b><small
            style="display:block;color:#64748b;font-size:11px">Podes lançar uma rubrica isolada ou preencher de uma só vez a grelha logística da Feira.</small>
            </div>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn primary" id="bModeSingle">📋 Rubrica Individual</button>
            <button type="button" class="btn" id="bModeMulti">📊 Grelha Completa da Feira</button>
          </div>
        </div>`
            : ''
        }
        <div id="bSinglePane" class="full" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <label class="full">Rubrica / Categoria de Orçamento
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px">
              <select id="bCatPreset"><option
                value="">— Escolher rubrica padrão ou escrever ao lado —</option>${RUBRICS.map(
                  (r) => `<option
                value="${esc(r.cat)}"
                ${old.category === r.cat ? 'selected' : ''}>${esc(r.cat)}</option>`,
                ).join('')}</select>
              <input id="bCat" value="${esc(old.category || '')}" placeholder="Ex.: Transporte / Camiões, Hotel..." required>
            </div>
          </label>
          <label>Quantidade / Unid. (opcional)<input id="bQty" type="number" step="0.01" min="0" value="${esc(old.qty || '')}" placeholder="Ex.: 2 camiões / 5 noites"></label>
          <label>Custo Unitário Previsto (€) (opcional)<input id="bUnitPrice" type="number" step="0.01"
            min="0" value="${esc(old.unitPrice || '')}"
            placeholder="Calcula o total automaticamente"></label>
          <label class="full" style="background:#eff6ff;border:1px solid #bfdbfe;padding:12px;border-radius:10px">
            <span style="color:#1e3a8a;font-size:12px">Valor Orçamentado Total (€) *</span>
            <input id="bAmount" type="number" step="0.01" min="0" value="${esc(old.amount || '')}" required style="font-size:16px;font-weight:800">
          </label>
          <label class="full">Notas / Detalhes da Rubrica<textarea id="bNotes" rows="2"
            placeholder="Observações, condições incluídas, n.º de viaturas ou quartos previstos...">${esc(old.notes || '')}</textarea></label>
        </div>
        <div id="bMultiPane" class="full hidden" style="border:1px solid #e2e8f0;border-radius:10px;padding:12px;background:#fbfcfe">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
            <b style="font-size:13px">Rubricas de Logística & Operação (preenche apenas as aplicáveis)</b>
            <strong id="bMultiTotal" style="font-size:15px;color:#1d4ed8">Total: € 0,00</strong>
          </div>
          <div style="display:grid;gap:8px;max-height:320px;overflow-y:auto;padding-right:4px">
            ${RUBRICS.map(
              (r, idx) => `<div
                style="display:grid;grid-template-columns:1.3fr 1fr 140px;gap:8px;align-items:center;background:#fff;border:1px solid #e2e8f0;padding:8px 10px;border-radius:8px"
                data-b-multi-row>
              <div><b style="font-size:12px">${esc(r.cat)}</b><small style="display:block;color:#64748b;font-size:10px">${esc(r.hint)}</small></div>
              <input data-b-multi-note placeholder="Detalhe / obs. (opcional)" style="font-size:12px;padding:6px 8px">
              <input data-b-multi-amount data-b-multi-cat="${esc(r.cat)}" type="number" step="0.01" min="0"
                placeholder="Valor €"
                style="font-size:13px;font-weight:700;text-align:right;padding:6px 8px">
            </div>`,
            ).join('')}
          </div>
        </div>
        <div
          class="modal-actions full">${id ? '<button type="button" class="btn danger" id="deleteBudgetBtn">Eliminar</button>' : ''}<button
          type="button" class="btn" data-close>Cancelar</button><button
          class="btn primary">Guardar Orçamento</button></div>
      </form>`);
    $('#bFair').onchange = () =>
      ($('#bProject').innerHTML = selectOptions(
        projects.filter((p) => String(p.fairId) === String($('#bFair').value)),
        old.projectId,
        (x) => x.projectName || x.name,
        'Geral da Feira (Todos os Stands)',
      ));
    if ($('#bCatPreset'))
      $('#bCatPreset').onchange = () => {
        if ($('#bCatPreset').value) $('#bCat').value = $('#bCatPreset').value;
      };
    const syncCalc = () => {
      const q = Number($('#bQty')?.value || 0),
        u = Number($('#bUnitPrice')?.value || 0);
      if (q > 0 && u > 0) $('#bAmount').value = (Math.round(q * u * 100) / 100).toFixed(2);
    };
    if ($('#bQty')) $('#bQty').oninput = syncCalc;
    if ($('#bUnitPrice')) $('#bUnitPrice').oninput = syncCalc;
    if ($('#bModeSingle') && $('#bModeMulti')) {
      const setMode = (m) => {
        mode = m;
        $('#bModeSingle').classList.toggle('primary', m === 'single');
        $('#bModeMulti').classList.toggle('primary', m === 'multi');
        $('#bSinglePane').classList.toggle('hidden', m === 'multi');
        $('#bMultiPane').classList.toggle('hidden', m !== 'multi');
        $('#bCat').required = m === 'single';
        $('#bAmount').required = m === 'single';
      };
      $('#bModeSingle').onclick = () => setMode('single');
      $('#bModeMulti').onclick = () => setMode('multi');
      $$('[data-b-multi-amount]').forEach(
        (inp) =>
          (inp.oninput = () => {
            const sum = $$('[data-b-multi-amount]').reduce((n, el) => n + (Number(el.value) || 0), 0);
            $('#bMultiTotal').textContent = `Total: ${euro(sum)}`;
          }),
      );
    }
    if (id && $('#deleteBudgetBtn'))
      $('#deleteBudgetBtn').onclick = async () => {
        if (confirm('Eliminar esta rubrica de orçamento?')) {
          await api('/records/budget/' + encodeURIComponent(id), { method: 'DELETE' });
          closeModal();
          toast('Orçamento eliminado');
          rerender();
        }
      };
    $('#budgetForm').onsubmit = async (e) => {
      e.preventDefault();
      const fairId = $('#bFair').value,
        projectId = $('#bProject').value,
        proposalRef = $('#bProposalRef').value.trim();
      if (mode === 'multi' && !id) {
        const entries = $$('[data-b-multi-row]')
          .map((row) => ({
            category: row.querySelector('[data-b-multi-amount]')?.dataset.bMultiCat || '',
            amount: Number(row.querySelector('[data-b-multi-amount]')?.value) || 0,
            notes: row.querySelector('[data-b-multi-note]')?.value?.trim() || '',
          }))
          .filter((x) => x.category && x.amount > 0);
        if (!entries.length) return toast('Preenche o valor (€) em pelo menos uma rubrica.');
        for (const item of entries)
          await api('/records/budget', {
            method: 'POST',
            json: {
              fairId,
              projectId,
              proposalRef,
              category: item.category,
              amount: item.amount,
              notes: item.notes,
            },
          });
        closeModal();
        toast(`${__pl(entries.length, 'rubrica', 'rubricas')} de orçamento guardada(s)!`);
        return rerender();
      }
      const data = {
        ...old,
        fairId,
        projectId,
        proposalRef,
        category: $('#bCat').value.trim(),
        qty: Number($('#bQty')?.value) || 0,
        unitPrice: Number($('#bUnitPrice')?.value) || 0,
        amount: Number($('#bAmount').value) || 0,
        notes: $('#bNotes')?.value?.trim() || '',
      };
      if (id) await api('/records/budget/' + encodeURIComponent(id), { method: 'PATCH', json: data });
      else await api('/records/budget', { method: 'POST', json: data });
      closeModal();
      toast('Orçamento guardado');
      rerender();
    };
    guardFormSave($('#budgetForm'), toast);
  }
  async function editCost(id = '', fairs = [], projects = [], suppliers = [], budgets = []) {
    if (!fairs.length)
      [fairs, projects, suppliers, budgets] = await Promise.all([
        records('fair', { archived: 'all' }),
        records('project', { archived: 'all' }),
        records('supplier', { archived: 'all' }),
        records('budget', { archived: 'all' }),
      ]);
    const old = id ? (await api('/records/cost/' + encodeURIComponent(id))).item : { costStage: 'Gasto' },
      linkedInvoice = !!(old.invoiceId || old.invoiceNumber);
    const budgetCategories = (fid) =>
        [
          ...new Set(
            budgets
              .filter(
                (x) => !x.archived && String(x.fairId) === String(fid) && String(x.category || '').trim(),
              )
              .map((x) => String(x.category).trim()),
          ),
        ].sort((a, b) => a.localeCompare(b, 'pt')),
      categoryOptions = (fid) => {
        const xs = budgetCategories(fid),
          current = String(old.category || '').trim(),
          all = current && !xs.includes(current) ? [current, ...xs] : xs;
        return `<option
          value="">${all.length ? 'Selecionar categoria orçamentada' : 'Sem categorias orçamentadas'}</option>${all
            .map(
              (x) => `<option
          value="${esc(x)}" ${x === current ? 'selected' : ''}>${esc(x)}</option>`,
            )
            .join('')}<option
          value="__other__">Outra categoria…</option>`;
      };
    modal(
      `<div class="modal-head"><h3>${id ? 'Editar custo' : 'Novo custo'}</h3><button class="btn"
        data-close>Fechar</button></div><form id="costForm" class="form"><label>Feira<select
        id="cFair">${selectOptions(fairs, old.fairId, (x) => x.name)}</select></label><label>Projeto<select
        id="cProject">${selectOptions(
          projects.filter((p) => !old.fairId || String(p.fairId) === String(old.fairId)),
          old.projectId,
          (x) => x.projectName || x.name,
          'Geral da Feira',
        )}</select></label><label>Categoria<select
        id="cCat">${categoryOptions(old.fairId || fairs[0]?.id || '')}</select><input id="cCatOther"
        class="hidden" placeholder="Outra categoria"></label><label>Estado<select id="cStage"
        ${linkedInvoice ? 'disabled' : ''}><option
        ${old.costStage === 'Adjudicado' ? 'selected' : ''}>Adjudicado</option><option
        ${old.costStage !== 'Adjudicado' ? 'selected' : ''}>Gasto</option>
        </select>${linkedInvoice ? '<small>Estado gerido pela fatura associada.</small>' : ''}</label><label>Fornecedor<select
        id="cSupplier">${selectOptions(
          suppliers.filter((s) => !s.archived),
          old.supplierId,
          (x) => x.name,
          'Sem fornecedor',
        )}</select></label><label>Fornecedor (texto)<input id="cVendor"
        value="${esc(old.vendor || '')}"></label><label>Valor (€)<input id="cAmount" type="number"
        step="0.01" min="0" value="${esc(old.amount || '')}" required></label><label>Data<input id="cDate"
        type="date" value="${esc(old.date || '')}"></label><label class="full">Descrição<input id="cDesc"
        value="${esc(old.description || '')}"></label><label class="full">Notas<textarea id="cNotes"
        rows="2">${esc(old.notes || '')}</textarea></label><div
        class="modal-actions full">${id && !linkedInvoice ? '<button type="button" class="btn danger" id="deleteCost">Eliminar</button>' : ''}<button
        type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button>
        </div></form>`,
    );
    const syncCostContext = () => {
      $('#cProject').innerHTML = selectOptions(
        projects.filter((p) => String(p.fairId) === String($('#cFair').value)),
        old.projectId,
        (x) => x.projectName || x.name,
        'Geral da Feira',
      );
      $('#cCat').innerHTML = categoryOptions($('#cFair').value);
      $('#cCatOther').classList.add('hidden');
      $('#cCatOther').value = '';
    };
    $('#cFair').onchange = syncCostContext;
    $('#cCat').onchange = () => $('#cCatOther').classList.toggle('hidden', $('#cCat').value !== '__other__');
    $('#cSupplier').onchange = () => {
      const s = suppliers.find((x) => String(x.id) === String($('#cSupplier').value));
      if (s) $('#cVendor').value = s.name;
    };
    if (id && !linkedInvoice && $('#deleteCost'))
      $('#deleteCost').onclick = async () => {
        if (confirm('Eliminar este custo?')) {
          await api('/records/cost/' + encodeURIComponent(id), { method: 'DELETE' });
          closeModal();
          rerender();
        }
      };
    $('#costForm').onsubmit = async (e) => {
      e.preventDefault();
      const category =
        $('#cCat').value === '__other__' ? $('#cCatOther').value.trim() : $('#cCat').value.trim();
      if (!category) return toast('Seleciona ou indica uma categoria.');
      const data = {
        ...old,
        fairId: $('#cFair').value,
        projectId: $('#cProject').value,
        supplierId: $('#cSupplier').value,
        category,
        costStage: linkedInvoice ? old.costStage || 'Gasto' : $('#cStage').value,
        vendor: $('#cVendor').value.trim(),
        amount: Number($('#cAmount').value) || 0,
        date: $('#cDate').value,
        description: $('#cDesc').value.trim(),
        notes: $('#cNotes').value.trim(),
      };
      if (id) await api('/records/cost/' + encodeURIComponent(id), { method: 'PATCH', json: data });
      else await api('/records/cost', { method: 'POST', json: data });
      closeModal();
      toast('Custo guardado');
      rerender();
    };
    guardFormSave($('#costForm'), toast);
  }
  return { renderFinance, editBudget, editCost };
}
