import { dataAreaShell, validDataTab } from './data-area.js';
import { __pl } from './fair-page/pl.js';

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
    if (x.entityType === 'document') {
      setUiFilter('teamTab', 'people');
      await go('team');
      if (x.workerId) return workerProfile(x.workerId);
      return;
    }
    const page =
      {
        project: 'projects',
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
    <section class="card"><div class="card-head"><div><h4>💾 Cópia de segurança</h4>
      <small>Base de dados + anexos num ZIP, para guardar numa pen, NAS ou nuvem.</small></div></div>
      <div class="data-backup-actions"><button class="btn primary" id="dataExportBackup">⬇ Exportar cópia (ZIP)</button>` +
      `<button class="btn" id="dataOpenBackups">Ver backups</button></div>
      <div class="data-advanced-note">O programa faz um backup automático por dia. Para repor um backup: Definições › Backups › Restaurar.</div>
      </section>
    <section class="card" id="dataDirCard"></section>
  </div></div>`;
    import('./data-dir-card.js')
      .then((m) => m.mountDataDirCard($('#dataDirCard'), { api, esc, toast: ctx.toast }))
      .catch(() => {});
    $$('[data-data-open]').forEach((b) => (b.onclick = () => switchDataTab(b.dataset.dataOpen)));
    if ($('#dataOpenBackups')) $('#dataOpenBackups').onclick = () => ctx.go?.('settings');
    if ($('#dataExportBackup'))
      $('#dataExportBackup').onclick = async () => {
        try {
          (ctx.toast || (() => {}))('A criar backup…');
          await api('/backup', { method: 'POST' });
          const name = (await api('/backups')).items?.[0]?.name;
          const r = await api('/backup/download-ticket', { method: 'POST', json: { name } });
          const a = document.createElement('a');
          a.href = `/api/backup/download?ticket=${encodeURIComponent(r.ticket)}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          (ctx.toast || (() => {}))('A descarregar o backup (ZIP): escolhe onde o guardar.');
        } catch (e) {
          (ctx.toast || (() => {}))('Não foi possível exportar (só administradores): ' + (e?.message || e));
        }
      };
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
    const [{ renderAnalyticsDashboardHtml }, first] = await Promise.all([
      import('./analytics-view.js'),
      pageApi('/analytics'),
    ]);
    if (!pageActive()) return;
    const curYr = String(new Date().getFullYear());
    const yearsSet = new Set(
      [...(first.years || []), first.year || curYr, curYr].filter(Boolean).map(String),
    );
    const years = [...yearsSet].sort().reverse(),
      defaultYear = uiFilter('analyticsYear', first.year || years[0]),
      load = async (y) =>
        String(y) === String(first.year) ? first : pageApi('/analytics?year=' + encodeURIComponent(y));
    $('#view').innerHTML =
      `<div class="page-head an-page-head"><div><h3>📊 Análises & Inteligência Operacional</h3>
        <p>Visão executiva anual de orçamentos, custos, faturação, fornecedores, clientes e previsões por Feira.</p></div>
        <div class="actions an-head-actions">
          <div class="year-stepper an-year-stepper">
            <button type="button" class="btn" id="anYearPrev" title="Ano anterior">‹</button>
            <select id="analyticsYear" aria-label="Ano em análise">${years
              .map(
                (y) =>
                  `<option value="${esc(y)}" ${String(y) === String(defaultYear) ? 'selected' : ''}>${esc(y)}</option>`,
              )
              .join('')}</select>
            <button type="button" class="btn" id="anYearNext" title="Ano seguinte">›</button>
          </div>
          <button class="btn primary" id="analyticsExport">📊 Exportar CSV</button>
        </div></div>
        <div id="analyticsHost"></div>`;
    let current = first;
    if (String(defaultYear) !== String(first.year)) current = await load(defaultYear);
    const paint = async () => {
      const y = $('#analyticsYear').value;
      setUiFilter('analyticsYear', y);
      current = await load(y);
      if (!pageActive()) return;
      $('#analyticsHost').innerHTML = renderAnalyticsDashboardHtml(current, { esc, euro, fmtDate });
      $$('[data-insight-fair]').forEach(
        (b) =>
          (b.onclick = async () => {
            await go('fairs');
            openFairDetail(b.dataset.insightFair);
          }),
      );
    };
    const stepYear = (deltaYear) => {
      const curVal = Number($('#analyticsYear').value) || Number(curYr);
      const nextVal = String(curVal + deltaYear);
      const sel = $('#analyticsYear');
      if (![...sel.options].some((o) => o.value === nextVal)) {
        const opt = document.createElement('option');
        opt.value = nextVal;
        opt.textContent = nextVal;
        sel.appendChild(opt);
      }
      sel.value = nextVal;
      paint();
    };
    $('#anYearPrev').onclick = () => stepYear(-1);
    $('#anYearNext').onclick = () => stepYear(1);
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
