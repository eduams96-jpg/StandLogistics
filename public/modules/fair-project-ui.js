import { openAttachment } from './form-ux.js';
import {
  revealFairElement,
  fairTabsHtml,
  bindFairTabs,
  savedTab,
  phaseTagHtml,
  phaseBarsHtml,
  bindPhaseBars,
} from './fair-page/shell.js';
import { initialTab } from './fair-page/phases.js';
import { roomingGridHtml, bindRoomingGrid, suggestRooms } from './rooming-grid.js';
import { fairStatus } from './fair-status/index.js';
import { statusPanelHtml, bindStatusPanel, dossierStatus } from './fair-status-panel.js';
import { sectionsHtml } from './fair-page/sections/index.js';
import { fairMoney } from './money/fair-money.js';
import { fairPeople } from './people/fair-people.js';
import { fairTransport } from './transport/fair-transport.js';
import { localDay } from './fair-status/text.js';
import {
  buildUnifiedCapaModel,
  exportFairCapaAndCostsCsv,
  openFairCapaAndCostsPrint,
  openFairDossierImpl,
  openRoomPlannerImpl,
} from './fair-quality-impact.js';
import { saveDirectRubricAmount } from './money/direct-amount.js';
import { syncEntityAdjudicationCost } from './money/adjudication.js';
import { bindMoneySection } from './fair-page/sections/finance-bind.js';
import { bindPeopleBoard } from './fair-page/sections/team-bind.js';
import { bindTransportSection } from './fair-page/sections/transport-bind.js';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
export function createFairProjectPage(ctx) {
  const {
    $,
    $$,
    loadUiModule,
    records,
    fairActive,
    unique,
    esc,
    toast,
    api,
    go,
    fairBounds,
    fmtDate,
    modal,
    closeModal,
    assignmentIds,
    d0,
    TRAVEL_STATUSES,
    travelStatusDone,
    accommodationIds,
    accommodationRoomStats,
    euro,
    rememberEntity,
    statusExpiry,
    goScoped,
    bindFairDropzone,
    downloadAuth,
    workerProfile,
    editTravel,
    selectOptions,
    roomCapacity,
    quickCostGlobal,
    uploadEntityFile,
    uploadAttachment,
    saveFairAsTemplate,
    validateDateRange,
    accommodationRooms,
    addDays,
    daysBetween,
    isoDay,
    downloadText,
    csvCell,
    peekOpsData,
    paintOnInput,
    getUser,
    renderFairs,
    editFair,
    editProject,
  } = ctx;
  const openAuth = (p) => openAttachment(p, { api, toast });
  let activeScope = null,
    detailCleanup = null,
    renderSerial = 0;
  const pageActive = () => !activeScope || activeScope.active();
  async function editFairStaffingNeeds(fid) {
    const { staffingNeedsEditorHtml, bindStaffingNeedsEditor, readStaffingNeeds } =
      await loadUiModule('staffingPlanning');
    const fair = (await api('/records/fair/' + encodeURIComponent(fid))).item;
    modal(
      `<div class="modal-head"><div><h3>Necessidades de equipa</h3><small>${esc(fair.name || 'Feira')} · define o mínimo planeado por função.</small></div><button class="btn" data-close>Fechar</button></div><form id="staffingNeedsForm" class="form"><label class="full"><span>Plano por função</span>${staffingNeedsEditorHtml(fair.staffingNeeds, { esc, simple: true })}</label><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar plano</button></div></form>`,
    );
    bindStaffingNeedsEditor($('#staffingNeedsForm'));
    $('#staffingNeedsForm').onsubmit = async (e) => {
      e.preventDefault();
      const staffingNeeds = readStaffingNeeds($('#staffingNeedsForm'));
      await api('/records/fair/' + encodeURIComponent(fid), {
        method: 'PATCH',
        json: { ...fair, staffingNeeds },
      });
      closeModal();
      toast('Necessidades de equipa atualizadas');
      openFairDetail(fid);
    };
  }
  async function editPreparationCriteria(fid) {
    const { createPreparationEditor } = await import('./fair-preparation-ui.js');
    return createPreparationEditor({
      $,
      $$,
      api,
      modal,
      esc,
      closeModal,
      toast,
      openFairDetail,
    }).editPreparationCriteria(fid);
  }
  async function fairData(fid, scope = null) {
    const activeData = (d) => {
      for (const type of [
        'project',
        'fair_team',
        'travel',
        'accommodation',
        'truck',
        'requirement',
        'task',
        'budget',
        'cost',
        'rfq',
        'invoice',
        'documents',
        'fair_checklist',
        'fair_attendance',
        'fair_transport_doc',
      ])
        if (Array.isArray(d[type])) d[type] = d[type].filter((x) => !x.archived);
        else d[type] = [];
      if (!Array.isArray(d.fair_closeout)) d.fair_closeout = [];
      return d;
    };
    const cached = peekOpsData?.(),
      workspace = await api(
        `/fairs/${encodeURIComponent(fid)}/workspace${cached ? '?base=ops' : ''}`,
        scope?.signal ? { signal: scope.signal } : {},
      );
    if (cached && workspace.mode === 'ops') {
      const fair = cached.fairs.find((x) => String(x.id) === String(fid)) || workspace.fair,
        local = {
          project: cached.projects,
          fair_team: cached.team,
          travel: cached.travels,
          accommodation: cached.stays,
          truck: cached.trucks,
          requirement: cached.requirements,
          task: cached.tasks,
          budget: cached.budgets,
          cost: cached.costs,
        },
        d = {
          ...workspace,
          fair,
          workers: cached.workers,
          documents: cached.documents,
          allFairs: cached.fairs,
          allTeam: cached.team,
          availability: cached.availability,
        };
      for (const [type, list] of Object.entries(local))
        d[type] = (list || []).filter((x) => String(x.fairId) === String(fid));
      return activeData(d);
    }
    return activeData(workspace);
  }
  function fairReadiness(d, staffingPlan = null, money = fairMoney(d)) {
    const pp = fairPeople(d, { today: localDay() }),
      teamIds = pp.teamIds,
      pendingTravel = pp.totais.bilhetesPorConfirmar,
      missingStay = pp.missingStay,
      roomUnassigned = pp.roomUnassigned,
      docMissing = pp.docMissing,
      openTasks =
        d.task.filter((x) => x.state !== 'Concluído').length +
        d.requirement.filter((x) => x.state !== 'Concluído' && x.state !== 'Não aplicável').length;
    const staffingIssue =
      staffingPlan?.hasPlan && staffingPlan.gapTotal
        ? `${__pl(staffingPlan.gapTotal, 'vaga', 'vagas')} de equipa por preencher`
        : !teamIds.length
          ? 'Sem equipa'
          : '';
    const { orcamentado: budget, comprometido: committed } = money.totais,
      issues = [
        staffingIssue,
        pendingTravel ? `${__pl(pendingTravel, 'bilhete', 'bilhetes')} por confirmar` : '',
        missingStay.length ? `${__pl(missingStay.length, 'pessoa', 'pessoas')} sem alojamento` : '',
        roomUnassigned.length ? `${__pl(roomUnassigned.length, 'pessoa', 'pessoas')} sem quarto` : '',
        docMissing.length
          ? `${__pl(docMissing.length, 'documento obrigatório', 'documentos obrigatórios')} em falta`
          : '',
        openTasks ? `${__pl(openTasks, 'ponto', 'pontos')} por concluir` : '',
        budget && committed > budget ? 'Orçamento ultrapassado' : '',
      ].filter(Boolean);
    return { teamIds, pendingTravel, openTasks, missingStay, roomUnassigned, docMissing, budget, committed };
  }
  async function openFairDetail(fid, scope = null) {
    const ticket = ++renderSerial;
    if (detailCleanup) {
      detailCleanup();
      detailCleanup = null;
    }
    if (scope && scope !== activeScope) {
      activeScope = scope;
      scope.onCleanup?.(() => {
        if (activeScope === scope) {
          if (detailCleanup) {
            detailCleanup();
            detailCleanup = null;
          }
          activeScope = null;
          renderSerial++;
        }
      });
    }
    const [
      { buildFairStaffingPlan, staffingCoverageHtml },
      { fairContextMetrics },
      { fairReviewModel, fairReviewNavHtml },
    ] = await Promise.all([
      loadUiModule('staffingPlanning'),
      loadUiModule('workflowPolish'),
      loadUiModule('flowPolish'),
    ]);
    const d = await fairData(fid, activeScope);
    if (!pageActive() || ticket !== renderSerial) return;
    const allFairs = d.allFairs || [],
      allTeam = d.allTeam || [],
      availability = d.availability || [],
      f = d.fair,
      canEdit = getUser()?.role !== 'viewer';
    rememberEntity('fair', fid, f.name || 'Feira', [f.city, f.country].filter(Boolean).join(' · '));
    const staffingPlan = buildFairStaffingPlan({
        fair: f,
        workers: d.workers,
        team: allTeam,
        fairs: allFairs,
        availability,
      }),
      today = localDay(),
      money = fairMoney(d, { today }),
      r = fairReadiness(d, staffingPlan, money),
      wm = new Map(d.workers.map((x) => [String(x.id), x])),
      people = fairPeople(d, { today }),
      stayPeople = [...new Set([...people.teamIds, ...people.stays.flatMap(accommodationIds)].map(String))]
        .map((id) => wm.get(id))
        .filter(Boolean)
        .sort((x, y) => String(x.name || '').localeCompare(String(y.name || ''), 'pt')),
      sm = new Map(d.suppliers.map((x) => [String(x.id), x])),
      b = fairBounds(f);
    $('#pageTitle').textContent = f.name || 'Feira';
    $('#crumb').textContent = `Stand Logistics › Feiras › ${f.name || 'Feira'}`;
    const fmtPhase = (value) => {
      if (!value) return '—';
      const text = fmtDate(value),
        m = String(value).match(/[T ](\d{2}:\d{2})/);
      return m ? `${text} · ${m[1]}` : text;
    };
    const T = money.totais,
      fairContext = fairContextMetrics({
        projects: d.project.length,
        files: d.files.length,
        budget: T.orcamentado,
        committed: T.comprometido,
        start: b.start,
      }),
      fairReview = fairReviewModel(allFairs, fid),
      checklist = d.fair_checklist || [],
      chkTotal = checklist.length,
      chkDone = checklist.filter((x) => x.checked).length,
      chkPct = chkTotal ? Math.round((chkDone / chkTotal) * 100) : 0;
    const attendances = d.fair_attendance || [],
      closeout = (d.fair_closeout || [])[0] || null;
    const fst = fairStatus(d, { today }),
      tab = initialTab(savedTab(fid), fst) || 'orcamentar',
      capaRows = buildUnifiedCapaModel(f, d.task, d.requirement);
    const v = {
      d,
      f,
      r,
      wm,
      esc,
      fmtDate,
      euro,
      unique,
      statusExpiry,
      fairContext,
      fmtPhase,
      staffingPlan,
      staffingCoverageHtml,
      capaRows,
      transport: fairTransport(d, { today }),
      attendances,
      people,
      stayPeople,
      roomingGridHtml,
      accommodationRooms,
      money,
      closeout,
      canEdit,
      pl: __pl,
    };
    $('#view').innerHTML =
      `<div class="fair-page" data-tab="${tab}"><div class="fair-detail-head"><div><button class="btn" id="fairBack">← Feiras</button><span class="tag">${esc(f.state || '—')}</span>${phaseTagHtml(fst.fase)}<h3>${esc(f.name || 'Feira')}</h3><p>${esc([f.city, f.country, f.venue].filter(Boolean).join(' · '))} · ${fmtDate(b.start)} → ${fmtDate(b.end)}</p></div><div class="actions fair-head-actions"><button class="btn" id="fairNotesBtn" title="Bloco de Notas desta Feira">📝 Notas</button><button class="btn primary" id="fairEdit">Editar</button><details class="fair-more"><summary class="btn" title="Mais ações da Feira">Mais ▾</summary><div class="fair-more-menu"><button class="btn" id="fairCloneQuick" title="Duplicar Feira para Nova Edição em segundos">🔄 Duplicar Edição</button><button class="btn" id="fairSaveTemplate">Guardar modelo</button><button class="btn" id="fairBulk">Operações em massa</button><button class="btn" id="fairDossier">Dossier / PDF</button><hr>${fairActive(f) ? '<button class="btn danger" id="fairClose">Encerrar Feira</button>' : '<button class="btn primary" id="fairReopen">Reabrir Feira</button>'}</div></details></div></div>
    ${statusPanelHtml(fst, { esc, fmtDate })}${fairTabsHtml(fst, tab)}${phaseBarsHtml(fairActive(f))}
    <div class="fair-detail-tools">${fairReviewNavHtml(fairReview, { esc })}<div class="fair-linked-actions"><button class="btn" id="fairOpenPlanning">Planeamento</button><button class="btn" id="fairOpenProcurement">Compras</button><button class="btn" id="fairOpenFinanceTop">Dinheiro</button></div>${canEdit ? '<button class="btn" id="fairPreparationEdit">Critérios de preparação</button>' : ''}</div>
    <div class="fair-detail-grid all">
      ${sectionsHtml(v)}
    </div></div>`;
    bindRoomingGrid($('#fairRoomingGrids'), {
      stays: d.accommodation,
      people: stayPeople,
      api,
      toast,
      esc,
      fmtDate,
      euro,
      accommodationRooms,
      onSaved: async (st, prev) => {
        if (st.status === 'Adjudicado' && Number(st.costAmount) !== Number(prev.costAmount))
          await syncEntityAdjudicationCost({
            fairId: fid,
            rubricKey: 'hotel',
            entityType: 'accommodation',
            entityId: st.id,
            supplierId: st.supplierId || '',
            vendor: st.hotel,
            description: `Alojamento ${st.hotel}`,
            amount: Number(st.costAmount) || 0,
            isAdjudicated: true,
            costs: await records('cost', { fairId: fid, archived: 'all' }),
            api,
          });
      },
    });
    if ($('#fairTripAdjMap'))
      $('#fairTripAdjMap').onclick = async () => {
        const m = await import('./trip-adjudication-map.js');
        m.openTripAdjudicationMap(fid, { $, $$, esc, api, records, modal, toast, euro, openFairDetail });
      };
    bindStatusPanel($('#view'), { status: fst, fair: f, fmtDate, toast });
    const untrack = bindFairTabs($('.fair-page'), fid);
    bindPhaseBars($('.fair-page'), { toast });
    if ($('#fairQuickPoint')) $('#fairQuickPoint').onclick = () => fairQuickPoint(fid);
    if ($('#fairQuickTravel')) $('#fairQuickTravel').onclick = () => fairQuickTravel(fid);
    if ($('#fairQuickCost')) $('#fairQuickCost').onclick = () => quickCostGlobal(fid);
    if ($('#fairQuickFile'))
      $('#fairQuickFile').onclick = () => uploadEntityFile('fair', fid, { fairId: fid });
    const openCapa = async () => {
      const m = await import('./fair-quality-impact.js');
      m.openFairCapaModal(fid, fairData, ctx);
    };
    if ($('#fairCapaBtn')) $('#fairCapaBtn').onclick = openCapa;
    if ($('#fairOpenCapaSection')) $('#fairOpenCapaSection').onclick = openCapa;
    $('.fair-more-menu')?.addEventListener('click', (e) => {
      if (e.target.closest('button')) e.currentTarget.closest('details').open = false;
    });
    if ($('#fairNotesBtn'))
      $('#fairNotesBtn').onclick = async () => {
        const m = await import('./notes-pad.js');
        m.openNotesPadModal(ctx, fid);
      };
    if ($('#fairExportCostsBtn'))
      $('#fairExportCostsBtn').onclick = () => exportFairCapaAndCostsCsv(f, capaRows, d, toast);
    $$('[data-rubric-stands]').forEach(
      (x) =>
        (x.onclick = async () => {
          const m = await import('./fair-quality-impact.js');
          m.openRubricStandBudgetModal({
            fairId: fid,
            rubric: x.dataset.rubricStands,
            projects: d.project,
            budgets: d.budget,
            ctx: { $, $$, esc, euro, api, modal, closeModal, toast },
            onSaved: () => openFairDetail(fid),
          });
        }),
    );
    if ($('#fairPrintCostsBtn'))
      $('#fairPrintCostsBtn').onclick = () =>
        openFairCapaAndCostsPrint(f, capaRows, d, toast, { showCapa: false });
    if ($('#fairProcessDeliveryBtn'))
      $('#fairProcessDeliveryBtn').onclick = async () => {
        const m = await import('./fair-quality-impact.js');
        m.openProcessDeliverySheet({ fair: f, team: d.fair_team || [], workers: d.workers || [] }, ctx);
      };
    if ($('#fairStandProposalBtn'))
      $('#fairStandProposalBtn').onclick = async () => {
        const m = await import('./fair-quality-impact.js');
        m.openStandProposalFlow({ fair: f, projects: d.project || [] }, ctx);
      };
    if ($('#fairFieldDashboardBtn'))
      $('#fairFieldDashboardBtn').onclick = async () => {
        /* fairConnectMobile */ const m = await import('./field-lead-dashboard.js');
        m.openFieldLeadDashboardModal(fid, fairData, ctx);
      };
    if ($('#fairConflictsBtn'))
      $('#fairConflictsBtn').onclick = async () => {
        const m = await import('./conflict-radar.js');
        m.openConflictRadarModal({ ...ctx, openFairDetail }, fid);
      };
    if ($('#fairCloneQuick')) $('#fairCloneQuick').onclick = () => duplicateFair(fid);
    $('#fairBack').onclick = () => {
      $('#pageTitle').textContent = 'Feiras';
      $('#crumb').textContent = 'Stand Logistics › Feiras';
      renderFairs();
    };
    $('#fairMission').onclick = () => {
      const w = window.open('about:blank', '_blank');
      if (!w) return toast('Não foi possível abrir a ficha. Verifica se as janelas estão permitidas.');
      w.document.write(
        '<!doctype html><meta charset="utf-8"><title>A preparar ficha de missão…</title><body style="font:14px system-ui;padding:30px">A preparar ficha de missão…</body>',
      );
      openFairMissionSheet(fid, w).catch((e) => {
        try {
          w.close();
        } catch {}
        toast('Não foi possível gerar a ficha de missão: ' + e.message);
      });
    };
    $('#fairDossier').onclick = () => {
      const w = window.open('about:blank', '_blank');
      if (!w) return toast('Não foi possível abrir o dossier. Verifica se as janelas estão permitidas.');
      w.document.write(
        '<!doctype html><meta charset="utf-8"><title>A preparar dossier…</title><body style="font:14px system-ui;padding:30px">A preparar dossier…</body>',
      );
      openFairDossier(fid, w).catch((e) => {
        try {
          w.close();
        } catch {}
        toast('Não foi possível gerar o dossier: ' + e.message);
      });
    };
    if ($('#fairPreparationEdit')) $('#fairPreparationEdit').onclick = () => editPreparationCriteria(fid);
    $('#fairEdit').onclick = () => editFair(fid);
    $('#fairStaffingEdit').onclick = () => editFairStaffingNeeds(fid);
    if ($('#fairSaveTemplate')) $('#fairSaveTemplate').onclick = () => saveFairAsTemplate(fid);
    if ($('#fairDuplicate')) $('#fairDuplicate').onclick = () => duplicateFair(fid);
    $('#fairBulk').onclick = () => fairBulkModal(fid);
    $('#fairTeamBulk').onclick = () => fairBulkTeam(fid);
    $('#fairTravelBulk').onclick = () => fairBulkTravel(fid);
    $('#fairCompleteBulk').onclick = () => fairBulkComplete(fid);
    $('#fairAddProject').onclick = () => editProject('', fid);
    $('#fairAddFile').onclick = () => uploadEntityFile('fair', fid, { fairId: fid });
    $('#fairAddPoint').onclick = () => fairQuickPoint(fid);
    $('#fairAddContact').onclick = () => fairQuickContact(fid);
    $('#fairAddOccurrence').onclick = () => fairQuickOccurrence(fid);
    if ($('#fairAddTruck'))
      $('#fairAddTruck').onclick = () =>
        import('./transport/truck-form.js').then((m) => m.openTruckForm(fid, tfCtx()));
    if ($('#fairLoadChecklist')) $('#fairLoadChecklist').onclick = () => fairLoadChecklistTemplate(fid);
    if ($('#fairAddChecklist')) $('#fairAddChecklist').onclick = () => fairQuickChecklist(fid);
    $('#fairAddStay').onclick = () => fairQuickStay(fid);
    $('#fairAddTravel').onclick = () => fairQuickTravel(fid);
    $('#fairOpenFinance').onclick = () => goScoped('finance', fid);
    if ($('#fairOpenFinanceTop')) $('#fairOpenFinanceTop').onclick = () => goScoped('finance', fid);
    if ($('#fairOpenProcurement')) $('#fairOpenProcurement').onclick = () => goScoped('procurement', fid);
    if ($('#fairOpenPlanning')) $('#fairOpenPlanning').onclick = () => goScoped('planning', fid);
    bindMoneySection(fid, ctx, d, openFairDetail);
    bindPeopleBoard(
      fid,
      { api, toast, openQuickTravel: fairQuickTravel, openQuickStay: fairQuickStay, revealFairElement },
      d,
      openFairDetail,
    );
    bindTransportSection(fid, { ...ctx, fairData }, d, openFairDetail);
    bindFairDropzone(fid);
    if ($('#fairOpenAttendance'))
      $('#fairOpenAttendance').onclick = () => fairAttendanceGrid(fid, d.fair_team, d.workers);
    if ($('#fairAddTransportDoc')) $('#fairAddTransportDoc').onclick = () => fairQuickTransportDoc(fid, '');
    if ($('#fairCloseoutBtn'))
      $('#fairCloseoutBtn').onclick = () => fairCloseoutModal(fid, closeout, d.suppliers, d.truck);
    if ($('#fairOfflineBriefcase'))
      $('#fairOfflineBriefcase').onclick = async () => {
        const m = await import('./fair-offline-briefcase.js');
        m.openOfflineBriefcaseModal(fid, fairData, ctx);
      };
    if ($('#fairCredMatrixBtn'))
      $('#fairCredMatrixBtn').onclick = async () => {
        const m = await import('./fair-credentials-travel.js');
        m.openCredentialsMatrixModal(fid, fairData, { ...ctx, openFairDetail });
      };
    if ($('#fairTravelAgencyBtn'))
      $('#fairTravelAgencyBtn').onclick = async () => {
        const m = await import('./fair-credentials-travel.js');
        m.openTravelAgencyAndItinerariesModal(fid, fairData, ctx);
      };
    if ($('#fairSubTimesheetBtn'))
      $('#fairSubTimesheetBtn').onclick = async () => {
        const m = await import('./subcontractor-timesheet.js');
        m.openSubcontractorTimesheetModal(fid, fairData, ctx);
      };
    if ($('#fairRoomingList'))
      $('#fairRoomingList').onclick = async () => {
        const m = await import('./fair-printables.js');
        m.openRoomingListModal(fid, '', fairData, ctx);
      };
    if ($('#fairCloseoutEdit'))
      $('#fairCloseoutEdit').onclick = () => fairCloseoutModal(fid, closeout, d.suppliers, d.truck);
    const root = $('#view'),
      click = async (e) => {
        const b = e.target.closest(
          '[data-fair-setup-action],[data-fair-room],[data-stay-rooming],[data-truck-adjudicate],[data-stay-adjudicate],[data-travel-adjudicate],[data-truck-cargo],[data-truck-claim],[data-fair-project-clone],[data-fair-review],[data-fair-file],[data-fair-plan],[data-fair-file-del],[data-fair-worker],[data-fair-role],[data-fair-project-open],[data-fair-project-edit],[data-fair-point],[data-checklist-edit],[data-fair-contact],[data-fair-occurrence],[data-fair-truck],[data-truck-add-doc],[data-transport-doc-edit],[data-att-worker],[data-fair-stay],[data-fair-travel],[data-fair-delete]',
        );
        if (!b || !root.contains(b)) return;
        if (b.dataset.fairSetupAction)
          return {
            project: () => editProject('', fid),
            team: () => fairBulkTeam(fid),
            point: () => fairQuickPoint(fid),
            file: () => uploadEntityFile('fair', fid, { fairId: fid }),
            stay: () => fairQuickStay(fid),
            travel: () => fairQuickTravel(fid),
          }[b.dataset.fairSetupAction]?.();
        if (b.dataset.truckAdjudicate) return editFairTruck(b.dataset.truckAdjudicate, fid, true);
        if (b.dataset.stayAdjudicate) return editFairStay(b.dataset.stayAdjudicate, fid, true);
        if (b.dataset.travelAdjudicate) return editTravel(b.dataset.travelAdjudicate);
        if (b.dataset.fairProjectClone) {
          const m = await import('./fair-offline-briefcase.js');
          return m.openCloneStandModal(b.dataset.fairProjectClone, fid, fairData, { ...ctx, openFairDetail });
        }
        if (b.dataset.truckCargo) {
          const m = await import('./fair-cargo-planner.js');
          return m.openCargoPlannerModal(fid, b.dataset.truckCargo, fairData, ctx);
        }
        if (b.dataset.truckClaim) {
          const m = await import('./cargo-damage-claims.js');
          return m.openCargoDamageClaimsModal(fid, b.dataset.truckClaim, fairData, ctx);
        }
        if (b.dataset.stayRooming) {
          const m = await import('./fair-printables.js');
          return m.openRoomingListModal(fid, b.dataset.stayRooming, fairData, ctx);
        }
        if (b.dataset.fairRoom) return openRoomPlanner(fid, b.dataset.fairRoom);
        if (b.dataset.fairReview) return openFairDetail(b.dataset.fairReview);
        if (b.dataset.fairFile || b.dataset.fairPlan)
          return openAuth(
            '/attachments/' + encodeURIComponent(b.dataset.fairFile || b.dataset.fairPlan) + '/download',
          );
        if (b.dataset.fairFileDel) {
          if (confirm('Arquivar este ficheiro?')) {
            await api('/attachments/' + encodeURIComponent(b.dataset.fairFileDel), { method: 'DELETE' });
            openFairDetail(fid);
          }
          return;
        }
        if (b.dataset.fairWorker) return workerProfile(b.dataset.fairWorker);
        if (b.dataset.fairRole) return editFairTeamRole(fid, b.dataset.fairRole);
        if (b.dataset.fairProjectOpen || b.dataset.fairProjectEdit)
          return editProject(b.dataset.fairProjectOpen || b.dataset.fairProjectEdit, fid);
        if (b.dataset.fairPoint) {
          const [type, id] = b.dataset.fairPoint.split('|');
          return editFairPoint(type, id, fid);
        }
        if (b.dataset.checklistEdit) return fairQuickChecklist(fid, b.dataset.checklistEdit);
        if (b.dataset.fairContact) return editFairContact(b.dataset.fairContact, fid);
        if (b.dataset.fairOccurrence) return editFairOccurrence(b.dataset.fairOccurrence, fid);
        if (b.dataset.fairTruck) return editFairTruck(b.dataset.fairTruck, fid);
        if (b.dataset.truckAddDoc) return fairQuickTransportDoc(fid, b.dataset.truckAddDoc);
        if (b.dataset.transportDocEdit) return fairQuickTransportDoc(fid, '', b.dataset.transportDocEdit);
        if (b.dataset.attWorker)
          return fairAttendanceWorkerDetail(fid, b.dataset.attWorker, d.fair_attendance, d.workers);
        if (b.dataset.fairStay) return editFairStay(b.dataset.fairStay, fid);
        if (b.dataset.fairTravel) return editTravel(b.dataset.fairTravel);
        if (b.dataset.fairDelete) {
          const [type, id, label] = b.dataset.fairDelete.split('|');
          return deleteFairEntity(type, id, fid, label);
        }
      };
    const change = async (e) => {
      const rubBudget = e.target.closest('[data-rubric-budget]');
      if (rubBudget && root.contains(rubBudget)) {
        await saveDirectRubricAmount({
          fairId: fid,
          rubricLabel: rubBudget.dataset.rubricBudget,
          kind: 'budget',
          amount: Number(rubBudget.value || 0),
          budgets: d.budget,
          costs: d.cost,
          api,
        });
        toast('Orçamento da rubrica atualizado');
        return openFairDetail(fid);
      }
      const rubCost = e.target.closest('[data-rubric-cost]');
      if (rubCost && root.contains(rubCost)) {
        const s = await saveDirectRubricAmount({
          fairId: fid,
          rubricLabel: rubCost.dataset.rubricCost,
          kind: 'cost',
          amount: Number(rubCost.value || 0),
          budgets: d.budget,
          costs: d.cost,
          api,
        });
        toast(
          s.abaixo
            ? `As linhas ligadas já somam ${euro(s.ligadas)}; a linha direta fica a 0 €.`
            : 'Gasto / Adjudicado da rubrica atualizado',
        );
        return openFairDetail(fid);
      }
      const chk = e.target.closest('[data-checklist-toggle]');
      if (chk && root.contains(chk)) {
        const id = chk.dataset.checklistToggle,
          checked = chk.checked;
        await api('/records/fair_checklist/' + encodeURIComponent(id), {
          method: 'PATCH',
          json: { checked, checkedAt: checked ? new Date().toISOString() : '' },
        });
        toast(checked ? 'Item marcado como verificado' : 'Item desmarcado');
        return openFairDetail(fid);
      }
      const sel = e.target.closest('[data-inline-point-state]');
      if (!sel || !root.contains(sel)) return;
      const [type, id] = sel.dataset.inlinePointState.split('|'),
        src = (type === 'task' ? d.task : d.requirement).find((x) => String(x.id) === String(id));
      if (!src) return;
      const state = sel.value;
      await api('/records/' + type + '/' + encodeURIComponent(id), {
        method: 'PATCH',
        json: { state, completedAt: state === 'Concluído' ? new Date().toISOString() : '' },
      });
      src.state = state;
      src.completedAt = state === 'Concluído' ? new Date().toISOString() : '';
      toast('Estado atualizado');
      await openFairDetail(fid);
    };
    const clickSafe = (e) =>
        Promise.resolve(click(e)).catch((err) => toast('Não foi possível concluir: ' + err.message)),
      changeSafe = (e) =>
        Promise.resolve(change(e)).catch((err) => toast('Não foi possível guardar: ' + err.message));
    root.addEventListener('click', clickSafe);
    root.addEventListener('change', changeSafe);
    detailCleanup = () => {
      untrack();
      root.removeEventListener('click', clickSafe);
      root.removeEventListener('change', changeSafe);
    };
    if ($('#fairClose')) $('#fairClose').onclick = () => closeFair(fid);
    if ($('#fairReopen')) $('#fairReopen').onclick = () => reopenFair(fid);
  }

  async function fairAttendanceGrid(fid, fairTeam, workers) {
    const wm = new Map((workers || []).map((x) => [String(x.id), x]));
    const teamList = (fairTeam || [])
      .map((t) => ({ workerId: t.workerId, role: t.role, worker: wm.get(String(t.workerId)) }))
      .filter((x) => x.worker);
    const allAtt = (await api('/records/fair_attendance?fairId=' + encodeURIComponent(fid))).items || [];
    const today = new Date().toISOString().slice(0, 10);
    let selectedDate = today;

    function renderGridContent(curDate) {
      const dayRecords = allAtt.filter((x) => x.date === curDate);
      const recMap = new Map(dayRecords.map((x) => [String(x.workerId), x]));

      const rows = teamList
        .map((t) => {
          const wid = String(t.workerId);
          const rec = recMap.get(wid) || {};
          const status = rec.status || 'Presente';
          const hours = rec.hours != null ? rec.hours : 8;
          const extraHours = rec.extraHours != null ? rec.extraHours : 0;
          const notes = rec.notes || '';
          return `<tr data-wid="${esc(wid)}" data-att-id="${esc(rec.id || '')}">
        <td><b>${esc(t.worker.name)}</b><br><small class="muted">${esc(t.role || t.worker.role || '—')}</small></td>
        <td>
          <select class="att-status" style="padding:4px;border:1px solid #cbd5e1;border-radius:4px">
            ${['Presente', 'Viagem', 'Folga', 'Falta'].map((s) => `<option value="${s}" ${s === status ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </td>
        <td><input type="number" step="0.5" min="0" max="24" class="att-hours" value="${hours}" style="width:60px;padding:4px;border:1px solid #cbd5e1;border-radius:4px;text-align:right"></td>
        <td><input type="number" step="0.5" min="0" max="24" class="att-extra" value="${extraHours}" style="width:60px;padding:4px;border:1px solid #cbd5e1;border-radius:4px;text-align:right"></td>
        <td><input type="text" class="att-notes" placeholder="Obs..." value="${esc(notes)}" style="width:100%;padding:4px;border:1px solid #cbd5e1;border-radius:4px"></td>
      </tr>`;
        })
        .join('');

      return `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
        <label style="display:flex;align-items:center;gap:8px;margin:0;font-weight:600">
          Data: <input type="date" id="attDateInput" value="${curDate}" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:4px">
        </label>
        <div style="font-size:12px;color:#64748b">
          Total equipa no dia: <b>${teamList.length}</b> pessoa(s)
        </div>
      </div>
      <div style="max-height:360px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:6px">
        <table class="table" style="margin:0;font-size:13px;width:100%">
          <thead>
            <tr style="background:#f8fafc;position:sticky;top:0;z-index:1">
              <th>Trabalhador</th>
              <th style="width:120px">Presença</th>
              <th style="width:80px;text-align:right">Horas</th>
              <th style="width:80px;text-align:right">H. Extra</th>
              <th>Notas</th>
            </tr>
          </thead>
          <tbody id="attTableBody">
            ${rows || '<tr><td colspan="5" class="empty">Sem equipa atribuída a esta feira.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
    }

    modal(`<div class="modal-head"><div><h3>Registo de Presenças & Horas no Terreno</h3><small>Marcação diária por trabalhador.</small></div><button class="btn" data-close>Fechar</button></div>
    <div id="attModalBody" style="padding:16px 0">${renderGridContent(selectedDate)}</div>
    <div class="modal-actions full" style="margin-top:16px">
      <button type="button" class="btn" data-close>Fechar</button>
      <button type="button" class="btn primary" id="attSaveDayBtn">Guardar Dia</button>
    </div>`);

    const attachEvents = (curDate) => {
      const dateInput = $('#attDateInput');
      if (dateInput) {
        dateInput.onchange = (e) => {
          selectedDate = e.target.value;
          $('#attModalBody').innerHTML = renderGridContent(selectedDate);
          attachEvents(selectedDate);
        };
      }
      const saveBtn = $('#attSaveDayBtn');
      if (saveBtn) {
        saveBtn.onclick = async () => {
          const rows = $$('#attTableBody tr[data-wid]');
          let saved = 0;
          for (const row of rows) {
            const wid = row.dataset.wid;
            const existingId = row.dataset.attId;
            const status = row.querySelector('.att-status')?.value || 'Presente';
            const hours = Number(row.querySelector('.att-hours')?.value || 0);
            const extraHours = Number(row.querySelector('.att-extra')?.value || 0);
            const notes = row.querySelector('.att-notes')?.value?.trim() || '';

            const payload = {
              fairId: fid,
              workerId: wid,
              date: selectedDate,
              status,
              hours,
              extraHours,
              notes,
            };
            if (existingId) {
              await api('/records/fair_attendance/' + encodeURIComponent(existingId), {
                method: 'PATCH',
                json: payload,
              });
            } else {
              const res = await api('/records/fair_attendance', { method: 'POST', json: payload });
              if (res?.item?.id) row.dataset.attId = res.item.id;
            }
            saved++;
          }
          toast(`Presenças de ${selectedDate} guardadas (${saved} pessoas)`);
          closeModal();
          openFairDetail(fid);
        };
      }
    };

    attachEvents(selectedDate);
  }

  async function fairAttendanceWorkerDetail(fid, wid, attendances, workers) {
    const w = (workers || []).find((x) => String(x.id) === String(wid)),
      list = (attendances || [])
        .filter((x) => String(x.workerId) === String(wid))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const totH = list.reduce((n, x) => n + Number(x.hours || 0), 0),
      totEx = list.reduce((n, x) => n + Number(x.extraHours || 0), 0);
    modal(
      `<div class="modal-head"><div><h3>Presenças de ${esc(w?.name || 'Trabalhador')}</h3><small>Total: <b>${totH}h normais</b> + <b>${totEx}h extra</b> em ${__pl(list.length, 'dia', 'dias')}</small></div><button class="btn" data-close>Fechar</button></div><div style="max-height:360px;overflow-y:auto;margin:12px 0"><table class="table" style="font-size:13px;width:100%"><thead><tr><th>Data</th><th>Estado</th><th style="text-align:right">Horas</th><th style="text-align:right">Extra</th><th>Notas</th><th></th></tr></thead><tbody>${list.map((r) => `<tr><td><b>${fmtDate(r.date)}</b></td><td><span class="tag ${r.status === 'Presente' ? 'ok' : r.status === 'Viagem' ? 'warn' : ''}">${esc(r.status || 'Presente')}</span></td><td style="text-align:right">${r.hours || 0}h</td><td style="text-align:right">${r.extraHours ? `+${r.extraHours}h` : '—'}</td><td>${esc(r.notes || '—')}</td><td><button class="icon-btn danger" data-del-att="${esc(r.id)}" title="Eliminar">×</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Sem registos de presença para este trabalhador.</td></tr>'}</tbody></table></div><div class="modal-actions full"><button type="button" class="btn primary" data-close>Fechar</button></div>`,
    );
    $$('[data-del-att]').forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm('Eliminar este registo de presença?')) return;
        await api('/records/fair_attendance/' + encodeURIComponent(btn.dataset.delAtt), { method: 'DELETE' });
        closeModal();
        toast('Registo eliminado');
        openFairDetail(fid);
      };
    });
  }
  const tfCtx = () => ({
    $,
    esc,
    api,
    records,
    modal,
    closeModal,
    toast,
    selectOptions,
    openFairDetail,
    fairData,
  });
  async function fairQuickTransportDoc(fid, truckId = '', id = '') {
    const m = await import('./transport/truck-form.js');
    return m.openTransportDocForm(fid, tfCtx(), { truckId, id });
  }
  async function fairCloseoutModal(fid, closeout, suppliers, trucks) {
    const supList = suppliers || [],
      existingRatings = closeout?.supplierRatings || {};
    modal(
      `<div class="modal-head"><div><h3>Relatório de Encerramento & Pós-Feira</h3><small>Avaliação da operação, materiais e fornecedores.</small></div><button class="btn" data-close>Fechar</button></div><form id="closeoutForm" class="form"><label class="full">Retorno de Material & Desmontagem<textarea id="coMaterial" rows="3" placeholder="Estado do material recolhido, sobras, devoluções, danos a reportar...">${esc(closeout?.materialReturn || '')}</textarea></label><label class="full">Lições Aprendidas & O que Correu Bem / Mal<textarea id="coLessons" rows="3" placeholder="Aspetos a manter e pontos críticos a corrigir na próxima edição da feira...">${esc(closeout?.lessonsLearned || '')}</textarea></label><label class="full">Feedback da Equipa & Clientes<textarea id="coTeam" rows="2" placeholder="Comentários dos montadores, recetividade dos clientes, clima de trabalho...">${esc(closeout?.teamFeedback || '')}</textarea></label>${
        supList.length
          ? `<div class="full" style="margin-top:10px"><b>Avaliação de Fornecedores / Parceiros:</b><div style="margin-top:8px;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px">${supList
              .slice(0, 8)
              .map((s) => {
                const sid = String(s.id),
                  curVal = existingRatings[sid] || '5';
                return `<div style="background:#f8fafc;border:1px solid #e2e8f0;padding:8px;border-radius:6px"><b>${esc(s.name || 'Fornecedor')}</b><br><small class="muted">${esc(s.category || 'Parceiro')}</small><div style="margin-top:6px"><select class="co-sup-rating" data-sid="${esc(sid)}" style="width:100%;padding:4px;border:1px solid #cbd5e1;border-radius:4px">${[5, 4, 3, 2, 1].map((num) => `<option value="${num}" ${String(num) === String(curVal) ? 'selected' : ''}>${num} ★ - ${num >= 4 ? 'Bom' : num === 3 ? 'Satisfatório' : 'Mau'}</option>`).join('')}</select></div></div>`;
              })
              .join('')}</div></div>`
          : ''
      }<div class="modal-actions full" style="margin-top:16px"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar Encerramento</button></div></form>`,
    );
    $('#closeoutForm').onsubmit = async (e) => {
      e.preventDefault();
      const supplierRatings = {};
      $$('.co-sup-rating').forEach((sel) => {
        supplierRatings[sel.dataset.sid] = sel.value;
      });
      const payload = {
        fairId: fid,
        materialReturn: $('#coMaterial').value.trim(),
        lessonsLearned: $('#coLessons').value.trim(),
        teamFeedback: $('#coTeam').value.trim(),
        supplierRatings,
        closedAt: closeout?.closedAt || new Date().toISOString(),
      };
      if (closeout?.id)
        await api('/records/fair_closeout/' + encodeURIComponent(closeout.id), {
          method: 'PATCH',
          json: payload,
        });
      else await api('/records/fair_closeout', { method: 'POST', json: payload });
      closeModal();
      toast('Relatório de encerramento guardado');
      openFairDetail(fid);
    };
  }

  async function deleteFairEntity(type, id, fid, label = 'Registo') {
    if (!confirm(`Eliminar ${label}? Esta ação fica registada no histórico.`)) return;
    if (type === 'project') {
      const r = await api('/projects/bulk-delete-safe', { method: 'POST', json: { ids: [id] } }),
        blocked = r.blocked?.[0];
      if (blocked)
        return toast(
          `Não é possível eliminar: este Projeto tem ${__pl(blocked.dependencies, 'registo associado', 'registos associados')}.`,
        );
      toast(`${label} eliminado`);
      return openFairDetail(fid, activeScope);
    }
    await api('/records/' + encodeURIComponent(type) + '/' + encodeURIComponent(id), { method: 'DELETE' });
    toast(`${label} eliminado`);
    openFairDetail(fid, activeScope);
  }
  async function editFairPoint(type, id, fid) {
    const old = (await api('/records/' + type + '/' + encodeURIComponent(id))).item;
    modal(
      `<div class="modal-head"><h3>Editar ${type === 'task' ? 'Tarefa' : 'Requisito'}</h3><button class="btn" data-close>Fechar</button></div><form id="editPointForm" class="form"><label class="full">Alínea / Título<input id="eptTitle" value="${esc(old.title || '')}" required></label><label>Quem Trata<select id="eptHandledBy">${['Nós', 'Cliente'].map((x) => `<option ${x === (old.handledBy || 'Nós') ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>Data Limite / Prazo<input id="eptDue" type="date" value="${esc(old.due || '')}"></label><label>Estado<select id="eptState">${(type === 'task' ? ['Por fazer', 'Em curso', 'Concluído'] : ['Por tratar', 'Em curso', 'Concluído', 'Não aplicável']).map((x) => `<option ${x === old.state ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label class="full">Notas<textarea id="eptNotes" rows="2">${esc(old.notes || '')}</textarea></label><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    $('#editPointForm').onsubmit = async (e) => {
      e.preventDefault();
      const data = {
        ...old,
        title: $('#eptTitle').value.trim(),
        handledBy: $('#eptHandledBy').value,
        due: $('#eptDue').value,
        state: $('#eptState').value,
        notes: $('#eptNotes').value.trim(),
      };
      if (data.state === 'Concluído' && !data.completedAt) data.completedAt = new Date().toISOString();
      if (data.state !== 'Concluído') data.completedAt = '';
      await api('/records/' + type + '/' + encodeURIComponent(id), { method: 'PATCH', json: data });
      api('/automations/evaluate', { method: 'POST', json: {} }).catch(() => {});
      closeModal();
      toast('Ponto atualizado e sincronizado');
      openFairDetail(fid);
    };
  }
  async function editFairContact(id, fid) {
    const old = (await api('/records/contact/' + encodeURIComponent(id))).item;
    modal(
      `<div class="modal-head"><h3>Editar contacto</h3><button class="btn" data-close>Fechar</button></div><form id="editContactForm" class="form"><label class="full">Nome / Entidade<input id="ecName" value="${esc(old.name || '')}" required></label><label>Função<input id="ecRole" value="${esc(old.role || '')}"></label><label>Telefone<input id="ecPhone" value="${esc(old.phone || '')}"></label><label>Email<input id="ecEmail" type="email" value="${esc(old.email || '')}"></label><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    $('#editContactForm').onsubmit = async (e) => {
      e.preventDefault();
      await api('/records/contact/' + encodeURIComponent(id), {
        method: 'PATCH',
        json: {
          ...old,
          name: $('#ecName').value.trim(),
          role: $('#ecRole').value.trim(),
          phone: $('#ecPhone').value.trim(),
          email: $('#ecEmail').value.trim(),
        },
      });
      closeModal();
      openFairDetail(fid);
    };
  }
  async function editFairOccurrence(id, fid) {
    const old = (await api('/records/occurrence/' + encodeURIComponent(id))).item;
    modal(
      `<div class="modal-head"><h3>Editar ocorrência</h3><button class="btn" data-close>Fechar</button></div><form id="editOccurrenceForm" class="form"><label>Tipo<input id="eoType" value="${esc(old.type || '')}"></label><label>Data<input id="eoDate" type="date" value="${esc(old.date || '')}"></label><label>Severidade<select id="eoSeverity">${['Baixa', 'Média', 'Alta'].map((x) => `<option ${x === old.severity ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label class="full">Descrição<textarea id="eoDesc" rows="3" required>${esc(old.description || '')}</textarea></label><label class="full">Resolução<textarea id="eoResolution" rows="2">${esc(old.resolution || '')}</textarea></label><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    $('#editOccurrenceForm').onsubmit = async (e) => {
      e.preventDefault();
      await api('/records/occurrence/' + encodeURIComponent(id), {
        method: 'PATCH',
        json: {
          ...old,
          type: $('#eoType').value.trim(),
          date: $('#eoDate').value,
          severity: $('#eoSeverity').value,
          description: $('#eoDesc').value.trim(),
          resolution: $('#eoResolution').value.trim(),
        },
      });
      closeModal();
      openFairDetail(fid);
    };
  }
  async function editFairTruck(id, fid, forceAdjudicate = false) {
    const m = await import('./transport/truck-form.js');
    return m.openTruckForm(fid, tfCtx(), { id, forceAdjudicate });
  }
  async function editFairStay(id, fid, forceAdjudicate = false) {
    const [old, suppliers, team, workers, costs] = await Promise.all([
        api('/records/accommodation/' + encodeURIComponent(id)).then((x) => x.item),
        records('supplier', { archived: 'all' }),
        records('fair_team', { fairId: fid, archived: 'all' }),
        records('worker', { archived: 'all' }),
        records('cost', { fairId: fid, archived: 'all' }),
      ]),
      hotels = suppliers.filter(
        (s) => !s.archived && (s.categories || []).some((c) => String(c).toLowerCase().includes('hotel')),
      ),
      assigned = new Set(team.map((x) => String(x.workerId))),
      selected = new Set(accommodationIds(old)),
      people = workers.filter((w) => assigned.has(String(w.id))),
      initSt = forceAdjudicate ? 'Adjudicado' : old.status || 'Em Cotação';
    modal(
      `<div class="modal-head"><div><h3>${forceAdjudicate ? 'Adjudicar / Editar Alojamento' : 'Editar Alojamento'}</h3><small>Define hotel, datas, valor e adjudicação direta para o Apuramento de Custos.</small></div><button class="btn" data-close>Fechar</button></div><form id="editStayForm" class="form"><label>Hotel / Fornecedor<select id="esSupplier">${selectOptions(hotels, old.supplierId, (x) => x.name, 'Sem fornecedor')}</select></label><label>Hotel<input id="esHotel" value="${esc(old.hotel || '')}"></label><label>Check-in<input id="esIn" type="date" value="${esc(old.checkin || '')}"></label><label>Check-out<input id="esOut" type="date" value="${esc(old.checkout || '')}"></label><label>Valor Total Alojamento (€)<input id="esCost" type="number" step="0.01" min="0" value="${old.costAmount || ''}" placeholder="0.00"></label><label>Estado Comercial<select id="esStatus"><option value="Em Cotação" ${initSt !== 'Adjudicado' ? 'selected' : ''}>Em Cotação / Reserva</option><option value="Adjudicado" ${initSt === 'Adjudicado' ? 'selected' : ''}>✓ Adjudicado (Lançar em Custos)</option></select></label><label class="full">Pessoas<div class="bulk-list compact">${people.map((w) => `<label><input type="checkbox" value="${esc(w.id)}" ${selected.has(String(w.id)) ? 'checked' : ''}> <span><b>${esc(w.name)}</b><small>${esc(w.role || '')}</small></span></label>`).join('')}</div></label><div class="modal-actions full"><button type="button" class="btn" id="esRooms">Mapa de quartos</button><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    $('#esSupplier').onchange = () => {
      const x = hotels.find((s) => String(s.id) === String($('#esSupplier').value));
      if (x) $('#esHotel').value = x.name;
    };
    $('#esRooms').onclick = () => {
      closeModal();
      openRoomPlanner(fid, id);
    };
    $('#editStayForm').onsubmit = async (e) => {
      e.preventDefault();
      if (!validateDateRange($('#esIn').value, $('#esOut').value, 'Alojamento')) return;
      const ids = $$('#editStayForm .bulk-list input:checked').map((x) => x.value),
        keep = new Set(ids.map(String)),
        rooms = accommodationRooms(old).map((r) => ({
          ...r,
          workerIds: r.workerIds.filter((w) => keep.has(String(w))),
        }));
      const costAmount = Number($('#esCost').value || 0),
        status = $('#esStatus').value,
        hotel = $('#esHotel').value.trim(),
        supplierId = $('#esSupplier').value;
      if (status === 'Adjudicado' && !(costAmount > 0))
        return toast('Indica o valor (€) para adjudicar e lançar em Custos.');
      await api('/records/accommodation/' + encodeURIComponent(id), {
        method: 'PATCH',
        json: {
          ...old,
          supplierId,
          hotel,
          checkin: $('#esIn').value,
          checkout: $('#esOut').value,
          costAmount,
          status,
          workerIds: ids,
          rooms,
        },
      });
      await syncEntityAdjudicationCost({
        fairId: fid,
        rubricKey: 'hotel',
        entityType: 'accommodation',
        entityId: id,
        supplierId,
        vendor: hotel,
        description: `Alojamento ${hotel}`,
        amount: costAmount,
        isAdjudicated: status === 'Adjudicado',
        costs,
        api,
      });
      closeModal();
      toast(
        status === 'Adjudicado' ? 'Alojamento adjudicado e sincronizado em Custos' : 'Alojamento atualizado',
      );
      openFairDetail(fid);
    };
  }
  async function openRoomPlanner(fid, stayId = '') {
    return openRoomPlannerImpl(fid, stayId, ctx, openFairDetail);
  }

  async function fairQuickPoint(fid) {
    modal(
      `<div class="modal-head"><h3>Nova Alínea / Ponto Operacional</h3><button class="btn" data-close>Fechar</button></div><form id="quickPoint" class="form"><label>Tipo<select id="qpType"><option value="task">Tarefa</option><option value="requirement">Requisito</option></select></label><label>Quem Trata<select id="qpHandledBy"><option value="Nós">Nós</option><option value="Cliente">Cliente</option></select></label><label>Data Limite / Prazo<input id="qpDue" type="date"></label><label class="full">Alínea / Título<input id="qpTitle" required></label><label class="full">Notas<textarea id="qpNotes" rows="2"></textarea></label><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Criar</button></div></form>`,
    );
    $('#quickPoint').onsubmit = async (e) => {
      e.preventDefault();
      const type = $('#qpType').value;
      await api('/records/' + type, {
        method: 'POST',
        json: {
          fairId: fid,
          title: $('#qpTitle').value.trim(),
          handledBy: $('#qpHandledBy').value,
          due: $('#qpDue').value,
          notes: $('#qpNotes').value.trim(),
          state: type === 'task' ? 'Por fazer' : 'Por tratar',
        },
      });
      api('/automations/evaluate', { method: 'POST', json: {} }).catch(() => {});
      closeModal();
      toast('Ponto criado e sincronizado com Alertas');
      openFairDetail(fid);
    };
  }
  async function fairQuickContact(fid) {
    const sups = (await records('supplier', { archived: 'all' })).filter((x) => !x.archived);
    modal(
      `<div class="modal-head"><h3>Novo contacto</h3><button class="btn" data-close>Fechar</button></div><form id="quickContact" class="form"><label class="full">Fornecedor (preenche os dados)<select id="qcSupplier">${selectOptions(sups, '', (x) => x.name, '— Contacto avulso —')}</select></label><label class="full">Nome / Entidade<input id="qcName" required></label><label>Telefone<input id="qcPhone"></label><label>Email<input id="qcEmail" type="email"></label><label>Função<input id="qcRole"></label><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    $('#qcSupplier').onchange = () => {
      const x = sups.find((y) => String(y.id) === $('#qcSupplier').value);
      if (!x) return;
      $('#qcName').value = x.contact ? `${x.contact} · ${x.name}` : x.name;
      $('#qcPhone').value = x.phone || '';
      $('#qcEmail').value = x.email || '';
      $('#qcRole').value = (x.categories || []).join(', ') || 'Fornecedor';
    };
    $('#quickContact').onsubmit = async (e) => {
      e.preventDefault();
      await api('/records/contact', {
        method: 'POST',
        json: {
          fairId: fid,
          name: $('#qcName').value.trim(),
          phone: $('#qcPhone').value.trim(),
          email: $('#qcEmail').value.trim(),
          role: $('#qcRole').value.trim(),
        },
      });
      closeModal();
      toast('Contacto criado');
      openFairDetail(fid);
    };
  }
  async function fairQuickOccurrence(fid) {
    modal(
      `<div class="modal-head"><h3>Nova ocorrência</h3><button class="btn" data-close>Fechar</button></div><form id="quickOccurrence" class="form"><label>Tipo<input id="qoType" placeholder="Logística, Danos, Acesso..."></label><label>Data<input id="qoDate" type="date" value="${isoDay(new Date())}"></label><label>Severidade<select id="qoSeverity"><option>Baixa</option><option selected>Média</option><option>Alta</option></select></label><label class="full">Descrição<textarea id="qoDesc" rows="3" required></textarea></label><label class="full">Resolução<textarea id="qoResolution" rows="2"></textarea></label><label class="full">Anexo (opcional) · fotografia, CMR, relatório…<input id="qoFile" type="file"></label><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    $('#quickOccurrence').onsubmit = async (e) => {
      e.preventDefault();
      const res = await api('/records/occurrence', {
          method: 'POST',
          json: {
            fairId: fid,
            type: $('#qoType').value.trim(),
            date: $('#qoDate').value,
            severity: $('#qoSeverity').value,
            description: $('#qoDesc').value.trim(),
            resolution: $('#qoResolution').value.trim(),
          },
        }),
        file = $('#qoFile')?.files?.[0];
      if (file && res?.item?.id)
        await uploadAttachment(file, {
          entityType: 'occurrence',
          entityId: res.item.id,
          fairId: fid,
          category: 'Ocorrência',
        });
      closeModal();
      toast(file ? 'Ocorrência e anexo registados' : 'Ocorrência registada');
      openFairDetail(fid);
    };
  }
  async function fairQuickStay(fid, o) {
    const m = await import('./fair-page/sections/quick-stay.js');
    return m.openQuickStay(
      fid,
      {
        $,
        $$,
        esc,
        api,
        records,
        modal,
        closeModal,
        toast,
        selectOptions,
        validateDateRange,
        openFairDetail,
      },
      o,
    );
  }
  async function fairQuickTravel(fid, o) {
    const m = await import('./travel-roundtrip.js');
    return m.openRoundTripTravelModal(
      fid,
      { $, $$, esc, api, records, modal, closeModal, toast, selectOptions, openFairDetail },
      o,
    );
  }
  async function fairQuickChecklist(fid, id = '') {
    const old = id
      ? (await api('/records/fair_checklist/' + encodeURIComponent(id))).item
      : {
          stage: 'Carga Armazém',
          category: 'Ferramentas',
          title: '',
          quantity: '',
          notes: '',
          checked: false,
        };
    const stages = [
      'Carga Armazém',
      'Descarga Recinto',
      'Montagem',
      'Desmontagem',
      'Retorno Armazém',
      'Geral',
    ];
    const categories = [
      'Ferramentas',
      'Ferragens',
      'EPIs',
      'Eletricidade',
      'Iluminação',
      'Acessos',
      'Embalagem',
      'Documentação',
      'Logística',
      'Acabamentos',
      'Limpeza',
      'Inventário',
      'Outro',
    ];
    modal(`<div class="modal-head"><h3>${id ? 'Editar item de checklist' : 'Novo item de checklist'}</h3><button class="btn" data-close>Fechar</button></div><form id="quickChecklistForm" class="form">
    <label>Fase<select id="qckStage">${stages.map((s) => `<option ${s === old.stage ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label>Categoria<select id="qckCategory">${categories.map((c) => `<option ${c === old.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <label class="full">Descrição do material / equipamento<input id="qckTitle" value="${esc(old.title || '')}" placeholder="Ex: Mala de berbequins a bateria" required></label>
    <label>Quantidade / Volumes<input id="qckQty" value="${esc(old.quantity || '')}" placeholder="Ex: 2 caixas, 100 un"></label>
    <label>Estado da conferência<select id="qckChecked"><option value="0" ${!old.checked ? 'selected' : ''}>Pendente</option><option value="1" ${old.checked ? 'selected' : ''}>Verificado / Carregado</option></select></label>
    <label class="full">Notas / Localização no camião<textarea id="qckNotes" rows="2" placeholder="Ex: Carregado na frente do camião">${esc(old.notes || '')}</textarea></label>
    <div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div>
  </form>`);
    $('#quickChecklistForm').onsubmit = async (e) => {
      e.preventDefault();
      const isChecked = $('#qckChecked').value === '1';
      const payload = {
        ...old,
        fairId: fid,
        stage: $('#qckStage').value,
        category: $('#qckCategory').value,
        title: $('#qckTitle').value.trim(),
        quantity: $('#qckQty').value.trim(),
        checked: isChecked,
        checkedAt: isChecked ? old.checkedAt || new Date().toISOString() : '',
        notes: $('#qckNotes').value.trim(),
      };
      if (id) {
        await api('/records/fair_checklist/' + encodeURIComponent(id), { method: 'PATCH', json: payload });
        toast('Item atualizado');
      } else {
        await api('/records/fair_checklist', { method: 'POST', json: payload });
        toast('Item adicionado à checklist');
      }
      closeModal();
      openFairDetail(fid);
    };
  }
  async function fairLoadChecklistTemplate(fid) {
    if (!confirm('Carregar a checklist modelo de logística (15 itens padrão para transporte e montagem)?'))
      return;
    const items = [
      {
        stage: 'Carga Armazém',
        category: 'Ferramentas',
        title: 'Caixas de ferramentas gerais e berbequins a bateria carregados',
        quantity: '2 malas',
      },
      {
        stage: 'Carga Armazém',
        category: 'Ferragens',
        title: 'Malas de parafusaria, buchas, suportes e fixações de stand',
        quantity: '1 kit',
      },
      {
        stage: 'Carga Armazém',
        category: 'EPIs',
        title: 'EPIs completos (calçado biqueira de aço, coletes e luvas)',
        quantity: 'Qtd equipa',
      },
      {
        stage: 'Carga Armazém',
        category: 'Ferramentas',
        title: 'Níveis, lasers de alinhamento e fitas métricas',
        quantity: '1 kit',
      },
      {
        stage: 'Carga Armazém',
        category: 'Eletricidade',
        title: 'Quadros de obra, extensões elétricas 230V e adaptadores de tomada',
        quantity: '1 conjunto',
      },
      {
        stage: 'Carga Armazém',
        category: 'Iluminação',
        title: 'Focos, calhas de iluminação e lâmpadas de substituição',
        quantity: 'Cfe. projeto',
      },
      {
        stage: 'Carga Armazém',
        category: 'Acessos',
        title: 'Escadotes de alumínio inspecionados e certificados',
        quantity: '2 un',
      },
      {
        stage: 'Carga Armazém',
        category: 'Embalagem',
        title: 'Mantas de proteção, filme estirável e fita adesiva de embalagem',
        quantity: '1 lote',
      },
      {
        stage: 'Descarga Recinto',
        category: 'Documentação',
        title: 'Passes de acesso de viatura, crachás e credenciais de montador',
        quantity: 'P/ equipa',
      },
      {
        stage: 'Descarga Recinto',
        category: 'Logística',
        title: 'Conferência de volumes e estruturas descarregadas vs guia de transporte',
        quantity: '100%',
      },
      {
        stage: 'Descarga Recinto',
        category: 'Eletricidade',
        title: 'Localização e teste do quadro/ponto de fornecimento elétrico do recinto',
        quantity: '1 ponto',
      },
      {
        stage: 'Montagem',
        category: 'Acabamentos',
        title: 'Kit de pintura e retoques (tintas, trinchas, rolos e espátulas)',
        quantity: '1 kit',
      },
      {
        stage: 'Montagem',
        category: 'Limpeza',
        title: 'Aspirador industrial, panos e produtos de limpeza para entrega do stand',
        quantity: '1 kit',
      },
      {
        stage: 'Desmontagem',
        category: 'Logística',
        title: 'Paletes e materiais de proteção para embalamento de retorno',
        quantity: '1 lote',
      },
      {
        stage: 'Desmontagem',
        category: 'Inventário',
        title: 'Conferência completa de ferramentas e máquinas antes de fechar o camião',
        quantity: '100%',
      },
    ];
    for (const it of items) {
      await api('/records/fair_checklist', { method: 'POST', json: { ...it, fairId: fid, checked: false } });
    }
    toast('Checklist padrão carregada com sucesso');
    openFairDetail(fid);
  }

  async function fairBulkModal(fid) {
    modal(
      `<div class="modal-head"><h3>Operações em massa</h3><button class="btn" data-close>Fechar</button></div><div class="bulk-menu"><button class="bulk-choice" id="bulkTeamChoice"><b>👷 Equipa</b><span>Adicionar/remover vários trabalhadores</span></button><button class="bulk-choice" id="bulkTravelChoice"><b>✈️ Viagens</b><span>Alterar o estado de vários passageiros</span></button><button class="bulk-choice" id="bulkDoneChoice"><b>✓ Tarefas/Requisitos</b><span>Concluir vários pontos de uma vez</span></button></div>`,
    );
    $('#bulkTeamChoice').onclick = () => {
      closeModal();
      fairBulkTeam(fid);
    };
    $('#bulkTravelChoice').onclick = () => {
      closeModal();
      fairBulkTravel(fid);
    };
    $('#bulkDoneChoice').onclick = () => {
      closeModal();
      fairBulkComplete(fid);
    };
  }
  async function editFairTeamRole(fid, wid) {
    const [rows, worker] = await Promise.all([
        records('fair_team', { fairId: fid, archived: 'all' }),
        api('/records/worker/' + encodeURIComponent(wid)).then((x) => x.item),
      ]),
      row = rows.find((x) => String(x.workerId) === String(wid));
    if (!row) return;
    modal(
      `<div class="modal-head"><div><h3>Função na Feira</h3><small>${esc(worker.name || 'Trabalhador')} · a função específica substitui a função-base apenas nesta Feira.</small></div><button class="btn" data-close>Fechar</button></div><form id="fairTeamRoleForm" class="form"><label class="full">Função nesta Feira<input id="fairTeamRole" value="${esc(row.role || '')}" placeholder="${esc(worker.role || 'Função-base do trabalhador')}"></label><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    $('#fairTeamRoleForm').onsubmit = async (e) => {
      e.preventDefault();
      await api('/records/fair_team/' + encodeURIComponent(row.id), {
        method: 'PATCH',
        json: { ...row, role: $('#fairTeamRole').value.trim() },
      });
      closeModal();
      toast('Função na Feira atualizada');
      openFairDetail(fid);
    };
  }
  async function fairBulkTeam(fid) {
    const [workers, team] = await Promise.all([
        records('worker', { archived: 'all' }),
        records('fair_team', { fairId: fid, archived: 'all' }),
      ]),
      assigned = new Set(team.map((x) => String(x.workerId))),
      active = workers.filter((w) => !w.archived);
    modal(
      `<div class="modal-head"><div><h3>Equipa em massa</h3><small>Pesquisa, seleciona e aplica uma ação.</small></div><button class="btn" data-close>Fechar</button></div><form id="bulkTeamForm"><div class="bulk-toolbar"><select id="bulkTeamAction"><option value="add">Adicionar à Feira</option><option value="remove">Remover da Feira</option></select><input id="bulkTeamRole" placeholder="Função na Feira (opcional)"><input id="bulkTeamQ" placeholder="Pesquisar pessoa..."><button type="button" class="btn" id="bulkSelectAll">Todos visíveis</button><button type="button" class="btn" id="bulkClearAll">Limpar</button></div><div id="bulkTeamList" class="bulk-list"></div><div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Aplicar</button></div></form>`,
    );
    const paint = () => {
      const q = $('#bulkTeamQ').value.toLowerCase(),
        action = $('#bulkTeamAction').value;
      const rows = active.filter(
        (w) =>
          `${w.name || ''} ${w.role || ''} ${w.company || ''}`.toLowerCase().includes(q) &&
          (action === 'add' ? !assigned.has(String(w.id)) : assigned.has(String(w.id))),
      );
      $('#bulkTeamList').innerHTML =
        rows
          .map(
            (w) =>
              `<label><input type="checkbox" value="${esc(w.id)}"> <span><b>${esc(w.name)}</b><small>${esc(w.role || '')} · ${assigned.has(String(w.id)) ? 'Já na equipa' : 'Disponível'}</small></span></label>`,
          )
          .join('') || '<div class="empty">Sem pessoas para esta ação.</div>';
    };
    paintOnInput($('#bulkTeamQ'), paint);
    $('#bulkTeamAction').onchange = () => {
      $('#bulkTeamRole').classList.toggle('hidden', $('#bulkTeamAction').value !== 'add');
      paint();
    };
    $('#bulkSelectAll').onclick = () =>
      $$('#bulkTeamList input[type=checkbox]').forEach((x) => (x.checked = true));
    $('#bulkClearAll').onclick = () =>
      $$('#bulkTeamList input[type=checkbox]').forEach((x) => (x.checked = false));
    paint();
    $('#bulkTeamForm').onsubmit = async (e) => {
      e.preventDefault();
      const ids = $$('#bulkTeamList input[type=checkbox]:checked').map((x) => x.value),
        action = $('#bulkTeamAction').value;
      if (!ids.length) return toast('Seleciona pelo menos uma pessoa.');
      if (action === 'add') {
        const role = $('#bulkTeamRole').value.trim();
        for (const wid of ids.filter((x) => !assigned.has(String(x))))
          await api('/records/fair_team', { method: 'POST', json: { fairId: fid, workerId: wid, role } });
      } else {
        for (const row of team.filter((x) => ids.includes(String(x.workerId))))
          await api('/records/fair_team/' + encodeURIComponent(row.id), { method: 'DELETE' });
      }
      closeModal();
      toast(`${__pl(ids.length, 'pessoa processada', 'pessoas processadas')}`);
      openFairDetail(fid);
    };
  }
  async function fairBulkTravel(fid) {
    const [travels, workers] = await Promise.all([
        records('travel', { fairId: fid, archived: 'all' }),
        records('worker', { archived: 'all' }),
      ]),
      wm = new Map(workers.map((x) => [String(x.id), x]));
    if (!travels.length) return toast('Esta Feira não tem viagens.');
    modal(
      `<div class="modal-head"><h3>Estados de viagem em massa</h3><button class="btn" data-close>Fechar</button></div><form id="bulkTravelForm" class="form"><label class="full">Viagem<select id="bulkTravelId">${travels.map((t) => `<option value="${esc(t.id)}">${esc(t.type || 'Viagem')} · ${fmtDate(t.date)} · ${esc(t.company || '')}</option>`).join('')}</select></label><label class="full">Novo estado<select id="bulkTravelStatus">${TRAVEL_STATUSES.map((x) => `<option>${x}</option>`).join('')}</select></label><div class="bulk-toolbar full"><button type="button" class="btn" id="bulkPassengersAll">Todos</button><button type="button" class="btn" id="bulkPassengersPending">Só pendentes</button><button type="button" class="btn" id="bulkPassengersClear">Limpar</button><button type="button" class="btn primary" id="bulkConfirmAll">Confirmar todos</button></div><label class="full">Passageiros<div id="bulkPassengerList" class="bulk-list compact"></div></label><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Aplicar estado</button></div></form>`,
    );
    const paint = () => {
      const t = travels.find((x) => String(x.id) === String($('#bulkTravelId').value)),
        ids = (t?.workerIds || [t?.workerId]).filter(Boolean);
      $('#bulkPassengerList').innerHTML = ids
        .map(
          (id) =>
            `<label><input type="checkbox" value="${esc(id)}" checked> <span><b>${esc(wm.get(String(id))?.name || 'Trabalhador')}</b><small>${esc((t.passengerStatus || {})[String(id)] || 'Por tratar')}</small></span></label>`,
        )
        .join('');
    };
    $('#bulkTravelId').onchange = paint;
    paint();
    $('#bulkPassengersAll').onclick = () => $$('#bulkPassengerList input').forEach((x) => (x.checked = true));
    $('#bulkPassengersClear').onclick = () =>
      $$('#bulkPassengerList input').forEach((x) => (x.checked = false));
    $('#bulkPassengersPending').onclick = () => {
      const t = travels.find((x) => String(x.id) === String($('#bulkTravelId').value));
      $$('#bulkPassengerList input').forEach(
        (x) => (x.checked = !travelStatusDone((t.passengerStatus || {})[String(x.value)] || 'Por tratar')),
      );
    };
    $('#bulkConfirmAll').onclick = async () => {
      const t = travels.find((x) => String(x.id) === String($('#bulkTravelId').value)),
        ids = (t.workerIds || [t.workerId]).filter(Boolean),
        status = { ...(t.passengerStatus || {}) };
      ids.forEach((id) => (status[id] = 'Emitida'));
      await api('/records/travel/' + encodeURIComponent(t.id), {
        method: 'PATCH',
        json: { ...t, passengerStatus: status },
      });
      closeModal();
      toast('Todos os passageiros marcados como Emitida');
      openFairDetail(fid);
    };
    $('#bulkTravelForm').onsubmit = async (e) => {
      e.preventDefault();
      const t = travels.find((x) => String(x.id) === String($('#bulkTravelId').value)),
        ids = $$('#bulkPassengerList input:checked').map((x) => x.value),
        st = $('#bulkTravelStatus').value,
        status = { ...(t.passengerStatus || {}) };
      if (!ids.length) return toast('Seleciona pelo menos um passageiro.');
      ids.forEach((id) => (status[id] = st));
      await api('/records/travel/' + encodeURIComponent(t.id), {
        method: 'PATCH',
        json: { ...t, passengerStatus: status },
      });
      closeModal();
      toast(`${__pl(ids.length, 'passageiro atualizado', 'passageiros atualizados')}`);
      openFairDetail(fid);
    };
  }
  async function fairBulkComplete(fid) {
    const [tasks, reqs] = await Promise.all([
        records('task', { fairId: fid, archived: 'all' }),
        records('requirement', { fairId: fid, archived: 'all' }),
      ]),
      rows = [
        ...tasks.map((x) => ({ ...x, _type: 'task' })),
        ...reqs.map((x) => ({ ...x, _type: 'requirement' })),
      ].filter((x) => x.state !== 'Concluído' && x.state !== 'Não aplicável');
    if (!rows.length) return toast('Não existem pontos abertos.');
    modal(
      `<div class="modal-head"><h3>Concluir em massa</h3><button class="btn" data-close>Fechar</button></div><form id="bulkDoneForm"><div class="bulk-toolbar"><button type="button" class="btn" id="bulkDoneAll">Selecionar todos</button></div><div class="bulk-list">${rows.map((x) => `<label><input type="checkbox" value="${esc(x._type + '|' + x.id)}"> <span><b>${esc(x.title || 'Ponto')}</b><small>${x._type === 'task' ? 'Tarefa' : 'Requisito'} · ${fmtDate(x.due)}</small></span></label>`).join('')}</div><div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Marcar concluídos</button></div></form>`,
    );
    $('#bulkDoneAll').onclick = () =>
      $$('#bulkDoneForm input[type=checkbox]').forEach((x) => (x.checked = true));
    $('#bulkDoneForm').onsubmit = async (e) => {
      e.preventDefault();
      const vals = $$('#bulkDoneForm input:checked').map((x) => x.value);
      for (const v of vals) {
        const [type, id] = v.split('|'),
          src = (type === 'task' ? tasks : reqs).find((x) => String(x.id) === id);
        if (src)
          await api('/records/' + type + '/' + encodeURIComponent(id), {
            method: 'PATCH',
            json: { ...src, state: 'Concluído', completedAt: new Date().toISOString() },
          });
      }
      closeModal();
      toast(`${__pl(vals.length, 'ponto concluído', 'pontos concluídos')}`);
      openFairDetail(fid);
    };
  }
  async function closeFair(fid) {
    if (!confirm('Encerrar esta Feira e criar um snapshot no Arquivo?')) return;
    const d = await fairData(fid),
      r = fairReadiness(d),
      snapshot = {
        fair: d.fair,
        projects: d.project,
        team: d.fair_team,
        travel: d.travel,
        accommodation: d.accommodation,
        trucks: d.truck,
        requirements: d.requirement,
        tasks: d.task,
        budgets: d.budget,
        costs: d.cost,
        contacts: d.contact,
        occurrences: d.occurrence,
        rfqs: d.rfq,
        invoices: d.invoice,
        files: d.files,
        closedAt: new Date().toISOString(),
      },
      finalSummary = {
        projects: d.project.length,
        workers: r.teamIds.length,
        budget: r.budget,
        committed: r.committed,
        spent: d.cost
          .filter((x) => x.costStage !== 'Adjudicado')
          .reduce((n, x) => n + Number(x.amount || 0), 0),
        openPoints: r.openTasks,
        travelPending: r.pendingTravel,
      };
    await api('/records/fair_archive', {
      method: 'POST',
      json: { fairId: fid, closedAt: new Date().toISOString(), snapshot, finalSummary },
    });
    await api('/records/fair/' + encodeURIComponent(fid), {
      method: 'PATCH',
      json: { ...d.fair, state: 'Concluída', isClosed: true, closedAt: new Date().toISOString() },
    });
    toast('Feira encerrada e arquivada');
    go('archive');
  }
  async function reopenFair(fid) {
    const f = (await api('/records/fair/' + encodeURIComponent(fid))).item;
    await api('/records/fair/' + encodeURIComponent(fid), {
      method: 'PATCH',
      json: { ...f, state: 'Em preparação', isClosed: false, reopenedAt: new Date().toISOString() },
    });
    toast('Feira reaberta');
    openFairDetail(fid);
  }

  function xlsCell(v) {
    return esc(String(v ?? ''));
  }
  function downloadXls(name, headers, rows) {
    const html = `<html><head><meta charset="utf-8"></head><body><table border="1"><thead><tr>${headers.map((h) => `<th>${xlsCell(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${xlsCell(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`;
    downloadText(name, html, 'application/vnd.ms-excel;charset=utf-8');
  }
  async function exportOperationalData() {
    modal(
      `<div class="modal-head"><h3>Exportar dados</h3><button class="btn" data-close>Fechar</button></div><form id="exportForm" class="form"><label>Dados<select id="exportType"><option value="fair">Feiras</option><option value="project">Projetos</option><option value="worker">Trabalhadores</option><option value="supplier">Fornecedores</option><option value="travel">Viagens</option><option value="cost">Custos</option><option value="invoice">Faturas</option></select></label><label>Formato<select id="exportFormat"><option value="csv">CSV</option><option value="xls">Excel (.xls)</option></select></label><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Exportar</button></div></form>`,
    );
    $('#exportForm').onsubmit = async (e) => {
      e.preventDefault();
      const type = $('#exportType').value,
        items = await records(type, { archived: 'all' }),
        defs = {
          fair: [
            ['ID', 'Nome', 'Cidade', 'País', 'Recinto', 'Estado', 'Início Feira', 'Fim Feira'],
            (x) => [x.id, x.name, x.city, x.country, x.venue, x.state, x.eventStart, x.eventEnd],
          ],
          project: [
            ['ID', 'Feira ID', 'Projeto', 'Cliente', 'Hall', 'Stand'],
            (x) => [x.id, x.fairId, x.projectName || x.name, x.client, x.hall, x.stand],
          ],
          worker: [
            [
              'ID',
              'Nome',
              'Função',
              'Vínculo',
              'Empresa',
              'Telefone',
              'Email',
              'CC',
              'Validade CC',
              'Passaporte',
              'Validade Passaporte',
            ],
            (x) => [
              x.id,
              x.name,
              x.role,
              x.workerType,
              x.company,
              x.phone,
              x.email,
              x.ccNumber,
              x.ccExpiry,
              x.passportNumber,
              x.passportExpiry,
            ],
          ],
          supplier: [
            ['ID', 'Nome', 'Categorias', 'NIF', 'Contacto', 'Telefone', 'Email'],
            (x) => [x.id, x.name, (x.categories || []).join(', '), x.vat, x.contact, x.phone, x.email],
          ],
          travel: [
            ['ID', 'Feira ID', 'Tipo', 'Data', 'Hora', 'Empresa', 'Passageiros'],
            (x) => [
              x.id,
              x.fairId,
              x.type,
              x.date,
              x.time,
              x.company,
              (x.workerIds || [x.workerId]).filter(Boolean).join(','),
            ],
          ],
          cost: [
            ['ID', 'Feira ID', 'Projeto ID', 'Fase', 'Categoria', 'Descrição', 'Fornecedor', 'Valor'],
            (x) => [x.id, x.fairId, x.projectId, x.costStage, x.category, x.description, x.vendor, x.amount],
          ],
          invoice: [
            ['ID', 'Feira ID', 'Custo ID', 'Número', 'Data', 'Vencimento', 'Estado', 'Valor'],
            (x) => [x.id, x.fairId, x.costId, x.number, x.date, x.dueDate, x.state, x.amount],
          ],
        },
        [headers, rowFn] = defs[type],
        rows = items.map(rowFn),
        base = `stand-logistics-${type}-${new Date().toISOString().slice(0, 10)}`;
      if ($('#exportFormat').value === 'xls') downloadXls(base + '.xls', headers, rows);
      else
        downloadText(
          base + '.csv',
          '\uFEFF' + [headers, ...rows].map((r) => r.map(csvCell).join(';')).join('\n'),
          'text/csv;charset=utf-8',
        );
      closeModal();
      toast(`${__pl(items.length, 'registo exportado', 'registos exportados')}`);
    };
  }
  async function openFairDossier(fid, targetWindow = null) {
    const d = await fairData(fid),
      r = { ...fairReadiness(d), ...dossierStatus(fairStatus(d)) };
    return openFairDossierImpl(d, r, ctx, targetWindow);
  }
  async function openFairMissionSheet(fid, targetWindow = null) {
    const d = await fairData(fid),
      f = d.fair,
      wm = new Map(d.workers.map((x) => [String(x.id), x])),
      team = d.fair_team.map((x) => ({ ...x, worker: wm.get(String(x.workerId)) })).filter((x) => x.worker),
      b = fairBounds(f);
    const fmtPhase = (value) => {
        if (!value) return '—';
        const text = fmtDate(value),
          m = String(value).match(/[T ](\d{2}:\d{2})/);
        return m ? `${text} · ${m[1]}` : text;
      },
      timeline = [
        ['Antecipação', f.anticipationStart, f.anticipationEnd],
        ['Montagem', f.buildStart, f.buildEnd],
        ['Feira / Evento', f.eventStart, f.eventEnd],
        ['Desmontagem', f.dismantleStart, f.dismantleEnd],
      ].filter(([, a, z]) => a || z);
    const isLeader = (x) => {
      const r = String(x.role || x.worker?.role || '').toLowerCase();
      return (
        r.includes('chefe') ||
        r.includes('responsável') ||
        r.includes('responsavel') ||
        r.includes('líder') ||
        r.includes('lider') ||
        r.includes('gestor') ||
        r.includes('coordenador')
      );
    };
    const leaders = team.filter(isLeader),
      others = team.filter((x) => !isLeader(x)),
      orderedTeam = [...leaders, ...others];
    const section = (title, body, badge = '') =>
      `<section class="sheet-sec"><h2>${title}${badge ? ` <span class="sec-badge">${badge}</span>` : ''}</h2>${body}</section>`;
    const table = (headers, rows) =>
      `<table class="sheet-table"><thead><tr>${headers.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map((r) => `<tr>${r.map((v) => `<td>${v ?? '—'}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${headers.length}" class="muted-cell">Sem registos definidos.</td></tr>`}</tbody></table>`;

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Ficha de Missão - ${esc(f.name || 'Feira')}</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:13px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:#0f172a;background:#f8fafc;margin:0;padding:0;line-height:1.45}.sheet-container{max-width:980px;margin:20px auto;background:#fff;padding:32px 36px;box-shadow:0 4px 20px rgba(0,0,0,.06);border-radius:8px}.sheet-header{border-bottom:2px solid #0f172a;padding-bottom:16px;margin-bottom:20px}.sheet-brand{font-size:11px;font-weight:800;letter-spacing:.14em;color:#475569;text-transform:uppercase}.sheet-title{font-size:30px;font-weight:800;color:#0f172a;margin:6px 0 4px}.sheet-subtitle{font-size:14px;color:#475569;margin:0 0 10px}.sheet-address{font-size:12px;color:#334155;margin:4px 0 0}.meta-strip{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px;background:#f1f5f9;padding:10px 14px;border-radius:6px}.meta-strip div{flex:1 1 180px}.meta-strip small{display:block;font-size:10px;font-weight:700;text-transform:uppercase;color:#64748b}.meta-strip b{font-size:13px;color:#0f172a}.timeline-strip{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}.phase-card{flex:1 1 180px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:8px 12px}.phase-card b{display:block;font-size:11px;color:#334155;text-transform:uppercase}.phase-card span{font-size:12px;font-weight:600;color:#0f172a}.sheet-sec{margin:24px 0;break-inside:avoid}.sheet-sec h2{font-size:14px;font-weight:700;color:#0f172a;border-bottom:1px solid #cbd5e1;padding-bottom:5px;margin:0 0 8px;text-transform:uppercase;letter-spacing:.03em}.sec-badge{font-size:11px;color:#64748b;font-weight:400;text-transform:none}.sheet-table{width:100%;border-collapse:collapse;font-size:12px}.sheet-table th,.sheet-table td{padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top}.sheet-table th{background:#f8fafc;font-weight:700;color:#475569;font-size:11px;text-transform:uppercase}.leader-banner{background:#eff6ff;border:1px solid #bfdbfe;border-left:4px solid #2563eb;padding:10px 14px;border-radius:6px;margin-bottom:12px;font-size:13px;color:#1e3a8a}.tag-lead{background:#dbeafe;color:#1d4ed8;font-size:10px;font-weight:700;padding:2px 6px;border-radius:4px;margin-left:6px;text-transform:uppercase}.tel-link{color:#0284c7;text-decoration:none;font-weight:600;white-space:nowrap}.tel-link:hover{text-decoration:underline}.mail-link{color:#475569;text-decoration:none}.mono{font-family:monospace;font-size:11px;color:#475569}.mono-badge{font-family:monospace;font-weight:700;background:#e2e8f0;padding:2px 6px;border-radius:4px}.muted{color:#64748b;font-size:11px}.muted-cell{color:#94a3b8;font-style:italic}.safety-box{background:#fffbeb;border:1px solid #fde68a;border-radius:6px;padding:12px 16px;margin-top:14px;display:grid;gap:8px}.safety-item{font-size:12px;color:#92400e}.safety-item b{display:block;margin-bottom:2px}.no-print-bar{display:flex;justify-content:space-between;align-items:center;background:#1e293b;color:#fff;padding:10px 20px;border-radius:8px;margin-bottom:16px}.btn-print{background:#2563eb;color:#fff;border:none;padding:8px 16px;border-radius:6px;font-weight:600;font-size:13px;cursor:pointer}.btn-print:hover{background:#1d4ed8}@media print{body{background:#fff}.no-print{display:none!important}.sheet-container{box-shadow:none;border-radius:0;padding:0;margin:0;max-width:100%}.sheet-sec{break-inside:avoid;page-break-inside:avoid}@page{size:A4;margin:10mm 12mm}}</style></head><body><div class="sheet-container"><div class="no-print no-print-bar"><div><b>Ficha de Missão & Deslocação</b> · Formato de impressão e telemóvel</div><div><button class="btn-print" id="missionWhatsApp" style="background:#16a34a;margin-right:8px">📲 WhatsApp</button><button class="btn-print" id="missionPrint">Imprimir / Guardar PDF</button></div></div>
<div class="sheet-header"><div class="sheet-brand">FICHA DE MISSÃO NO TERRENO</div><h1 class="sheet-title">${esc(f.name || 'Feira')}</h1><p class="sheet-subtitle">${esc([f.venue, f.city, f.country].filter(Boolean).join(' · '))}</p>${f.address ? `<div class="sheet-address">📍 <b>Morada:</b> ${esc(f.address)}</div>` : ''}<div class="meta-strip"><div><small>Período de Missão</small><b>${fmtDate(b.start)} → ${fmtDate(b.end)}</b></div><div><small>Stands a Montar</small><b>${__pl(d.project.length, 'projeto', 'projetos')}</b></div><div><small>Equipa no Terreno</small><b>${__pl(team.length, 'pessoa', 'pessoas')}</b></div><div><small>Viagens / Alojamento</small><b>${__pl(d.travel.length, 'viagem', 'viagens')} · ${__pl(d.accommodation.length, 'estadia', 'estadias')}</b></div></div>${timeline.length ? `<div class="timeline-strip">${timeline.map(([name, start, end]) => `<div class="phase-card"><b>${esc(name)}</b><span>${fmtPhase(start)}${end && end !== start ? ` → ${fmtPhase(end)}` : ''}</span></div>`).join('')}</div>` : ''}</div>
${section(
  '1. Stands & Projetos a Montar',
  table(
    ['Projeto', 'Cliente', 'Pavilhão (Hall)', 'N.º Stand', 'Notas'],
    d.project.map((p) => [
      esc(p.projectName || p.name || 'Projeto'),
      esc(p.client || '—'),
      esc(p.hall || '—'),
      esc(p.stand || '—'),
      esc(p.notes || '—'),
    ]),
  ),
  `${__pl(d.project.length, 'stand', 'stands')}`,
)}
${section(
  '2. Equipa no Terreno & Contactos Rápidos',
  `${leaders.length ? `<div class="leader-banner">⭐ <b>Responsável no Terreno:</b> ${leaders.map((l) => `${esc(l.worker.name)} (${esc(l.role || l.worker.role || 'Chefe de Equipa')})${l.worker.phone ? ` · 📞 <a href="tel:${esc(l.worker.phone)}" class="tel-link">${esc(l.worker.phone)}</a>` : ''}`).join(' | ')}</div>` : ''}${table(
    ['Nome', 'Função na Feira', 'Empresa', 'Telefone'],
    orderedTeam.map((x) => {
      const w = x.worker;
      return [
        `<b>${esc(w.name)}</b>${isLeader(x) ? ' <span class="tag-lead">Responsável</span>' : ''}`,
        esc(x.role || w.role || 'Montador'),
        esc(w.company || '—'),
        w.phone
          ? `<a href="tel:${esc(w.phone)}" class="tel-link">📞 ${esc(w.phone)}</a>`
          : '<span class="muted">Sem telefone</span>',
      ];
    }),
  )}`,
  `${__pl(team.length, 'elemento', 'elementos')}`,
)}
${section(
  '3. Logística de Viagem & Deslocação',
  `${table(
    ['Tipo', 'Data / Hora', 'Companhia / Voo', 'Origem → Destino', 'Passageiros'],
    d.travel.map((t) => [
      esc(t.type || 'Viagem'),
      `${fmtDate(t.date)}${t.time ? ` · ${esc(t.time)}` : ''}`,
      esc(t.company || '—') +
        (t.ticket || t.locator || t.flightNumber
          ? `<br><small class="mono">${esc([t.flightNumber, t.ticket, t.locator].filter(Boolean).join(' · '))}</small>`
          : ''),
      esc([t.origin, t.destination].filter(Boolean).join(' → ') || '—'),
      (t.workerIds || [t.workerId])
        .filter(Boolean)
        .map((id) => wm.get(String(id))?.name || id)
        .map(esc)
        .join(', '),
    ]),
  )}${
    d.truck.length
      ? `<div style="margin-top:14px"><b>Viaturas de Transporte / Camiões de Carga:</b>${table(
          ['Viatura / Camião', 'Matrícula', 'Condutor', 'Data / Hora Carga', 'Notas'],
          d.truck.map((tr) => [
            esc(tr.company || tr.type || 'Viatura'),
            `<span class="mono-badge">${esc(tr.plate || '—')}</span>`,
            esc(tr.driver || '—'),
            `${fmtDate(tr.date)}${tr.time ? ` · ${esc(tr.time)}` : ''}`,
            esc(tr.notes || '—'),
          ]),
        )}</div>`
      : ''
  }`,
  `${__pl(d.travel.length, 'registo', 'registos')}`,
)}
${
  (d.fair_transport_doc || []).length
    ? section(
        '3b. Guias de Transporte & Documentação de Acesso',
        table(
          ['Tipo Doc', 'Referência', 'Matrícula / Viatura', 'Condutor / Responsável', 'Validade', 'Notas'],
          d.fair_transport_doc.map((td) => [
            esc(td.docType || 'Documento'),
            `<b>${esc(td.ref || '—')}</b>`,
            esc(td.plate || '—'),
            esc(td.driver || '—'),
            [td.validFrom, td.validUntil].filter(Boolean).map(fmtDate).join(' → ') || '—',
            esc(td.notes || '—'),
          ]),
        ),
        `${__pl(d.fair_transport_doc.length, 'documento', 'documentos')}`,
      )
    : ''
}
${section(
  '4. Alojamento & Estadia',
  d.accommodation.length
    ? d.accommodation
        .map((a) => {
          const rooms = accommodationRooms(a);
          return `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:12px;margin-bottom:10px"><div style="display:flex;justify-content:space-between;flex-wrap:wrap"><div><b style="font-size:14px">${esc(a.hotel || 'Hotel')}</b>${a.address ? `<br><small style="color:#475569">📍 ${esc(a.address)}</small>` : ''}</div><div>${a.phone ? `<a href="tel:${esc(a.phone)}" class="tel-link">📞 ${esc(a.phone)}</a>` : ''}</div></div><div style="margin-top:6px;font-size:12px"><b>Check-in:</b> ${fmtDate(a.checkin)} · <b>Check-out:</b> ${fmtDate(a.checkout)}${a.bookingRef ? ` · <b>Reserva:</b> <span class="mono">${esc(a.bookingRef)}</span>` : ''}</div>${
            rooms.length
              ? `<div style="margin-top:8px;padding-top:8px;border-top:1px dashed #cbd5e1;font-size:11px"><b>Distribuição de Quartos:</b><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:6px;margin-top:4px">${rooms
                  .map(
                    (r) =>
                      `<div style="background:#fff;border:1px solid #e2e8f0;padding:6px;border-radius:4px"><b>${esc(r.label)} (${esc(r.type)}):</b><br>${
                        r.workerIds
                          .map((id) => wm.get(String(id))?.name || id)
                          .map(esc)
                          .join(', ') || '<span class="muted">Livre</span>'
                      }</div>`,
                  )
                  .join('')}</div></div>`
              : `<div style="margin-top:6px;font-size:11px;color:#475569"><b>Hóspedes:</b> ${(
                  a.workerIds || []
                )
                  .map((id) => wm.get(String(id))?.name || id)
                  .map(esc)
                  .join(', ')}</div>`
          }</div>`;
        })
        .join('')
    : '<p class="muted">Sem alojamento configurado para esta Feira.</p>',
  `${__pl(d.accommodation.length, 'estadia', 'estadias')}`,
)}
${
  d.contact.length
    ? section(
        '5. Contactos Úteis & Apoio no Recinto',
        table(
          ['Nome / Entidade', 'Função / Papel', 'Telefone', 'Email'],
          d.contact.map((c) => [
            esc(c.name || '—') + (c.company ? `<br><small class="muted">${esc(c.company)}</small>` : ''),
            esc(c.role || '—'),
            c.phone ? `<a href="tel:${esc(c.phone)}" class="tel-link">📞 ${esc(c.phone)}</a>` : '—',
            c.email ? `<a href="mailto:${esc(c.email)}" class="mail-link">${esc(c.email)}</a>` : '—',
          ]),
        ),
        `${__pl(d.contact.length, 'contacto', 'contactos')}`,
      )
    : ''
}
${
  (d.fair_checklist || []).length
    ? section(
        '6. Checklist Operacional de Carga & Material',
        table(
          ['Fase', 'Categoria', 'Item / Equipamento', 'Qtd / Volumes', 'Estado'],
          d.fair_checklist.map((c) => [
            esc(c.stage || 'Geral'),
            esc(c.category || '—'),
            `<b>${esc(c.title || '—')}</b>${c.notes ? `<br><small class="muted">${esc(c.notes)}</small>` : ''}`,
            esc(c.quantity || '—'),
            c.checked
              ? '<span style="color:#16a34a;font-weight:700">☑ Conferido</span>'
              : '<span style="color:#64748b">☐ Pendente</span>',
          ]),
        ),
        `${d.fair_checklist.filter((x) => x.checked).length}/${__pl(d.fair_checklist.length, 'conferido', 'conferidos')}`,
      )
    : ''
}
<div class="safety-box"><div class="safety-item"><b>🦺 Equipamento de Proteção Individual (EPIs):</b><span>É obrigatório o uso permanente de calçado de segurança com biqueira de aço e colete de alta visibilidade durante todas as fases de montagem e desmontagem.</span></div><div class="safety-item"><b>🚛 Acessos e Carga / Descarga:</b><span>Respeitar rigorosamente as janelas horárias autorizadas pela feira para entrada e circulação de viaturas no pavilhão. Nunca deixar ferramentas e materiais valiosos sem vigilância.</span></div><div class="safety-item"><b>⚠️ Imprevistos e Emergências:</b><span>Qualquer anomalia estrutural, atraso de material ou incidente com a equipa deve ser imediatamente comunicado ao Chefe de Equipa no terreno.</span></div></div>
<div style="margin-top:20px;text-align:right;font-size:11px;color:#94a3b8">Documento operacional gerado em ${new Date().toLocaleString('pt-PT')} · Stand Logistics Desktop</div>
</div></body></html>`;

    const w = targetWindow || window.open('about:blank', '_blank');
    if (!w) return toast('Não foi possível abrir a ficha de missão.');
    w.document.open();
    w.document.write(html);
    w.document.close();
    const printButton = w.document.getElementById('missionPrint');
    if (printButton) printButton.onclick = () => w.print();
    const waButton = w.document.getElementById('missionWhatsApp');
    if (waButton)
      waButton.onclick = async () => {
        const m = await import('./qr-share.js');
        const text = m.formatMissionWhatsAppText({
          fair: f,
          projects: d.project,
          team: d.fair_team,
          workers: d.workers,
          stays: d.accommodation,
          trucks: d.truck,
          contacts: d.contact,
        });
        w.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(text), '_blank');
      };
    try {
      w.focus();
    } catch {}
  }
  async function duplicateFair(fid) {
    // Clona fair_checklist, api('/records/fair_transport_doc', project, budget, fair_team, truck e accommodation
    const m = await import('./fair-clone.js');
    return m.openFairCloneModal(fid, fairData, { ...ctx, openFairDetail });
  }
  return {
    fairData,
    openFairDetail,
    openFairMissionSheet,
    openFairDossier,
    exportOperationalData,
    reopenFair,
    editFairStaffingNeeds,
    duplicateFair,
    fairAttendanceGrid,
    fairAttendanceWorkerDetail,
    fairQuickTransportDoc,
    fairCloseoutModal,
    dispose() {
      if (detailCleanup) detailCleanup();
      detailCleanup = null;
      activeScope = null;
      renderSerial++;
    },
  };
}
