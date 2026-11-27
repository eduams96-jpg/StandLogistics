import { renderTodayNow, renderTodayFocusFair, todayOperationalHeadline } from './operational-ui.js';
import { selectTodayFairCards } from './review-polish.js';
import { esc, fmtDate } from './core-ui.js';
import { __pl } from './fair-page/pl.js';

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
    setAutomationBadgeData,
  } = ctx;
  // Cores por importância: vermelho (crítico/≤7 dias), âmbar (atenção/≤30 dias), azul (informação).
  const daysTone = (days) =>
    days == null ? '' : days <= 7 ? 'tone-bad' : days <= 30 ? 'tone-warn' : 'tone-ok';
  const countChip = (n, one, many, tone) =>
    `<span class="today-chip ${Number(n) ? tone : 'zero'}">${__pl(Number(n) || 0, one, many)}</span>`;
  const readHorizon = () => {
    try {
      const v = Number(localStorage.getItem('slTodayHorizon'));
      return [1, 3, 7, 30].includes(v) ? v : 7;
    } catch {
      return 7;
    }
  };
  let todayHorizon = readHorizon(),
    activeScope = null;
  const severityRank = (s) =>
    ({ critical: 0, high: 1, medium: 2, low: 3 })[String(s || '').toLowerCase()] ?? 9;
  const alertLabel = (s) => ({ critical: 'Crítico', high: 'Alto', medium: 'Médio', low: 'Baixo' })[s] || s;
  function automationSnoozed(x) {
    return x?.status === 'snoozed' && x.snoozedUntil && new Date(x.snoozedUntil) > new Date();
  }
  async function openAutomationTarget(x) {
    if (x?.fairId) {
      await go('fairs');
      return openFairDetail(x.fairId);
    }
    if (x?.type === 'document') {
      setUiFilter('teamTab', 'people');
      await go('team');
      if (x.workerId) return workerProfile(x.workerId);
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
    // Âmbito desta renderização: o `activeScope` do módulo é anulado na limpeza e não serve de guarda.
    const myScope = scope || activeScope,
      pageActive = () => !myScope || myScope.active();
    const opt = myScope?.signal ? { signal: myScope.signal } : {},
      [workspace, notesRes, { importanceOf }] = await Promise.all([
        api(`/operations/today?limit=50&days=${todayHorizon}`, opt),
        api('/records/note', opt).catch(() => ({ items: [] })),
        import('./today-importance.js'),
      ]);
    if (!pageActive()) return;
    const todayNotes = (notesRes?.items || [])
      .filter((n) => !n.archived)
      .sort(
        (a, b) =>
          Number(!!b.pinned) - Number(!!a.pinned) ||
          String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')),
      );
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
      otherFairs = todayFairCards.selected.filter(
        (x) => String(x.fairId) !== String(focusFair?.fairId || ''),
      ),
      visibleFairIds = new Set(todayFairCards.selected.map((x) => String(x.fairId))),
      unmappedActiveToday = activeToday.filter((x) => !visibleFairIds.has(String(x.fairId)));
    const viewer = getUser()?.role === 'viewer';
    const todayIso = new Date().toLocaleDateString('sv-SE');
    const impClass = (x, state, overBudget = false) => {
      const k = importanceOf(
        { date: String(x.date || x.dueDate || x.end || '').slice(0, 10), state, overBudget },
        todayIso,
      );
      return k === 'normal' ? '' : ` imp-${k}`;
    };
    $('#view').innerHTML =
      `<div class="page-head"><div><div class="today-title-row"><h3>Hoje</h3>` +
      `<span class="today-headline-pill ${esc(headline.tone || 'neutral')}">${esc(headline.title)}</span></div>` +
      `<p>${today.toLocaleDateString('pt-PT', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })}</p></div><div class="actions">${
        !viewer ? '<button class="btn" id="todayEvaluate">↻ Verificar alertas</button>' : ''
      }<button class="btn" id="todayExport">Exportar</button><button class="btn" id="todayBulk">` +
      `Operações em massa</button><button class="btn primary" id="todayQuick">＋ Registo rápido</button>` +
      `<div class="today-switch"><button class="${todayHorizon === 1 ? 'active' : ''}" data-horizon="1">` +
      `Hoje</button><button class="${todayHorizon === 3 ? 'active' : ''}" data-horizon="3">3 dias</button>` +
      `<button class="${todayHorizon === 7 ? 'active' : ''}" data-horizon="7">7 dias</button>` +
      `<button class="${todayHorizon === 30 ? 'active' : ''}" data-horizon="30">30 dias</button></div></div></div>
    <div class="today-summary-bar">
      <button type="button" class="today-stat-link today-kpi-action" data-today-route="fairs">
        <span class="today-stat-label">Feiras hoje</span>
        <b>${activeToday.length}</b></button>
      <button type="button" class="today-stat-link today-kpi-action" data-today-route="planning">
        <span class="today-stat-label">Agenda (${__pl(todayHorizon, 'dia', 'dias')})</span>
        <b>${range.length}</b></button>
      <button type="button" class="today-stat-link today-kpi-action ${
        summary.critical ? 'bad' : ''
      }" data-today-route="alerts">
        <span class="today-stat-label">Críticos · ${__pl(summary.open || 0, 'alerta', 'alertas')}</span>
        <b>${summary.critical || 0}</b></button>
      <button type="button" class="today-stat-link today-kpi-action ${pendingTravel ? 'warn' : ''}" data-today-route="travel">
        <span class="today-stat-label">Bilhetes por confirmar</span>
        <b>${pendingTravel}</b></button>
      <button type="button" class="today-stat-link today-kpi-action ${openTasks ? 'info' : ''}" data-today-route="planning-points">
        <span class="today-stat-label">Pontos abertos${
          focusFair?.capaTotal ? ` · Capa ${focusFair.capaDone}/${focusFair.capaTotal}` : ''
        }</span>
        <b>${openTasks}</b></button>
    </div>
    <div class="today-bento">
      <div class="today-bento-main">
        ${renderTodayNow(command.queue || [], { esc, fmtDate, viewer })}
        ${
          focusFair || otherFairs.length
            ? `<section class="today-table-card today-fairs-card"><div class="today-table-head"><div><h4>Feiras ativas</h4>
          <small>${__pl(command.summary?.readyFairs || 0, 'pronta', 'prontas')} · ${command.summary?.attentionFairs || 0}
            atenção · ${__pl(command.summary?.criticalFairs || 0, 'crítica', 'críticas')}</small>
          </div>${todayFairCards.hiddenReady ? `<small class="today-fair-hidden">+ ${todayFairCards.hiddenReady} estável(eis)</small>` : ''}</div>
          ${renderTodayFocusFair(focusFair, { esc, fmtDate, embedded: true })}
          ${
            otherFairs.length
              ? `<div class="today-fairs-list">${otherFairs
                  .map(
                    (f) => `<button type="button" class="today-fair-row" data-command-fair="${esc(f.fairId)}">
            <span class="today-fair-dot ${f.readiness}"></span>
            <span class="today-fair-name"><b>${esc(f.name)}</b><small class="${daysTone(f.days)}">${
              f.days == null
                ? 'Sem data'
                : f.days < 0
                  ? 'Em curso'
                  : f.days === 0
                    ? 'Hoje'
                    : `em ${__pl(f.days, 'dia', 'dias')}`
            }</small></span>
            <span class="today-fair-meta">${countChip(f.critical, 'crítico', 'críticos', 'bad')}${countChip(
              f.pendingTravel,
              'bilhete',
              'bilhetes',
              'warn',
            )}${countChip(f.openPoints, 'ponto', 'pontos', 'info')}</span>
            <span class="today-fair-pct ${f.readiness}">${f.score}%</span>
          </button>`,
                  )
                  .join('')}</div>`
              : ''
          }</section>`
            : ''
        }
        ${
          followUp.length
            ? `<section class="today-table-card"><div class="today-table-head"><div><h4>A acompanhar</h4>
          <small>${__pl(followUp.length, 'prioridade', 'prioridades')} depois da fila principal</small>
          </div><button class="btn compact" id="todayAlerts">Todos</button></div><div
          class="today-alert-list">${followUp
            .map(
              (
                a,
              ) => `<div class="today-alert ${a.severity}${impClass(a, a.severity === 'critical' && a.dueDate ? 'critical' : '', a.type === 'budget' && !/próximo do limite/.test(a.title || ''))}">
          <span>${alertLabel(a.severity || 'medium')}</span><div>
          <b>${esc(a.title || 'Alerta')}</b><small>${esc(a.meta || '')}${a.dueDate ? ` · ${fmtDate(a.dueDate)}` : ''}</small>
          </div><div class="actions compact">${
            a.fairId || a.workerId
              ? `<button class="btn compact" data-open-auto="${esc(a.id)}">Abrir</button>`
              : ''
          }${
            !viewer && ['task', 'requirement'].includes(a.type)
              ? `<button class="btn compact primary" data-complete-auto="${esc(a.id)}">Concluir</button>`
              : ''
          }${
            !viewer
              ? `<button class="btn compact" data-snooze-auto="${esc(a.id)}">+1d</button><button class="btn compact" data-resolve-auto="${esc(a.id)}">Resolver</button>`
              : ''
          }</div></div>`,
            )
            .join('')}</div></section>`
            : ''
        }
      </div>
      <div class="today-bento-side">
        <section class="today-table-card"><div class="today-table-head"><div><h4>Agenda · ${__pl(todayHorizon, 'dia', 'dias')}</h4>
          <small>${fmtDate(today.toISOString().slice(0, 10))} → ${fmtDate(end.toISOString().slice(0, 10))}</small>
          </div><button class="btn compact" id="todayPlanning">Planeamento →</button></div><div
          class="ops-agenda">${
            range.length
              ? range
                  .map(
                    (
                      e,
                    ) => `<div class="ops-event ${e.severity || ''}${impClass(e, e.severity === 'critical' ? 'critical' : '')}">
          <time>${fmtDate(e.date)}</time><span
          class="event-icon">${{ fair: 'F', travel: 'V', stay: 'A', truck: 'T', task: '✓', requirement: 'R', document: 'D' }[e.type] || '•'}</span>
          <div><b>${esc(e.title)}</b><small>${esc(fm.get(String(e.fairId))?.name || e.meta || '')}</small>
          </div>${
            e.type === 'task'
              ? `<button class="btn compact" data-quick-task="${esc(e.id.split(':').slice(1).join(':'))}">Concluir</button>`
              : e.type === 'requirement'
                ? `<button class="btn compact" data-quick-req="${esc(e.id.split(':').slice(1).join(':'))}">Concluir</button>`
                : ''
          }</div>`,
                  )
                  .join('')
              : '<div class="empty">Sem movimentos neste período.</div>'
          }</div></section>
        <section class="today-table-card" id="todayNotesCard">
          <div class="today-table-head">
            <div>
              <h4>📝 Bloco de Notas</h4>
              <small>${__pl(todayNotes.length, 'nota ativa', 'notas ativas')}</small>
            </div>
            <div class="actions compact">
              ${!viewer ? '<button type="button" class="btn compact" id="todayNewNoteBtn">+ Nova</button>' : ''}
              <button type="button" class="btn compact" id="todayOpenNotesBtn">Abrir</button>
            </div>
          </div>
          <div class="today-notes-list">${
            todayNotes.length
              ? todayNotes
                  .map((n) => {
                    const fName = fm.get(String(n.fairId || ''))?.name || '';
                    const preview = String(n.content || '')
                      .trim()
                      .replace(/\s+/g, ' ')
                      .slice(0, 72);
                    return `<button type="button" class="today-note-item" data-today-note="${esc(n.id)}" data-today-note-fair="${esc(n.fairId || '')}">
                      <div class="today-note-top">
                        <span class="today-note-title">${n.pinned ? '📌 ' : ''}${esc(n.title || 'Sem título')}</span>
                        <small>${fmtDate((n.updatedAt || '').slice(0, 10)) || ''}</small>
                      </div>
                      ${fName ? `<span class="today-note-fair">🌍 ${esc(fName)}</span>` : ''}
                      <span class="today-note-preview">${esc(preview || 'Nota vazia...')}</span>
                    </button>`;
                  })
                  .join('')
              : '<div class="empty">Sem notas guardadas ainda.</div>'
          }</div>
        </section>
      </div>
    </div>
    ${
      unmappedActiveToday.length
        ? `<section class="today-table-card ux-stack-gap">
      <div class="today-table-head"><h4>Outras Feiras em operação hoje</h4></div><div class="active-fairs">${unmappedActiveToday
        .map(
          (f) => `<div class="${impClass({ date: f.end }).trim()}">
      <b>${esc(f.name)}</b><span>${esc([f.city, f.venue].filter(Boolean).join(' · '))}</span><small>${fmtDate(f.start)} → ${fmtDate(f.end)}</small><button
      class="btn compact" data-today-fair="${esc(f.fairId)}">Abrir</button></div>`,
        )
        .join('')}</div>
      </section>`
        : ''
    }`;
    $$('[data-horizon]').forEach(
      (b) =>
        (b.onclick = () => {
          todayHorizon = Number(b.dataset.horizon);
          try {
            localStorage.setItem('slTodayHorizon', String(todayHorizon));
          } catch {}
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
    const openNotesPad = async (fairId = '', noteId = '') => {
      const [{ openNotesPadModal }, { modal, closeModal }, { records }] = await Promise.all([
        import('./notes-pad.js'),
        import('./app/modal.js'),
        import('./app/data-access.js'),
      ]);
      await openNotesPadModal(
        { $, $$, esc, fmtDate, api, records, modal, closeModal, toast },
        fairId,
        noteId,
        () => renderToday(activeScope),
      );
    };
    if ($('#todayOpenNotesBtn')) $('#todayOpenNotesBtn').onclick = () => openNotesPad();
    if ($('#todayNewNoteBtn')) {
      $('#todayNewNoteBtn').onclick = async () => {
        const res = await api('/records/note', {
          method: 'POST',
          json: {
            title: 'Nova Nota',
            content: '',
            fairId: '',
            pinned: false,
            updatedAt: new Date().toISOString(),
          },
        }).catch(() => null);
        await openNotesPad('', res?.item?.id || '');
      };
    }
    $$('[data-today-note]').forEach(
      (b) => (b.onclick = () => openNotesPad(b.dataset.todayNoteFair || '', b.dataset.todayNote || '')),
    );
    if ($('#todayAlerts')) $('#todayAlerts').onclick = () => go('alerts');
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
  }
  return {
    renderToday,
    dispose() {
      activeScope = null;
    },
  };
}
