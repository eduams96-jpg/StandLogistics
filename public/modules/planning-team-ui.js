import { planningFilterContext, planningFilterContextHtml } from './review-polish.js';
export function createPlanningTeamPage(ctx) {
  const {
    $,
    $$,
    loadOpsData,
    planningEvents,
    planningConflicts,
    planningTypeLabel,
    loadUiModule,
    esc,
    fmtDate,
    setUiFilter,
    uiFilter,
    workerProfile,
    editWorker,
    go,
    openFairDetail,
    addDays,
    api,
    records,
    validateDateRange,
    modal,
    closeModal,
    toast,
    selectOptions,
    fairBounds,
    assignmentIds,
    d0,
    overlaps,
    isoDay,
    statusExpiry,
    travelStatusDone,
    unique,
    paintOnInput,
    fairActive,
    getUser,
  } = ctx;
  let planningView = uiFilter('planningView', 'month'),
    planningCursor = new Date(),
    teamTab = uiFilter('teamTab', 'people');
  if (teamTab === 'documents') teamTab = 'people';
  async function openPlanningEvent(event) {
    if (!event) return;
    if (event.fairId) {
      await go('fairs');
      return openFairDetail(event.fairId);
    }
    if (event.workerId) {
      await go('team');
      return workerProfile(event.workerId);
    }
    if (event.type === 'document') {
      setUiFilter('teamTab', 'people');
      teamTab = 'people';
      return go('team');
    }
    return go('planning');
  }
  async function completePlanningEvent(event, d) {
    if (!event || !['task', 'requirement'].includes(event.type)) return;
    const list = event.type === 'task' ? d.tasks : d.requirements,
      old = list.find((x) => String(x.id) === String(event.entityId));
    if (!old) return;
    await api('/records/' + event.type + '/' + encodeURIComponent(old.id), {
      method: 'PATCH',
      json: { ...old, state: 'Concluído', completedAt: new Date().toISOString() },
    });
    toast(event.type === 'task' ? 'Tarefa concluída' : 'Requisito concluído');
    renderPlanning();
  }
  async function postponePlanningEvent(event, d) {
    const { nextIsoDay } = await loadUiModule('workflowPolish');
    if (!event || !['task', 'requirement'].includes(event.type)) return;
    const list = event.type === 'task' ? d.tasks : d.requirements,
      old = list.find((x) => String(x.id) === String(event.entityId));
    if (!old) return;
    const due = nextIsoDay(old.due || event.date, 1);
    if (!due) return toast('Não foi possível calcular a nova data.');
    await api('/records/' + event.type + '/' + encodeURIComponent(old.id), {
      method: 'PATCH',
      json: { ...old, due },
    });
    toast(`${event.type === 'task' ? 'Tarefa' : 'Requisito'} adiado para ${fmtDate(due)}`);
    renderPlanning();
  }
  async function renderPlanning() {
    const [
      {
        filterPlanningEvents,
        planningSummary,
        planningSummaryHtml,
        planningMonthHtml,
        planningWeekHtml,
        planningListHtml,
      },
      { buildPlanningFocus, planningFocusHtml },
    ] = await Promise.all([loadUiModule('planningTeam'), loadUiModule('dailyUx')]);
    const d = await loadOpsData(),
      events = planningEvents(d),
      conflicts = planningConflicts(d),
      fairs = d.fairs.filter(fairActive),
      canEdit = getUser()?.role !== 'viewer',
      summary = planningSummary(events, conflicts),
      focus = buildPlanningFocus(events, conflicts, new Date(), 7);
    $('#view').innerHTML = `<div class="page-head"><div><h3>Planeamento</h3>
        <p>Calendário operacional centralizado com radar de foco diário e deteção de conflitos.</p></div><div class="planning-nav">
        <button class="btn" id="planPrev" title="Período anterior">←</button><button class="btn primary" id="planToday">Hoje</button><button
        class="btn" id="planNext" title="Período seguinte">→</button></div></div>
    ${planningSummaryHtml(summary)}
    <div class="toolbar planning-toolbar"><div class="proc-tabs"><button data-plan-view="month"
      class="${planningView === 'month' ? 'active' : ''}">📅 Mês</button><button data-plan-view="week"
      class="${planningView === 'week' ? 'active' : ''}">📆 Semana</button><button data-plan-view="list"
      class="${planningView === 'list' ? 'active' : ''}">📋 Lista</button></div><input id="planQ"
      placeholder="Pesquisar evento, Feira, pessoa..."><select id="planFair"><option
      value="">Todas as Feiras</option>${fairs
        .map(
          (f) => `<option
      value="${esc(f.id)}">${esc(f.name)}</option>`,
        )
        .join('')}</select><select id="planType"><option
      value="">Todos os tipos</option>${[
        'fair',
        'travel',
        'truck',
        'task',
        'requirement',
        'document',
        'availability',
      ]
        .map(
          (t) => `<option
      value="${t}">${planningTypeLabel(t)}</option>`,
        )
        .join('')}</select><select id="planWindow"><option
      value="">Qualquer data</option><option value="overdue">Atrasados</option><option
      value="today">Hoje</option><option value="7">Próximos 7 dias</option><option
      value="30">Próximos 30 dias</option></select><button class="btn plan-clear"
      id="planClear">Limpar</button></div><div id="planningFilterContext"></div>
    <div class="planning-workspace-grid">
      <div class="planning-main-col">
        <div class="card planning-calendar-card" id="planningHost"></div>
      </div>
      <aside class="planning-side-rail">
        ${planningFocusHtml(focus, { esc, fmtDate, canEdit })}
        <section class="card planning-conflicts" id="planningConflicts"><div class="card-head"><div>
          <h4>⚠️ Conflitos (${conflicts.length})</h4><small>${
            conflicts.length
              ? 'Abre a Feira ou a pessoa para resolver.'
              : 'Sem sobreposições críticas detetadas.'
          }</small></div></div>${
            conflicts.length
              ? conflicts
                  .slice(0, 14)
                  .map(
                    (c) =>
                      `<div class="conflict-line ${c.severity}"><div>
                        <b>${esc(c.title)}</b><span>${esc(c.meta || '')}</span></div><div
                        class="row-actions">${
                          c.workerId
                            ? `<button class="btn compact"
                        data-plan-conflict-worker="${esc(c.workerId)}">Pessoa</button>`
                            : ''
                        }${
                          c.fairId
                            ? `<button
                        class="btn compact" data-plan-conflict-fair="${esc(c.fairId)}">Feira</button>`
                            : ''
                        }</div></div>`,
                  )
                  .join('')
              : '<div class="empty good">✓ Agenda sem conflitos ativos.</div>'
          }</section>
      </aside>
    </div>`;
    const filters = () => ({
        q: $('#planQ').value,
        fair: $('#planFair').value,
        type: $('#planType').value,
        window: $('#planWindow').value,
      }),
      setFilters = (v) => {
        const map = {
          planQ: v.q || '',
          planFair: v.fair || '',
          planType: v.type || '',
          planWindow: v.window || '',
        };
        for (const [id, value] of Object.entries(map)) {
          setUiFilter(id, value);
          if ($('#' + id)) $('#' + id).value = value;
        }
      };
    setFilters({
      q: uiFilter('planQ', ''),
      fair: uiFilter('planFair', ''),
      type: uiFilter('planType', ''),
      window: uiFilter('planWindow', ''),
    });
    let visible = [];
    const bindEvents = () => {
      $$('[data-plan-event]').forEach(
        (b) => (b.onclick = () => openPlanningEvent(events.find((x) => x.id === b.dataset.planEvent))),
      );
      $$('[data-plan-complete]').forEach(
        (b) =>
          (b.onclick = () =>
            completePlanningEvent(
              events.find((x) => x.id === b.dataset.planComplete),
              d,
            )),
      );
      $$('[data-plan-snooze]').forEach(
        (b) =>
          (b.onclick = () =>
            postponePlanningEvent(
              events.find((x) => x.id === b.dataset.planSnooze),
              d,
            )),
      );
      $$('[data-plan-day-more]').forEach((b) => {
        b.onclick = () => {
          const cell = b.closest('.calendar-day');
          if (!cell) return;
          const expanded = cell.classList.toggle('is-expanded');
          const n = Number(b.dataset.planDayMore) || 0;
          b.textContent = expanded ? 'Mostrar menos' : `+${n} mais`;
        };
      });
    };
    $$('[data-plan-focus-open]').forEach(
      (b) => (b.onclick = () => openPlanningEvent(events.find((x) => x.id === b.dataset.planFocusOpen))),
    );
    $$('[data-plan-focus-complete]').forEach(
      (b) =>
        (b.onclick = () =>
          completePlanningEvent(
            events.find((x) => x.id === b.dataset.planFocusComplete),
            d,
          )),
    );
    $$('[data-plan-focus-snooze]').forEach(
      (b) =>
        (b.onclick = () =>
          postponePlanningEvent(
            events.find((x) => x.id === b.dataset.planFocusSnooze),
            d,
          )),
    );
    $$('[data-plan-focus-worker]').forEach(
      (b) => (b.onclick = () => workerProfile(b.dataset.planFocusWorker)),
    );
    $$('[data-plan-focus-fair]').forEach(
      (b) =>
        (b.onclick = async () => {
          await go('fairs');
          openFairDetail(b.dataset.planFocusFair);
        }),
    );
    const paint = () => {
      const f = filters();
      setFilters(f);
      visible = filterPlanningEvents(events, planningView === 'list' ? f : { ...f, window: '' });
      const fairMap = new Map(fairs.map((x) => [String(x.id), x]));
      $('#planningFilterContext').innerHTML = planningFilterContextHtml(
        planningFilterContext({ filters: f, visible: visible.length, total: events.length, fairMap }),
        { esc },
      );
      $$('#planningFilterContext [data-clear-plan-filter]').forEach(
        (b) =>
          (b.onclick = () => {
            const id = { q: 'planQ', fair: 'planFair', type: 'planType', window: 'planWindow' }[
              b.dataset.clearPlanFilter
            ];
            if (id && $('#' + id)) {
              $('#' + id).value = '';
              paint();
            }
          }),
      );
      if (planningView === 'month')
        $('#planningHost').innerHTML = planningMonthHtml(visible, planningCursor, { esc });
      else if (planningView === 'week')
        $('#planningHost').innerHTML = planningWeekHtml(visible, planningCursor, { esc });
      else
        $('#planningHost').innerHTML = planningListHtml(visible, planningCursor, {
          esc,
          fmtDate,
          typeLabel: planningTypeLabel,
          canEdit,
        });
      bindEvents();
    };
    paintOnInput($('#planQ'), paint);
    $('#planFair').onchange = paint;
    $('#planType').onchange = paint;
    $('#planWindow').onchange = paint;
    $('#planClear').onclick = () => {
      setFilters({});
      paint();
    };
    $$('[data-plan-window]').forEach(
      (b) =>
        (b.onclick = () => {
          const v = b.dataset.planWindow;
          $('#planWindow').value = $('#planWindow').value === v ? '' : v;
          paint();
        }),
    );
    if ($('[data-plan-conflicts]'))
      $('[data-plan-conflicts]').onclick = () =>
        $('#planningConflicts')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    $$('[data-plan-view]').forEach(
      (b) =>
        (b.onclick = () => {
          planningView = b.dataset.planView;
          setUiFilter('planningView', planningView);
          renderPlanning();
        }),
    );
    $$('[data-plan-conflict-worker]').forEach(
      (b) => (b.onclick = () => workerProfile(b.dataset.planConflictWorker)),
    );
    $$('[data-plan-conflict-fair]').forEach(
      (b) =>
        (b.onclick = async () => {
          await go('fairs');
          openFairDetail(b.dataset.planConflictFair);
        }),
    );
    const shift = (dir) => {
      if (planningView === 'month') {
        const x = new Date(planningCursor);
        x.setDate(1);
        x.setMonth(x.getMonth() + dir);
        planningCursor = x;
      } else planningCursor = addDays(planningCursor, dir * (planningView === 'week' ? 7 : 30));
      renderPlanning();
    };
    $('#planPrev').onclick = () => shift(-1);
    $('#planNext').onclick = () => shift(1);
    $('#planToday').onclick = () => {
      planningCursor = new Date();
      renderPlanning();
    };
    paint();
  }

  /* --------------------------- Equipa & Disponibilidade --------------------------- */
  async function editAvailability(id = '') {
    if (getUser()?.role === 'viewer') return toast('Modo Consulta: não podes alterar indisponibilidades.');
    const [workers, oldRes] = await Promise.all([
        records('worker', { archived: 'all' }),
        id
          ? api('/records/availability/' + encodeURIComponent(id))
          : Promise.resolve({ item: { kind: 'Férias' } }),
      ]),
      old = oldRes.item || { kind: 'Férias' };
    modal(
      `<div class="modal-head"><div><h3>${id ? 'Editar' : 'Nova'} indisponibilidade</h3>
        <small>Férias, baixa, formação ou qualquer período em que a pessoa não pode ser escalada.</small>
        </div><button class="btn" data-close>Fechar</button></div><form id="availabilityForm" class="form">
        <label class="full">Trabalhador<select id="avWorker" required>${selectOptions(
          workers.filter((w) => !w.archived),
          old.workerId,
          (x) => x.name,
          'Selecionar',
        )}</select></label><label>Início<input id="avStart" type="date"
        value="${esc(old.start || old.startDate || '')}" required></label><label>Fim<input id="avEnd"
        type="date" value="${esc(old.end || old.endDate || old.start || '')}"
        required></label><label>Tipo<select
        id="avKind">${['Férias', 'Baixa / Indisponível', 'Formação', 'Outro']
          .map(
            (x) => `<option
        ${x === (old.kind || old.type) ? 'selected' : ''}>${x}</option>`,
          )
          .join('')}</select>
        </label><label>Motivo<input id="avReason" value="${esc(old.reason || '')}"></label><label
        class="full">Notas<textarea id="avNotes" rows="2">${esc(old.notes || '')}</textarea></label><div
        class="modal-actions full">${id ? '<button type="button" class="btn danger" id="avDelete">Eliminar</button>' : ''}<button
        type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button>
        </div></form>`,
    );
    if (id)
      $('#avDelete').onclick = async () => {
        if (confirm('Eliminar esta indisponibilidade?')) {
          await api('/records/availability/' + encodeURIComponent(id), { method: 'DELETE' });
          closeModal();
          renderTeam();
        }
      };
    $('#availabilityForm').onsubmit = async (e) => {
      e.preventDefault();
      if (!validateDateRange($('#avStart').value, $('#avEnd').value, 'Indisponibilidade')) return;
      const data = {
        ...old,
        workerId: $('#avWorker').value,
        start: $('#avStart').value,
        end: $('#avEnd').value,
        kind: $('#avKind').value,
        reason: $('#avReason').value.trim() || $('#avKind').value,
        notes: $('#avNotes').value.trim(),
      };
      if (id) await api('/records/availability/' + encodeURIComponent(id), { method: 'PATCH', json: data });
      else await api('/records/availability', { method: 'POST', json: data });
      closeModal();
      toast('Indisponibilidade guardada');
      renderTeam();
    };
  }
  async function renderTeam() {
    const { teamCoverageHtml, teamPeopleHtml, occupancyHtml } = await loadUiModule('planningTeam');
    const d = await loadOpsData(),
      conflicts = planningConflicts(d),
      canEdit = getUser()?.role !== 'viewer',
      activeWorkers = d.workers.filter((w) => !w.archived),
      futureFairs = d.fairs
        .filter(fairActive)
        .filter((f) => {
          const e = d0(fairBounds(f).end);
          return !e || e >= new Date();
        })
        .sort((a, b) => String(fairBounds(a).start).localeCompare(String(fairBounds(b).start)))
        .slice(0, 12),
      fm = new Map(d.fairs.map((x) => [String(x.id), x])),
      wm = new Map(d.workers.map((x) => [String(x.id), x]));
    const today = isoDay(new Date()),
      docsPool = (d.docs || d.documents || []).filter((x) => !x.archived),
      allPeople = d.workers.map((w) => {
        const assigned = unique(
          d.team.filter((t) => String(t.workerId) === String(w.id)).map((t) => t.fairId),
        )
          .map((id) => fm.get(String(id)))
          .filter((f) => f && fairActive(f))
          .sort((a, b) => String(fairBounds(a).start).localeCompare(String(fairBounds(b).start)));
        const wc = conflicts.filter((c) => String(c.workerId) === String(w.id)),
          cc = statusExpiry(w.ccExpiry, !!w.ccNumber),
          pp = statusExpiry(w.passportExpiry, !!w.passportNumber),
          extraDocs = docsPool.filter((x) => String(x.workerId) === String(w.id)),
          extraStates = extraDocs.map((x) => (x.expiry ? statusExpiry(x.expiry, true).key : 'ok')),
          hasExpiredDoc = cc.key === 'expired' || pp.key === 'expired' || extraStates.includes('expired'),
          hasSoonDoc = cc.key === 'soon' || pp.key === 'soon' || extraStates.includes('soon'),
          docOk = (cc.key === 'ok' || pp.key === 'ok') && !hasExpiredDoc,
          docState = hasExpiredDoc ? 'expired' : !docOk ? 'missing' : hasSoonDoc ? 'soon' : 'ok',
          docLabel =
            docState === 'expired'
              ? 'Doc. caducado'
              : docState === 'missing'
                ? 'Doc. em falta'
                : docState === 'soon'
                  ? 'Doc. a caducar'
                  : 'Docs em dia',
          unavailable = (d.availability || []).filter(
            (a) =>
              String(a.workerId) === String(w.id) &&
              !a.archived &&
              overlaps(a.start, a.end || a.start, today, today),
          );
        const next =
            assigned.find((f) => !d0(fairBounds(f).end) || d0(fairBounds(f).end) >= new Date()) || null,
          travelPending = next
            ? d.travels
                .filter(
                  (t) =>
                    String(t.fairId) === String(next.id) &&
                    (t.workerIds || [t.workerId]).map(String).includes(String(w.id)),
                )
                .some((t) => !travelStatusDone((t.passengerStatus || {})[String(w.id)] || 'Por tratar'))
            : false;
        const status =
          unavailable.length || wc.some((c) => c.severity === 'critical') || !docOk
            ? 'critical'
            : wc.length || travelPending || hasSoonDoc
              ? 'attention'
              : 'ok';
        return {
          ...w,
          _assigned: assigned,
          _conflicts: wc,
          _next: next,
          _nextStart: next ? fairBounds(next).start : '',
          _travelPending: travelPending,
          _unavailable: unavailable,
          _docState: docState,
          _docLabel: docLabel,
          _extraDocsCount: extraDocs.length,
          _status: status,
        };
      }),
      person = allPeople.filter((w) => !w.archived);
    const coverage = futureFairs.map((f) => {
      const b = fairBounds(f),
        ids = assignmentIds(d.team, f.id),
        people = ids.map((id) => wm.get(String(id))).filter(Boolean),
        unavailable = people.filter((w) =>
          (d.availability || []).some(
            (a) =>
              String(a.workerId) === String(w.id) &&
              !a.archived &&
              overlaps(a.start, a.end || a.start, b.start, b.end),
          ),
        ).length,
        end = d0(b.end),
        docRisk = people.filter((w) => {
          const cc = w.ccNumber && d0(w.ccExpiry) && (!end || d0(w.ccExpiry) >= end),
            pp = w.passportNumber && d0(w.passportExpiry) && (!end || d0(w.passportExpiry) >= end);
          return !cc && !pp;
        }).length,
        fairConflicts = conflicts.filter((c) => String(c.fairId) === String(f.id)),
        travelPending = people.filter((w) =>
          d.travels
            .filter(
              (t) =>
                String(t.fairId) === String(f.id) &&
                (t.workerIds || [t.workerId]).map(String).includes(String(w.id)),
            )
            .some((t) => !travelStatusDone((t.passengerStatus || {})[String(w.id)] || 'Por tratar')),
        ).length,
        status =
          !ids.length || unavailable || fairConflicts.some((c) => c.severity === 'critical')
            ? 'critical'
            : docRisk || travelPending || fairConflicts.length
              ? 'attention'
              : 'ok';
      return {
        id: f.id,
        name: f.name,
        start: b.start,
        end: b.end,
        assigned: ids.length,
        unavailable,
        docRisk,
        conflicts: fairConflicts.length,
        travelPending,
        status,
      };
    });
    $('#view').innerHTML = `<div class="page-head"><div><h3>Equipa & Disponibilidade</h3>
        <p>Pessoas, documentação no perfil individual, cobertura próxima, ocupação e indisponibilidades.</p>
        </div><div class="actions">${
          canEdit
            ? '<button class="btn" id="teamNewWorkerBtn">+ ' +
              'Trabalhador</button><button class="btn primary" id="newAvailability">+ ' +
              'Indisponibilidade</button>'
            : ''
        }</div></div><div class="kpis kpis4 fairs-kpis" id="teamKpis"><button type="button" class="kpi fairs-kpi-btn kpi-active" data-team-kpi="">
        <span>Ativos</span><b>${person.length}</b></button><button type="button" class="kpi fairs-kpi-btn kpi-course" data-team-kpi="ok">
        <span>Disponíveis</span><b>${person.filter((x) => x._status === 'ok').length}</b></button><button
        type="button" class="kpi fairs-kpi-btn kpi-prep" data-team-kpi="attention">
        <span>Atenção</span><b
        class="${person.some((x) => x._status === 'attention') ? 'warn' : ''}">${person.filter((x) => x._status === 'attention').length}</b>
        </button><button type="button" class="kpi fairs-kpi-btn kpi-closed" data-team-kpi="critical"><span>Críticos / indisponíveis</span><b
        class="${person.some((x) => x._status === 'critical') ? 'bad' : ''}">${person.filter((x) => x._status === 'critical').length}</b>
        </button></div>
    <div class="proc-tabs team-tabs"><button data-team-tab="people"
      class="${teamTab === 'people' ? 'active' : ''}">👥 Pessoas</button><button data-team-tab="coverage"
      class="${teamTab === 'coverage' ? 'active' : ''}">🛡️ Cobertura próxima</button><button
      data-team-tab="occupancy"
      class="${teamTab === 'occupancy' ? 'active' : ''}">📊 Mapa de ocupação</button><button
      data-team-tab="availability"
      class="${teamTab === 'availability' ? 'active' : ''}">⛔ Indisponibilidades (${(d.availability || []).filter((x) => !x.archived).length})</button><button
      data-team-tab="conflicts"
      class="${teamTab === 'conflicts' ? 'active' : ''}">⚠️ Conflitos (${conflicts.length})</button></div><div
      class="toolbar team-toolbar"><input id="teamQ"
      placeholder="Pesquisar pessoa, função, empresa ou Feira..."><select id="teamStatus"><option
      value="">Todos os estados</option><option value="ok">Disponível</option><option
      value="attention">Atenção</option><option value="critical">Crítico</option></select><select
      id="teamType"><option value="">Todos os vínculos</option><option>Interno</option>
      <option>Externo</option></select><select id="teamFair"><option
      value="">Todas as Feiras</option>${futureFairs
        .map(
          (f) => `<option
      value="${esc(f.id)}">${esc(f.name)}</option>`,
        )
        .join('')}</select><select id="teamArchive"><option
      value="active">Ativos</option><option
      value="archived">Arquivados (${allPeople.filter((w) => w.archived).length})</option><option
      value="all">Todos</option></select><button class="btn" id="teamClear">Limpar</button><span
      class="team-filter-count" id="teamFilterCount"></span></div><div id="teamHost"></div>`;
    const setFilters = (v) => {
      const map = {
        teamQ: v.q || '',
        teamStatus: v.status || '',
        teamType: v.type || '',
        teamFair: v.fair || '',
        teamArchive: v.arch || 'active',
      };
      for (const [id, value] of Object.entries(map)) {
        setUiFilter(id, value);
        if ($('#' + id)) $('#' + id).value = value;
      }
    };
    setFilters({
      q: uiFilter('teamQ', ''),
      status: uiFilter('teamStatus', ''),
      type: uiFilter('teamType', ''),
      fair: uiFilter('teamFair', ''),
      arch: uiFilter('teamArchive', 'active'),
    });
    const paint = () => {
      const q = $('#teamQ').value.toLowerCase(),
        st = $('#teamStatus').value,
        tp = $('#teamType').value,
        fid = $('#teamFair').value,
        arch = $('#teamArchive').value || 'active';
      $$('#teamKpis [data-team-kpi]').forEach((b) =>
        b.classList.toggle('active', (b.dataset.teamKpi || '') === st),
      );
      setFilters({ q: $('#teamQ').value, status: st, type: tp, fair: fid, arch });
      const pool =
        arch === 'archived' ? allPeople.filter((w) => w.archived) : arch === 'all' ? allPeople : person;
      const xs = pool.filter(
        (w) =>
          (!st || w._status === st) &&
          (!tp || w.workerType === tp) &&
          (!fid || w._assigned.some((f) => String(f.id) === fid)) &&
          `${w.name || ''} ${w.role || ''} ${w.company || ''} ${w._assigned.map((f) => f.name).join(' ')}`
            .toLowerCase()
            .includes(q),
      );
      $('#teamFilterCount').textContent = `${xs.length} de ${pool.length}`;
      if (teamTab === 'people') $('#teamHost').innerHTML = teamPeopleHtml(xs, { esc, fmtDate, canEdit });
      else if (teamTab === 'coverage') {
        const rows = coverage.filter(
          (r) => (!fid || String(r.id) === fid) && (!q || r.name.toLowerCase().includes(q)),
        );
        $('#teamHost').innerHTML = teamCoverageHtml(rows, { esc, fmtDate });
      } else if (teamTab === 'occupancy')
        $('#teamHost').innerHTML = occupancyHtml(
          xs,
          fid ? futureFairs.filter((f) => String(f.id) === fid) : futureFairs,
          d.team,
          d.availability || [],
          { esc, fmtDate, fairBounds },
        );
      else if (teamTab === 'availability') {
        const allowed = new Set(xs.map((w) => String(w.id))),
          avs = (d.availability || [])
            .filter(
              (x) =>
                !x.archived &&
                allowed.has(String(x.workerId)) &&
                (!q ||
                  `${wm.get(String(x.workerId))?.name || ''} ${x.reason || ''} ${x.kind || ''}`
                    .toLowerCase()
                    .includes(q)),
            )
            .sort((a, b) => String(a.start || '').localeCompare(String(b.start || '')));
        $('#teamHost').innerHTML = avs.length
          ? `<div class="table"><div class="row head availability-row">
            <span>Pessoa</span><span>Período</span><span>Tipo / motivo</span><span>Ações</span>
            </div>${avs
              .map(
                (a) =>
                  `<div class="row availability-row"><span><button class="link-btn"
            data-team-worker="${esc(a.workerId)}"><b>${esc(wm.get(String(a.workerId))?.name || 'Trabalhador')}</b></button></span>` +
                  `<span>${fmtDate(a.start)} → ${fmtDate(a.end || a.start)}</span><span><b>${esc(a.kind || 'Indisponível')}</b>` +
                  `<small>${esc(a.reason || '')}</small></span><span>${
                    canEdit
                      ? `<button
            class="btn"
            data-av-edit="${esc(a.id)}">Editar</button>`
                      : '<span class="tag">Consulta</span>'
                  }</span>
            </div>`,
              )
              .join('')}</div>`
          : '<div class="empty">Sem indisponibilidades registadas.</div>';
      } else {
        const allowed = new Set(xs.map((w) => String(w.id))),
          cs = conflicts.filter(
            (c) =>
              (!c.workerId || allowed.has(String(c.workerId))) &&
              (!fid || String(c.fairId || '') === fid) &&
              (!q || `${c.title || ''} ${c.meta || ''}`.toLowerCase().includes(q)),
          );
        $('#teamHost').innerHTML = cs.length
          ? cs
              .map(
                (c) =>
                  `<div class="conflict-card ${c.severity}"><div>
                    <b>${esc(c.title)}</b><small>${esc(c.meta || '')}</small></div><div
                    class="row-actions">${
                      c.workerId
                        ? `<button class="btn"
                    data-conflict-worker="${esc(c.workerId)}">Pessoa</button>`
                        : ''
                    }${
                      c.fairId
                        ? `<button
                    class="btn" data-team-fair-open="${esc(c.fairId)}">Feira</button>`
                        : ''
                    }</div></div>`,
              )
              .join('')
          : '<div class="empty good">Sem conflitos com estes filtros.</div>';
      }
      $$('[data-team-worker],[data-conflict-worker]').forEach(
        (b) => (b.onclick = () => workerProfile(b.dataset.teamWorker || b.dataset.conflictWorker)),
      );
      $$('[data-team-next-fair],[data-team-fair-open]').forEach(
        (b) =>
          (b.onclick = async () => {
            await go('fairs');
            openFairDetail(b.dataset.teamNextFair || b.dataset.teamFairOpen);
          }),
      );
      if (canEdit) {
        $$('[data-team-absence]').forEach(
          (b) =>
            (b.onclick = () => {
              editAvailability().then(() => {
                setTimeout(() => {
                  if ($('#avWorker')) $('#avWorker').value = b.dataset.teamAbsence;
                }, 0);
              });
            }),
        );
        $$('[data-av-edit]').forEach((b) => (b.onclick = () => editAvailability(b.dataset.avEdit)));
        $$('[data-team-worker-edit]').forEach(
          (b) => (b.onclick = () => editWorker && editWorker(b.dataset.teamWorkerEdit)),
        );
        $$('[data-team-worker-archive]').forEach(
          (b) =>
            (b.onclick = async () => {
              const w = wm.get(String(b.dataset.teamWorkerArchive));
              if (!w) return;
              await api('/records/worker/' + encodeURIComponent(w.id), {
                method: 'PATCH',
                json: { ...w, archived: !w.archived },
              });
              toast(w.archived ? 'Trabalhador reativado' : 'Trabalhador arquivado');
              renderTeam();
            }),
        );
      }
    };
    if ($('#newAvailability')) $('#newAvailability').onclick = () => editAvailability();
    if ($('#teamNewWorkerBtn')) $('#teamNewWorkerBtn').onclick = () => editWorker && editWorker();
    paintOnInput($('#teamQ'), paint);
    $('#teamStatus').onchange = paint;
    $('#teamType').onchange = paint;
    $('#teamFair').onchange = paint;
    $('#teamArchive').onchange = paint;
    $('#teamClear').onclick = () => {
      setFilters({});
      paint();
    };
    $$('[data-team-kpi]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.teamKpi || '';
        const next = $('#teamStatus').value === k ? '' : k;
        setUiFilter('teamStatus', next);
        $('#teamStatus').value = next;
        paint();
      };
    });
    $$('[data-team-tab]').forEach(
      (b) =>
        (b.onclick = () => {
          teamTab = b.dataset.teamTab;
          setUiFilter('teamTab', teamTab);
          renderTeam();
        }),
    );
    paint();
  }
  return { renderPlanning, renderTeam, editAvailability };
}
