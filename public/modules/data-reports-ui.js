import { dataAreaShell, validDataTab } from './data-area.js';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;

export function createDataReportsPage(ctx) {
  const {
    $,
    $$,
    api,
    readJsonLocal,
    bytes,
    esc,
    fmtDate,
    paintOnInput,
    setUiFilter,
    uiFilter,
    renderImports,
    renderFiles,
    renderMigration,
    go,
    openFairDetail,
    workerProfile,
    supplierProfile,
    downloadText,
    csvCell,
    euro,
  } = ctx;
  let dataActiveTab = uiFilter('dataTab', 'inbox'),
    activeScope = null;
  const pageActive = () => !activeScope || activeScope.active();
  const pageApi = (path, opt = {}) => {
    const method = String(opt.method || 'GET').toUpperCase();
    return api(path, method === 'GET' && activeScope?.signal ? { ...opt, signal: activeScope.signal } : opt);
  };
  async function openDataHealthTarget(x) {
    if (x.entityType === 'system') return go('settings');
    if (x.fairId) {
      await go('fairs');
      return openFairDetail(x.fairId);
    }
    if (x.entityType === 'fair') {
      await go('fairs');
      return openFairDetail(x.entityId);
    }
    if (x.entityType === 'worker') {
      await go('workers');
      return workerProfile(x.entityId);
    }
    if (x.entityType === 'supplier') {
      await go('suppliers');
      return supplierProfile(x.entityId);
    }
    const page =
      {
        project: 'projects',
        document: 'documents',
        travel: 'travel',
        task: 'planning',
        requirement: 'planning',
        budget: 'budget',
        cost: 'cost',
        invoice: 'invoice',
        rfq: 'rfq',
        fair_team: 'team',
      }[x.entityType] || 'datahealth';
    await go(page);
  }

  function dataSeverityLabel(severity) {
    return (
      { critical: 'Crítico', high: 'Alto', medium: 'Médio', low: 'Baixo' }[severity] || severity || 'Aviso'
    );
  }

  function dataScoreText(score) {
    return score >= 90
      ? 'Base muito saudável'
      : score >= 70
        ? 'Boa base, com pontos a rever'
        : score >= 50
          ? 'Convém limpar alguns dados'
          : 'Existem problemas importantes';
  }

  async function renderDataInbox() {
    const inbox = await pageApi('/data/inbox').catch(() => ({
        health: { score: 0, total: 0, issues: [], bySeverity: {}, byType: {} },
        files: [],
        migrations: [],
      })),
      health = inbox.health || {},
      issues = health.issues || [],
      fileItems = inbox.files || [],
      runs = inbox.migrations || [],
      rank = { critical: 0, high: 1, medium: 2, low: 3 },
      priority = issues
        .slice()
        .sort((a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9))
        .slice(0, 7),
      profiles = readJsonLocal('sl.importProfiles', []);
    if (!pageActive()) return;
    const important = (health.bySeverity?.critical || 0) + (health.bySeverity?.high || 0),
      fileBytes = fileItems.reduce((n, x) => n + Number(x.size || 0), 0),
      lastRun = runs[0];
    $('#view').innerHTML =
      `<div class="data-inbox-grid"><div class="data-inbox-main">
    <section class="card data-overview-score"><div class="health-score-ring"
      style="--score:${Number(health.score || 0)}"><b>${Number(health.score || 0)}</b><span>/100</span></div>
      <div class="data-overview-score-copy"><h4>${dataScoreText(Number(health.score || 0))}</h4>
      <p>${__pl(health.total || 0, 'ponto detetado', 'pontos detetados')} na análise atual${important ? ` · ${important} de prioridade alta ou crítica` : ''}.</p>
      <small>O objetivo da Caixa de Entrada é mostrar primeiro aquilo que realmente merece ação.</small></div>
      <button class="btn primary" data-data-open="quality">Rever qualidade</button></section>
    <section class="card"><div class="card-head"><div><h4>A rever agora</h4>
      <small>Problemas de dados ordenados por prioridade.</small></div>${
        issues.length
          ? `<span
      class="tag">${issues.length} total</span>`
          : '<span class="tag good">Tudo limpo</span>'
      }</div><div
      class="data-inbox-list">${
        priority.length
          ? priority
              .map(
                (x) => `<article class="data-inbox-issue">
      <span
      class="data-inbox-severity ${esc(x.severity)}">${dataSeverityLabel(x.severity).toUpperCase()}</span>
      <div><b>${esc(x.title || 'Ponto a rever')}</b><p>${esc(x.detail || x.entityType || '')}</p></div><button
      class="btn" data-data-issue="${esc(x.id)}">Abrir</button></article>`,
              )
              .join('')
          : `<div
      class="data-empty-success">
      <b>Sem problemas detetados</b><span>A base não tem pontos pendentes na análise atual.</span>
      </div>`
      }</div></section>
  </div><div class="data-inbox-side">
    <section class="card"><div class="card-head"><div><h4>Entradas e manutenção</h4>
      <small>Ações frequentes sobre a base.</small></div></div><div class="data-quick-grid"><button
      class="data-quick"
      data-data-open="import"><i>↑</i><b>Importar listas</b><small>CSV e Excel com validação antes de gravar.</small></button><button
      class="data-quick"
      data-data-open="files"><i>▣</i><b>Ficheiros</b><small>Pesquisar e organizar anexos físicos.</small></button><button
      class="data-quick"
      data-data-open="quality"><i>✓</i><b>Qualidade</b><small>Duplicados, falhas e relações incompletas.</small></button><button
      class="data-quick"
      data-data-open="migration"><i>↔</i><b>Migração</b><small>Importar bases antigas com auditoria.</small></button>
      </div></section>
    <section class="card"><div class="card-head"><div><h4>Estado dos dados</h4>
      <small>Resumo técnico sem ruído.</small></div></div><div class="data-stat-list"><div
      class="data-stat-row"><span>Ficheiros guardados</span><b>${fileItems.length}</b></div><div
      class="data-stat-row"><span>Espaço em anexos</span><b>${bytes(fileBytes)}</b></div><div
      class="data-stat-row"><span>Perfis de importação</span><b>${profiles.length}</b></div><div
      class="data-stat-row"><span>Migrações registadas</span><b>${runs.length}</b></div><div
      class="data-stat-row"><span>Última migração</span><b>${lastRun ? fmtDate(lastRun.created_at) : '—'}</b>
      </div></div></section>
    <section class="card"><div class="card-head"><div><h4>Como usar esta área</h4>
      <small>Fluxo recomendado</small></div></div><div class="data-advanced-note">
      <b>1.</b> Usa a Caixa de Entrada para perceber o que está pendente. <b>2.</b> Corrige em Qualidade. <b>3.</b> Usa Importar ` +
      `e Ficheiros para alimentar a base. <b>4.</b> Migração fica reservada a operações especiais.</div>
      </section>
  </div></div>`;
    $$('[data-data-open]').forEach((b) => (b.onclick = () => switchDataTab(b.dataset.dataOpen)));
    $$('[data-data-issue]').forEach((b) => {
      const issue = issues.find((x) => String(x.id) === String(b.dataset.dataIssue));
      b.onclick = () => issue && openDataHealthTarget(issue);
    });
  }

  function mountDataAreaShell() {
    const view = $('#view'),
      legacyHead = view.querySelector(':scope > .page-head'),
      legacyActions = legacyHead?.querySelector('.actions') || null;
    if (legacyHead) legacyHead.remove();
    view.classList.add('data-area-view');
    view.insertAdjacentHTML('afterbegin', dataAreaShell(dataActiveTab));
    const slot = $('#dataContextActions');
    if (legacyActions && slot) slot.append(legacyActions);
    else slot?.remove();
    $$('[data-data-tab]').forEach((b) => (b.onclick = () => switchDataTab(b.dataset.dataTab)));
  }

  async function switchDataTab(tab) {
    if (!validDataTab(tab) || tab === dataActiveTab) return;
    dataActiveTab = tab;
    setUiFilter('dataTab', tab);
    const view = $('#view');
    view.setAttribute('aria-busy', 'true');
    view.classList.remove('data-area-view');
    view.innerHTML = '<div class="loading-state" aria-label="A carregar"></div>';
    try {
      await renderData(dataActiveTab, activeScope);
    } catch (e) {
      if (e?.name === 'AbortError' || !pageActive()) return;
      view.innerHTML = `<div class="card bad"><b>Não foi possível abrir esta secção de Dados.</b><br><small>${esc(e.message)}</small></div>`;
    } finally {
      view.setAttribute('aria-busy', 'false');
    }
  }

  async function renderData(tab = '', scope = null) {
    if (scope) {
      activeScope = scope;
      scope.onCleanup?.(() => {
        if (activeScope === scope) activeScope = null;
      });
    }
    if (tab && validDataTab(tab)) dataActiveTab = tab;
    if (!pageActive()) return;
    if (!validDataTab(dataActiveTab)) dataActiveTab = 'inbox';
    setUiFilter('dataTab', dataActiveTab);
    const view = $('#view');
    view.classList.remove('data-area-view');
    if (dataActiveTab === 'inbox') await renderDataInbox();
    else
      await (
        { quality: renderDataHealth, import: renderImports, files: renderFiles, migration: renderMigration }[
          dataActiveTab
        ] || renderDataInbox
      )();
    mountDataAreaShell();
  }

  async function renderDataHealth() {
    const r = await pageApi('/data-health');
    if (!pageActive()) return;
    const issues = r.issues || [],
      types = Object.keys(r.byType || {}).sort();
    $('#view').innerHTML = `<div class="page-head"><div><h3>Saúde dos Dados</h3>
        <p>Qualidade, duplicados, campos incompletos e relações que merecem atenção.</p></div><div
        class="actions"><button class="btn" id="healthExport">Exportar CSV</button><button
        class="btn primary" id="healthRefresh">Voltar a analisar</button></div></div>
    <div class="health-score-layout"><section
      class="health-score-card ${r.score >= 90 ? 'excellent' : r.score >= 70 ? 'good-score' : r.score >= 50 ? 'warn-score' : 'bad-score'}">
      <div class="health-score-ring" style="--score:${r.score}"><b>${r.score}</b><span>/100</span></div><div>
      <h4>${r.score >= 90 ? 'Base muito saudável' : r.score >= 70 ? 'Boa base, com pontos a rever' : r.score >= 50 ? 'Convém limpar alguns dados' : 'Existem problemas importantes'}</h4>
      <p>${__pl(r.total, 'ponto encontrado', 'pontos encontrados')} na análise atual.</p></div></section>
    <div class="kpis kpis4"><div class="kpi"><span>Críticos</span><b
      class="${r.bySeverity?.critical ? 'bad' : ''}">${r.bySeverity?.critical || 0}</b></div><div
      class="kpi"><span>Altos</span><b
      class="${r.bySeverity?.high ? 'bad' : ''}">${r.bySeverity?.high || 0}</b></div><div class="kpi">
      <span>Médios</span><b>${r.bySeverity?.medium || 0}</b></div><div class="kpi">
      <span>Baixos</span><b>${r.bySeverity?.low || 0}</b></div></div></div>
    <div class="toolbar health-toolbar"><input id="healthQ"
      placeholder="Pesquisar problema, Feira, trabalhador..."><select id="healthSeverity"><option
      value="">Todas as prioridades</option><option value="critical">Crítico</option><option
      value="high">Alto</option><option value="medium">Médio</option><option value="low">Baixo</option>
      </select><select id="healthType"><option value="">Todas as áreas</option>${types
        .map(
          (x) => `<option
      value="${esc(x)}">${esc(x)} (${r.byType[x]})</option>`,
        )
        .join('')}</select></div>
    <div class="health-area-strip">${Object.entries(r.byType || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([k, v]) => `<button data-health-area="${esc(k)}"><b>${v}</b><span>${esc(k)}</span></button>`)
      .join('')}</div><div id="healthList" class="health-issues"></div>`;
    const rank = { critical: 0, high: 1, medium: 2, low: 3 };
    let currentRows = [];
    const paint = () => {
      const q = $('#healthQ').value.toLowerCase(),
        sev = $('#healthSeverity').value,
        tp = $('#healthType').value;
      currentRows = issues
        .filter(
          (x) =>
            (!sev || x.severity === sev) &&
            (!tp || x.entityType === tp) &&
            `${x.title || ''} ${x.detail || ''} ${x.entityType || ''}`.toLowerCase().includes(q),
        )
        .sort((a, b) => rank[a.severity] - rank[b.severity]);
      $('#healthList').innerHTML =
        currentRows
          .map(
            (x) =>
              `<article class="health-issue ${x.severity}"><div
                class="health-severity">${{ critical: 'CRÍTICO', high: 'ALTO', medium: 'MÉDIO', low: 'BAIXO' }[x.severity] || x.severity}</div>
                <div><b>${esc(x.title)}</b><p>${esc(x.detail || '')}</p>
                <small>${esc(x.entityType)}${x.entityId ? ` · ${esc(x.entityId)}` : ''}</small></div><button
                class="btn" data-health-open="${esc(x.id)}">Rever</button></article>`,
          )
          .join('') || '<div class="empty good">Sem problemas para os filtros atuais.</div>';
      $$('[data-health-open]').forEach((b) => {
        const x = issues.find((v) => v.id === b.dataset.healthOpen);
        b.onclick = () => openDataHealthTarget(x);
      });
    };
    paintOnInput($('#healthQ'), paint);
    $('#healthSeverity').onchange = paint;
    $('#healthType').onchange = paint;
    $$('[data-health-area]').forEach(
      (b) =>
        (b.onclick = () => {
          $('#healthType').value = b.dataset.healthArea;
          paint();
        }),
    );
    $('#healthRefresh').onclick = () => {
      dataActiveTab = 'quality';
      renderData('quality', activeScope);
    };
    $('#healthExport').onclick = () => {
      const rows = [
        ['Prioridade', 'Área', 'Título', 'Detalhe', 'ID'],
        ...currentRows.map((x) => [x.severity, x.entityType, x.title, x.detail, x.entityId]),
      ];
      downloadText(
        `stand-logistics-saude-dados-${new Date().toISOString().slice(0, 10)}.csv`,
        '\ufeff' + rows.map((row) => row.map(csvCell).join(';')).join('\r\n'),
        'text/csv;charset=utf-8',
      );
    };
    paint();
  }

  async function renderReports(scope = null) {
    if (scope) {
      activeScope = scope;
      scope.onCleanup?.(() => {
        if (activeScope === scope) activeScope = null;
      });
    }
    if (!pageActive()) return;
    const first = await pageApi('/analytics');
    if (!pageActive()) return;
    const years = first.years || [String(new Date().getFullYear())],
      defaultYear = uiFilter('analyticsYear', first.year || years[0]),
      load = async (y) => (y === first.year ? first : pageApi('/analytics?year=' + encodeURIComponent(y)));
    $('#view').innerHTML = `<div class="page-head"><div><h3>Análises & Inteligência Operacional</h3>
        <p>Custos, fornecedores, tendências, previsões indicativas e situações que merecem atenção.</p></div>
        <div class="actions"><button class="btn" id="analyticsExport">Exportar CSV</button><select
        id="analyticsYear">${years
          .map(
            (y) => `<option
        ${String(y) === String(defaultYear) ? 'selected' : ''}>${y}</option>`,
          )
          .join('')}</select></div></div>
        <div id="analyticsHost"></div>`;
    let current = first;
    if (String(defaultYear) !== String(first.year)) current = await load(defaultYear);
    const delta = (v) => (v == null ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`);
    const paint = async () => {
      const y = $('#analyticsYear').value;
      setUiFilter('analyticsYear', y);
      current = await load(y);
      if (!pageActive()) return;
      const t = current.totals || {},
        maxMonth = Math.max(1, ...(current.monthly || []).map((x) => x.spent + x.adjudicated)),
        maxCat = Math.max(1, ...(current.categories || []).map((x) => x.total));
      $('#analyticsHost').innerHTML = `
    <div class="kpis"><div class="kpi">
      <span>Feiras</span><b>${current.fairs?.length || 0}</b><small>${delta(current.yearChange?.fairs)} vs ${current.previousYear}</small>
      </div><div class="kpi">
      <span>Gasto</span><b>${euro(t.spent)}</b><small>${delta(current.yearChange?.spent)} vs ${current.previousYear}</small>
      </div><div class="kpi"><span>Adjudicado</span><b>${euro(t.adjudicated)}</b></div><div class="kpi">
      <span>Orçamento</span><b>${euro(t.budget)}</b></div><div class="kpi"><span>Saldo</span><b
      class="${t.variance < 0 ? 'bad' : 'good'}">${euro(t.variance)}</b></div></div>
    <div class="analytics-grid"><section class="card analytics-wide"><div class="card-head"><div>
      <h4>Evolução mensal</h4><small>Gasto + adjudicado no ano selecionado</small></div></div><div
      class="month-bars">${(current.monthly || [])
        .map(
          (x) => `<div>
      <span>${new Date(2000, x.month - 1, 1).toLocaleDateString('pt-PT', { month: 'short' })}</span><div
      class="bar-track"><i style="height:${Math.max(2, ((x.spent + x.adjudicated) / maxMonth) * 100)}%"></i>
      </div><b>${euro(x.spent + x.adjudicated)}</b><small>${__pl(x.fairs, 'feira', 'feiras')}</small>
      </div>`,
        )
        .join('')}</div></section>
    <section class="card"><h4>Indicadores médios</h4><div class="detail-list"><div>
      <span>Gasto médio / Feira</span><b>${euro(t.avgSpentPerFair)}</b></div><div>
      <span>Gasto médio / Projeto</span><b>${euro(t.avgSpentPerProject)}</b></div><div>
      <span>Projetos</span><b>${t.projects || 0}</b></div><div><span>Viagens</span><b>${t.travel || 0}</b>
      </div><div>
      <span>Amostra histórica</span><b>${__pl(current.historical?.sample || 0, 'Feira', 'Feiras')}</b></div>
      </div></section>
    <section class="card analytics-wide"><div class="card-head"><h4>Inteligência operacional</h4><span class="tag">${current.insights?.length || 0} sinal(is)</span></div><div class="insight-list">${
      (current.insights || [])
        .slice(0, 14)
        .map(
          (x, i) =>
            `<div class="insight ${x.severity}">
              <span>${x.severity === 'high' ? '!' : x.severity === 'medium' ? '•' : 'i'}</span><div>
              <b>${esc(x.title)}</b><small>${esc(x.detail)}</small></div>${
                x.fairId
                  ? `<button class="btn"
              data-insight-fair="${esc(x.fairId)}">Abrir Feira</button>`
                  : ''
              }</div>`,
        )
        .join('') ||
      '<div class="empty good">Ainda não há sinais suficientes. À medida que utilizares o programa, esta área ganha contexto.</div>'
    }</div></section>
    <section class="card"><h4>Categorias de custo</h4><div class="rank-bars">${
      (current.categories || [])
        .slice(0, 10)
        .map(
          (x) =>
            `<div><span>${esc(x.name)}</span><div><i style="width:${(x.total / maxCat) * 100}%"></i></div><b>${euro(x.total)}</b></div>`,
        )
        .join('') || '<div class="empty">Sem custos.</div>'
    }</div></section>
    <section class="card"><h4>Fornecedores</h4>${
      (current.suppliers || [])
        .slice(0, 10)
        .map(
          (x, i) =>
            `<div class="report-rank"><span>${i + 1}</span><div>
              <b>${esc(x.name)}</b><small>${__pl(x.fairs, 'Feira', 'Feiras')} · ${__pl(x.count, 'lançamento', 'lançamentos')}</small>
              </div><strong>${euro(x.total)}</strong></div>`,
        )
        .join('') || '<div class="empty">Sem fornecedores com custos.</div>'
    }</section>
    <section class="card analytics-wide"><div class="card-head"><div>
      <h4>Previsões indicativas de Feiras ativas</h4>
      <small>Baseadas apenas no histórico existente; não substituem orçamento/adjudicações.</small></div>
      </div><div class="forecast-table"><div class="forecast-row head">
      <span>Feira</span><span>Comprometido</span><span>Estimativa</span><span>Orçamento</span><span>Confiança</span>
      </div>${
        (current.forecasts || [])
          .map(
            (x) =>
              `<div class="forecast-row">
      <span><b>${esc(x.name)}</b><small>${fmtDate(x.date)} · ${__pl(x.projects, 'projeto', 'projetos')}</small></span>` +
              `<span>${euro(x.committed)}</span><span><b>${euro(x.estimate)}</b><small>${esc(x.basis)}</small></span><span
      class="${x.deltaBudget != null && x.deltaBudget < 0 ? 'bad' : ''}">${x.budget ? euro(x.budget) : '—'}</span><span><span
      class="tag">${esc(x.confidence)}</span><small>${__pl(x.sample, 'Feira', 'Feiras')} históricas</small></span>
      </div>`,
          )
          .join('') || '<div class="empty">Ainda sem histórico suficiente para estimativas.</div>'
      }</div>
      </section>
    <section class="card analytics-wide"><h4>Feiras · ${esc(current.year)}</h4><div class="table"><div
      class="row head analytics-fair-row">
      <span>Feira</span><span>Projetos / Equipa</span><span>Orçamento</span><span>Comprometido</span><span>Saldo</span>
      </div>${
        (current.fairs || [])
          .map(
            (x) => `<div class="row analytics-fair-row">
      <span><b>${esc(x.name)}</b><small>${esc(x.city)} · ${fmtDate(x.date)}</small></span><span>${x.projects} / ${x.team}</span><span>${euro(x.budget)}</span><span>${euro(x.committed)}</span><span
      class="${x.variance < 0 ? 'bad' : 'good'}">${euro(x.variance)}</span>
      </div>`,
          )
          .join('') || '<div class="empty">Sem Feiras no ano.</div>'
      }</div></section></div>`;
      $$('[data-insight-fair]').forEach(
        (b) =>
          (b.onclick = async () => {
            await go('fairs');
            openFairDetail(b.dataset.insightFair);
          }),
      );
    };
    $('#analyticsYear').onchange = paint;
    $('#analyticsExport').onclick = () => {
      const rows = [
        [
          'Feira',
          'Cidade',
          'Data',
          'Projetos',
          'Equipa',
          'Orçamento',
          'Gasto',
          'Adjudicado',
          'Comprometido',
          'Saldo',
        ],
        ...(current.fairs || []).map((x) => [
          x.name,
          x.city,
          x.date,
          x.projects,
          x.team,
          x.budget,
          x.spent,
          x.adjudicated,
          x.committed,
          x.variance,
        ]),
      ];
      downloadText(
        `stand-logistics-analises-${current.year}.csv`,
        '\ufeff' + rows.map((row) => row.map(csvCell).join(';')).join('\r\n'),
        'text/csv;charset=utf-8',
      );
    };
    await paint();
  }
  return {
    renderData,
    renderReports,
    setDataTab(tab) {
      if (validDataTab(tab)) dataActiveTab = tab;
    },
    getDataTab() {
      return dataActiveTab;
    },
    dispose() {
      activeScope = null;
    },
  };
}
