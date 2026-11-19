import { renderTodayNow, renderTodayFocusFair, todayOperationalHeadline } from './operational-ui.js';
import { todayInsightsHtml, todayActivityHtml } from './execution-polish.js';
import { selectTodayFairCards } from './review-polish.js';
import { esc, fmtDate } from './core-ui.js';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;

export function createTodayPage(ctx) {
  const {
    $,
    $$,
    api,
    setUiFilter,
    go,
    openQuickCreate,
    exportOperationalData,
    globalBulkModal,
    toast,
    openFairDetail,
    workerProfile,
    getUser,
    getCurrent,
    setAutomationBadgeData,
  } = ctx;
  let todayHorizon = 7,
    activeScope = null;
  const severityRank = (s) =>
    ({ critical: 0, high: 1, medium: 2, low: 3 })[String(s || '').toLowerCase()] ?? 9;
  const alertLabel = (s) => ({ critical: 'Crítico', high: 'Alto', medium: 'Médio', low: 'Baixo' })[s] || s;
  const pageActive = () => !activeScope || activeScope.active();
  function automationSnoozed(x) {
    return x?.status === 'snoozed' && x.snoozedUntil && new Date(x.snoozedUntil) > new Date();
  }
  async function openAutomationTarget(x) {
    if (x?.fairId) {
      await go('fairs');
      return openFairDetail(x.fairId);
    }
    if (x?.type === 'document') {
      await go('documents');
      return;
    }
    if (x?.type === 'travel' || x?.type === 'accommodation') {
      await go('travel');
      return;
    }
    if (/^(invoice|rfq|budget)$/.test(x?.type)) {
      await go(x.type);
      return;
    }
    if (x?.workerId) {
      await go('workers');
      return workerProfile(x.workerId);
    }
    await go('alerts');
  }
  async function renderToday(scope = null) {
    if (scope) {
      activeScope = scope;
      scope.onCleanup?.(() => {
        if (activeScope === scope) activeScope = null;
      });
    }
    const opt = activeScope?.signal ? { signal: activeScope.signal } : {},
      workspace = await api('/operations/today?limit=50&days=7', opt);
    if (!pageActive()) return;
    const command = workspace.command || { summary: {}, fairs: [], queue: [] },
      automationEvents = workspace.automation?.events || [],
      summary = workspace.automation?.summary || {},
      events = workspace.agenda || [],
      fm = new Map((command.fairs || []).map((x) => [String(x.fairId), x]));
    setAutomationBadgeData({ summary });
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const end = new Date(today.getTime() + Math.max(0, todayHorizon - 1) * 864e5);
    const range = events.filter((e) => {
      const dt = new Date(String(e.date || '').slice(0, 10) + 'T12:00:00');
      return !Number.isNaN(dt.getTime()) && dt >= today && dt <= end;
    });
    const activeToday = workspace.activeToday || [],
      pendingTravel = Number(workspace.stats?.pendingTravel || 0),
      openTasks = Number(workspace.stats?.openPoints || 0);
    const priorities = automationEvents
      .filter((x) => x.status !== 'resolved' && !automationSnoozed(x))
      .sort(
        (a, b) =>
          severityRank(a.severity) - severityRank(b.severity) ||
          String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')) ||
          String(b.lastSeenAt || '').localeCompare(String(a.lastSeenAt || '')),
      );
    const headline = todayOperationalHeadline(command),
      focusFair =
        (command.fairs || []).find((x) => x.readiness === 'critical') ||
        (command.fairs || []).find((x) => x.readiness === 'attention') ||
        (command.fairs || [])[0],
      followUp = priorities.slice(5, 10),
      todayFairCards = selectTodayFairCards(command.fairs || [], 6),
      visibleFairIds = new Set(todayFairCards.selected.map((x) => String(x.fairId))),
      unmappedActiveToday = activeToday.filter((x) => !visibleFairIds.has(String(x.fairId)));
    $('#view').innerHTML =
      `<div class="page-head"><div><h3>Centro Operacional · Hoje</h3>
        <p>${today.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · o que precisa de atenção, por ordem.</p>
        </div><div
        class="actions">${getUser()?.role !== 'viewer' ? '<button class="btn" id="todayEvaluate">↻ Verificar alertas</button>' : ''}<button
        class="btn" id="todayExport">Exportar</button><button class="btn"
        id="todayBulk">Operações em massa</button><button class="btn primary"
        id="todayQuick">＋ Registo rápido</button><div class="today-switch"><button
        class="${todayHorizon === 1 ? 'active' : ''}" data-horizon="1">Hoje</button><button
        class="${todayHorizon === 3 ? 'active' : ''}" data-horizon="3">3 dias</button><button
        class="${todayHorizon === 7 ? 'active' : ''}" data-horizon="7">7 dias</button></div></div></div>
    <div class="today-operational-headline ${headline.tone}"><div><span></span><div>
      <b>${esc(headline.title)}</b><small>${esc(headline.detail)}</small></div></div>
      <strong>${__pl(command.summary?.openActions || 0, 'ação aberta', 'ações abertas')}</strong></div>
    <div class="today-command-grid">${renderTodayNow(command.queue || [], { esc, fmtDate, viewer: getUser()?.role === 'viewer' })}${renderTodayFocusFair(focusFair, { esc, fmtDate })}</div>
    <div class="kpis today-kpis-compact"><button type="button" class="kpi today-kpi-action"
      data-today-route="fairs"><span>Feiras hoje</span><b>${activeToday.length}</b><small>Abrir Feiras</small></button><button
      type="button" class="kpi today-kpi-action"
      data-today-route="planning"><span>Agenda</span><b>${range.length}</b><small>${__pl(todayHorizon, 'dia', 'dias')} · abrir</small></button><button
      type="button" class="kpi today-kpi-action" data-today-route="alerts"><span>Críticos/altos</span><b
      class="${summary.critical ? 'bad' : ''}">${summary.critical || 0}</b><small>${__pl(summary.open || 0, 'alerta', 'alertas')}</small></button><button
      type="button" class="kpi today-kpi-action"
      data-today-route="travel"><span>Bilhetes por confirmar</span><b>${pendingTravel}</b><small>Abrir viagens</small></button><button
      type="button" class="kpi today-kpi-action"
      data-today-route="planning-points"><span>Pontos abertos</span><b>${openTasks}</b><small>Ver no Planeamento</small></button>
      </div>
    <section class="card command-center-card"><div class="card-head"><div><h4>Feiras a acompanhar</h4>
      <small>Primeiro aparecem as Feiras críticas/em atenção; as estáveis ficam em segundo plano.</small>
      </div><div class="today-fair-summary"><span
      class="tag">${__pl(command.summary?.readyFairs || 0, 'pronta', 'prontas')} · ${command.summary?.attentionFairs || 0} ` +
      `atenção · ${__pl(command.summary?.criticalFairs || 0, 'crítica', 'críticas')}</span>${
        todayFairCards.hiddenReady
          ? `<small
      class="today-fair-hidden">+ ${todayFairCards.hiddenReady} estável(eis) fora desta vista</small>`
          : ''
      }</div>
      </div><div class="command-fair-grid">${
        todayFairCards.selected
          .map(
            (f) =>
              `<button
      class="command-fair ${f.readiness} ${f.readiness === 'ready' ? 'is-secondary' : ''}"
      data-command-fair="${esc(f.fairId)}"><span><b>${esc(f.name)}</b>` +
              `<small>${f.days == null ? 'Sem data' : f.days < 0 ? 'Em curso / iniciada' : f.days === 0 ? 'Começa hoje' : `em ${__pl(f.days, 'dia', 'dias')}`}</small>` +
              `</span><strong>${f.score}%</strong>
      <div><i style="width:${f.score}%"></i></div>
      <small>${__pl(f.critical, 'crítico', 'críticos')} · ${__pl(f.pendingTravel, 'bilhete', 'bilhetes')} ` +
              `· ${f.missingStay + f.missingRoom} alojamento/quarto · ${__pl(f.openPoints, 'ponto', 'pontos')}${
                f.capaTotal ? ` · ` + `Capa ${f.capaDone}/${f.capaTotal}` : ''
              }</small></button>`,
          )
          .join('') || '<div class="empty">Sem Feiras ativas.</div>'
      }</div>
      </section>
    <div class="ops-layout"><section class="card"><div class="card-head"><div><h4>Agenda operacional</h4>
      <small>${fmtDate(today.toISOString().slice(0, 10))} → ${fmtDate(end.toISOString().slice(0, 10))}</small>
      </div><button class="btn" id="todayPlanning">Planeamento</button></div><div
      class="ops-agenda">${
        range.length
          ? range
              .map(
                (e) => `<div class="ops-event ${e.severity || ''}">
      <time>${fmtDate(e.date)}</time><span
      class="event-icon">${{ fair: '🌍', travel: '✈️', stay: '🏨', truck: '🚚', task: '✓', requirement: '📋', document: '📄' }[e.type] || '•'}</span>
      <div><b>${esc(e.title)}</b><small>${esc(fm.get(String(e.fairId))?.name || e.meta || '')}</small>
      </div>${
        e.type === 'task'
          ? `<button class="btn"
      data-quick-task="${esc(e.id.split(':').slice(1).join(':'))}">Concluir</button>`
          : e.type === 'requirement'
            ? `<button
      class="btn"
      data-quick-req="${esc(e.id.split(':').slice(1).join(':'))}">Concluir</button>`
            : ''
      }</div>`,
              )
              .join('')
          : '<div class="empty">Sem movimentos neste período.</div>'
      }</div>
      </section>
      <section class="card"><div class="card-head"><div><h4>A acompanhar</h4>
        <small>${followUp.length ? `${__pl(followUp.length, 'prioridade', 'prioridades')} depois da fila principal` : 'Sem prioridades adicionais neste momento'}</small>
        </div><button class="btn" id="todayAlerts">Todos</button></div><div
        class="today-alert-list">${
          followUp
            .map(
              (a) => `<div class="today-alert ${a.severity}">
        <span>${alertLabel(a.severity || 'medium')}</span><div>
        <b>${esc(a.title || 'Alerta')}</b><small>${esc(a.meta || '')}${a.dueDate ? ` · ${fmtDate(a.dueDate)}` : ''}</small>
        </div><div class="actions compact">${
          a.fairId || a.workerId
            ? `<button class="btn"
        data-open-auto="${esc(a.id)}">Abrir</button>`
            : ''
        }${
          getUser()?.role !== 'viewer' && ['task', 'requirement'].includes(a.type)
            ? `<button
        class="btn primary"
        data-complete-auto="${esc(a.id)}">Concluir</button>`
            : ''
        }${
          getUser()?.role !== 'viewer'
            ? `<button
        class="btn" data-snooze-auto="${esc(a.id)}">+1d</button><button class="btn"
        data-resolve-auto="${esc(a.id)}">Resolver</button>`
            : ''
        }</div>
        </div>`,
            )
            .join('') || '<div class="empty good">Nada adicional para acompanhar.</div>'
        }</div></section>
        </div>
    ${
      unmappedActiveToday.length
        ? `<section class="card" style="margin-top:10px">
      <h4>Outras Feiras em operação hoje</h4><div class="active-fairs">${unmappedActiveToday
        .map(
          (f) => `<div>
      <b>${esc(f.name)}</b><span>${esc([f.city, f.venue].filter(Boolean).join(' · '))}</span><small>${fmtDate(f.start)} → ${fmtDate(f.end)}</small><button
      class="btn" data-today-fair="${esc(f.fairId)}">Abrir</button></div>`,
        )
        .join('')}</div>
      </section>`
        : ''
    }`;
    $$('[data-horizon]').forEach(
      (b) =>
        (b.onclick = () => {
          todayHorizon = Number(b.dataset.horizon);
          renderToday(activeScope);
        }),
    );
    $$('[data-today-route]').forEach(
      (b) =>
        (b.onclick = () => {
          const route = b.dataset.todayRoute;
          if (route === 'planning-points') {
            setUiFilter('planType', 'task');
            setUiFilter('planWindow', '');
            return go('planning');
          }
          go(route);
        }),
    );
    $('#todayPlanning').onclick = () => go('planning');
    $('#todayAlerts').onclick = () => go('alerts');
    $('#todayQuick').onclick = () => openQuickCreate();
    $('#todayExport').onclick = () => exportOperationalData();
    $('#todayBulk').onclick = () => globalBulkModal();
    if ($('#todayEvaluate'))
      $('#todayEvaluate').onclick = async () => {
        const b = $('#todayEvaluate');
        b.disabled = true;
        b.textContent = 'A verificar…';
        try {
          await api('/automations/evaluate', { method: 'POST' });
          toast('Alertas atualizados');
          renderToday(activeScope);
        } catch (e) {
          toast(e.message);
          b.disabled = false;
          b.textContent = '↻ Verificar alertas';
        }
      };
    $$('[data-now-open]').forEach(
      (b) =>
        (b.onclick = () => {
          const x = automationEvents.find((a) => String(a.id) === String(b.dataset.nowOpen)),
            q = (command.queue || []).find((a) => String(a.id) === String(b.dataset.nowOpen));
          if (x) return openAutomationTarget(x);
          if (q?.fairId) {
            go('fairs').then(() => openFairDetail(q.fairId));
            return;
          }
          if (q?.target) go(q.target);
        }),
    );
    $$('[data-now-complete]').forEach(
      (b) =>
        (b.onclick = async () => {
          const q = (command.queue || []).find((x) => String(x.id) === String(b.dataset.nowComplete));
          if (!q?.entityId) return;
          await api('/operations/action', {
            method: 'POST',
            json: { entityType: q.type, entityId: q.entityId, action: 'complete' },
          });
          await api('/automations/evaluate', { method: 'POST' }).catch(() => null);
          toast(q.type === 'task' ? 'Tarefa concluída' : 'Requisito concluído');
          renderToday(activeScope);
        }),
    );
    $$('[data-now-snooze]').forEach(
      (b) =>
        (b.onclick = async () => {
          await api('/automations/events/' + encodeURIComponent(b.dataset.nowSnooze) + '/action', {
            method: 'POST',
            json: { action: 'snooze', until: new Date(Date.now() + 864e5).toISOString() },
          });
          toast('Prioridade adiada 1 dia');
          renderToday(activeScope);
        }),
    );
    $$('[data-quick-task]').forEach(
      (b) =>
        (b.onclick = async () => {
          await api('/operations/action', {
            method: 'POST',
            json: { entityType: 'task', entityId: b.dataset.quickTask, action: 'complete' },
          });
          toast('Tarefa concluída');
          renderToday(activeScope);
        }),
    );
    $$('[data-quick-req]').forEach(
      (b) =>
        (b.onclick = async () => {
          await api('/operations/action', {
            method: 'POST',
            json: { entityType: 'requirement', entityId: b.dataset.quickReq, action: 'complete' },
          });
          toast('Requisito concluído');
          renderToday(activeScope);
        }),
    );
    $$('[data-resolve-auto]').forEach(
      (b) =>
        (b.onclick = async () => {
          await api('/automations/events/' + encodeURIComponent(b.dataset.resolveAuto) + '/action', {
            method: 'POST',
            json: { action: 'resolve' },
          });
          renderToday(activeScope);
        }),
    );
    $$('[data-snooze-auto]').forEach(
      (b) =>
        (b.onclick = async () => {
          await api('/automations/events/' + encodeURIComponent(b.dataset.snoozeAuto) + '/action', {
            method: 'POST',
            json: { action: 'snooze', until: new Date(Date.now() + 864e5).toISOString() },
          });
          renderToday(activeScope);
        }),
    );
    $$('[data-open-auto]').forEach(
      (b) =>
        (b.onclick = () =>
          openAutomationTarget(automationEvents.find((x) => String(x.id) === String(b.dataset.openAuto)))),
    );
    $$('[data-command-fair]').forEach(
      (b) =>
        (b.onclick = async () => {
          await go('fairs');
          openFairDetail(b.dataset.commandFair);
        }),
    );
    $$('[data-today-focus]').forEach(
      (b) =>
        (b.onclick = async () => {
          await go('fairs');
          openFairDetail(b.dataset.todayFocus);
        }),
    );
    $$('[data-complete-auto]').forEach(
      (b) =>
        (b.onclick = async () => {
          const a = automationEvents.find((x) => String(x.id) === String(b.dataset.completeAuto));
          if (!a?.entityId) return;
          await api('/operations/action', {
            method: 'POST',
            json: { entityType: a.type, entityId: a.entityId, action: 'complete' },
          });
          await api('/automations/evaluate', { method: 'POST' }).catch(() => null);
          toast(a.type === 'task' ? 'Tarefa concluída' : 'Requisito concluído');
          renderToday(activeScope);
        }),
    );
    $$('[data-today-fair]').forEach(
      (b) =>
        (b.onclick = async () => {
          await go('fairs');
          openFairDetail(b.dataset.todayFair);
        }),
    );
    const secondary = $('.today-secondary-shell details');
    let secondaryLoaded = false,
      secondaryLoading = false;
    const hydrateSecondary = async () => {
      if (secondaryLoaded || secondaryLoading || !secondary?.open) return;
      secondaryLoading = true;
      try {
        const opt = activeScope?.signal ? { signal: activeScope.signal } : {},
          [auditRes, intelRes] = await Promise.all([
            api('/audit?limit=30', opt).catch(() => ({ items: [] })),
            api('/analytics', opt).catch(() => ({ insights: [] })),
          ]);
        if (!pageActive() || getCurrent() !== 'today') return;
        const host = $('#todaySecondaryContent');
        if (!host) return;
        host.innerHTML =
          todayInsightsHtml(intelRes.insights || [], { esc }) +
          todayActivityHtml(auditRes.items || [], { esc });
        secondaryLoaded = true;
        if ($('#todayIntelligenceAll')) $('#todayIntelligenceAll').onclick = () => go('reports');
        $$('[data-smart-fair]').forEach(
          (b) =>
            (b.onclick = async () => {
              if (b.dataset.smartFair) {
                await go('fairs');
                openFairDetail(b.dataset.smartFair);
              } else go('reports');
            }),
        );
        if ($('#todayActivity')) $('#todayActivity').onclick = () => go('activity');
      } finally {
        secondaryLoading = false;
      }
    };
    secondary?.addEventListener('toggle', hydrateSecondary, { passive: true });
    activeScope?.onCleanup?.(() => secondary?.removeEventListener('toggle', hydrateSecondary));
  }
  return {
    renderToday,
    dispose() {
      activeScope = null;
    },
  };
}
