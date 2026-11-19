import {
  revealFairElement,
  fairTabsHtml,
  bindFairTabs,
  savedTab,
  phaseTagHtml,
  phaseBarsHtml,
  bindPhaseBars,
} from './shell.js';
import { initialTab } from './phases.js';
import { roomingGridHtml, bindRoomingGrid } from '../rooming-grid.js';
import { fairStatus } from '../fair-status/index.js';
import { statusPanelHtml, bindStatusPanel } from '../fair-status-panel.js';
import { sectionsHtml } from './sections/index.js';
import { fairMoney } from '../money/fair-money.js';
import { fairPeople } from '../people/fair-people.js';
import { fairTransport } from '../transport/fair-transport.js';
import { localDay } from '../fair-status/text.js';
import {
  buildUnifiedCapaModel,
  exportFairCapaAndCostsCsv,
  openFairCapaAndCostsPrint,
} from '../fair-quality-impact.js';
import { saveDirectRubricAmount } from '../money/direct-amount.js';
import { syncEntityAdjudicationCost } from '../money/adjudication.js';
import { bindMoneySection } from './sections/finance-bind.js';
import { bindPeopleBoard } from './sections/team-bind.js';
import { bindTransportSection } from './sections/transport-bind.js';
import { openAttachment } from '../form-ux.js';
import { __pl } from './pl.js';
export function createFairDetail(ctx, h) {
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
    fairBounds,
    fmtDate,
    modal,
    closeModal,
    accommodationIds,
    euro,
    rememberEntity,
    statusExpiry,
    goScoped,
    bindFairDropzone,
    workerProfile,
    editTravel,
    quickCostGlobal,
    uploadEntityFile,
    saveFairAsTemplate,
    accommodationRooms,
    peekOpsData,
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
  const editFairStaffingNeeds = (...args) => h.editFairStaffingNeeds(...args);
  const editPreparationCriteria = (...args) => h.editPreparationCriteria(...args);
  const fairAttendanceGrid = (...args) => h.fairAttendanceGrid(...args);
  const fairAttendanceWorkerDetail = (...args) => h.fairAttendanceWorkerDetail(...args);
  const tfCtx = (...args) => h.tfCtx(...args);
  const fairQuickTransportDoc = (...args) => h.fairQuickTransportDoc(...args);
  const fairCloseoutModal = (...args) => h.fairCloseoutModal(...args);
  const deleteFairEntity = (...args) => h.deleteFairEntity(...args);
  const editFairPoint = (...args) => h.editFairPoint(...args);
  const editFairContact = (...args) => h.editFairContact(...args);
  const editFairOccurrence = (...args) => h.editFairOccurrence(...args);
  const editFairTruck = (...args) => h.editFairTruck(...args);
  const editFairStay = (...args) => h.editFairStay(...args);
  const openRoomPlanner = (...args) => h.openRoomPlanner(...args);
  const fairQuickPoint = (...args) => h.fairQuickPoint(...args);
  const fairQuickContact = (...args) => h.fairQuickContact(...args);
  const fairQuickOccurrence = (...args) => h.fairQuickOccurrence(...args);
  const fairQuickStay = (...args) => h.fairQuickStay(...args);
  const fairQuickTravel = (...args) => h.fairQuickTravel(...args);
  const fairQuickChecklist = (...args) => h.fairQuickChecklist(...args);
  const fairLoadChecklistTemplate = (...args) => h.fairLoadChecklistTemplate(...args);
  const fairBulkModal = (...args) => h.fairBulkModal(...args);
  const editFairTeamRole = (...args) => h.editFairTeamRole(...args);
  const fairBulkTeam = (...args) => h.fairBulkTeam(...args);
  const fairBulkTravel = (...args) => h.fairBulkTravel(...args);
  const fairBulkComplete = (...args) => h.fairBulkComplete(...args);
  const closeFair = (...args) => h.closeFair(...args);
  const reopenFair = (...args) => h.reopenFair(...args);
  const openFairDossier = (...args) => h.openFairDossier(...args);
  const openFairMissionSheet = (...args) => h.openFairMissionSheet(...args);
  const duplicateFair = (...args) => h.duplicateFair(...args);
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
      `<div class="fair-page" data-tab="${tab}"><div class="fair-detail-head"><div><button class="btn"
        id="fairBack">← Feiras</button><span class="tag">${esc(f.state || '—')}</span>${phaseTagHtml(fst.fase)}<h3>${esc(f.name || 'Feira')}</h3>
        <p>${esc([f.city, f.country, f.venue].filter(Boolean).join(' · '))} · ${fmtDate(b.start)} → ${fmtDate(b.end)}</p></div><div class="actions fair-head-actions"><button class="btn"
        id="fairNotesBtn" title="Bloco de Notas desta Feira">📝 Notas</button><button class="btn primary" id="fairEdit">Editar</button><details class="fair-more"><summary class="btn"
        title="Mais ações da Feira">Mais ▾</summary><div class="fair-more-menu"><button class="btn" id="fairCloneQuick"
        title="Duplicar Feira para Nova Edição em segundos">🔄 Duplicar Edição</button><button class="btn" id="fairSaveTemplate">Guardar modelo</button><button class="btn"
        id="fairBulk">Operações em massa</button><button class="btn" id="fairDossier">Dossier / PDF</button>
        <hr>${fairActive(f) ? '<button class="btn danger" id="fairClose">Encerrar Feira</button>' : '<button class="btn primary" id="fairReopen">Reabrir Feira</button>'}</div></details></div></div>
    ${statusPanelHtml(fst, { esc, fmtDate })}${fairTabsHtml(fst, tab)}${phaseBarsHtml(fairActive(f))}
    <div class="fair-detail-tools">${fairReviewNavHtml(fairReview, { esc })}<div class="fair-linked-actions"><button class="btn" id="fairOpenPlanning">Planeamento</button><button class="btn"
      id="fairOpenProcurement">Compras</button><button class="btn" id="fairOpenFinanceTop">Dinheiro</button>
      </div>${canEdit ? '<button class="btn" id="fairPreparationEdit">Critérios de preparação</button>' : ''}</div>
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
        const m = await import('../trip-adjudication-map.js');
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
      const m = await import('../fair-quality-impact.js');
      m.openFairCapaModal(fid, fairData, ctx);
    };
    if ($('#fairCapaBtn')) $('#fairCapaBtn').onclick = openCapa;
    if ($('#fairOpenCapaSection')) $('#fairOpenCapaSection').onclick = openCapa;
    $('.fair-more-menu')?.addEventListener('click', (e) => {
      if (e.target.closest('button')) e.currentTarget.closest('details').open = false;
    });
    if ($('#fairNotesBtn'))
      $('#fairNotesBtn').onclick = async () => {
        const m = await import('../notes-pad.js');
        m.openNotesPadModal(ctx, fid);
      };
    if ($('#fairExportCostsBtn'))
      $('#fairExportCostsBtn').onclick = () => exportFairCapaAndCostsCsv(f, capaRows, d, toast);
    $$('[data-rubric-stands]').forEach(
      (x) =>
        (x.onclick = async () => {
          const m = await import('../fair-quality-impact.js');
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
        const m = await import('../fair-quality-impact.js');
        m.openProcessDeliverySheet({ fair: f, team: d.fair_team || [], workers: d.workers || [] }, ctx);
      };
    if ($('#fairStandProposalBtn'))
      $('#fairStandProposalBtn').onclick = async () => {
        const m = await import('../fair-quality-impact.js');
        m.openStandProposalFlow({ fair: f, projects: d.project || [] }, ctx);
      };
    if ($('#fairFieldDashboardBtn'))
      $('#fairFieldDashboardBtn').onclick = async () => {
        /* fairConnectMobile */ const m = await import('../field-lead-dashboard.js');
        m.openFieldLeadDashboardModal(fid, fairData, ctx);
      };
    if ($('#fairConflictsBtn'))
      $('#fairConflictsBtn').onclick = async () => {
        const m = await import('../conflict-radar.js');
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
        import('../transport/truck-form.js').then((m) => m.openTruckForm(fid, tfCtx()));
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
        const m = await import('../fair-offline-briefcase.js');
        m.openOfflineBriefcaseModal(fid, fairData, ctx);
      };
    if ($('#fairCredMatrixBtn'))
      $('#fairCredMatrixBtn').onclick = async () => {
        const m = await import('../fair-credentials-travel.js');
        m.openCredentialsMatrixModal(fid, fairData, { ...ctx, openFairDetail });
      };
    if ($('#fairTravelAgencyBtn'))
      $('#fairTravelAgencyBtn').onclick = async () => {
        const m = await import('../fair-credentials-travel.js');
        m.openTravelAgencyAndItinerariesModal(fid, fairData, ctx);
      };
    if ($('#fairSubTimesheetBtn'))
      $('#fairSubTimesheetBtn').onclick = async () => {
        const m = await import('../subcontractor-timesheet.js');
        m.openSubcontractorTimesheetModal(fid, fairData, ctx);
      };
    if ($('#fairRoomingList'))
      $('#fairRoomingList').onclick = async () => {
        const m = await import('../fair-printables.js');
        m.openRoomingListModal(fid, '', fairData, ctx);
      };
    if ($('#fairCloseoutEdit'))
      $('#fairCloseoutEdit').onclick = () => fairCloseoutModal(fid, closeout, d.suppliers, d.truck);
    const root = $('#view'),
      click = async (e) => {
        const b = e.target.closest(
          '[data-fair-setup-action],[data-fair-room],[data-stay-rooming],[data-truck-adjudicate],[data-stay-adjudicate],[data-travel-adjudicate]' +
            ',[data-truck-cargo],[data-truck-claim],[data-fair-project-clone],[data-fair-review],[data-fair-file],[data-fair-plan],[data-fair-file-del]' +
            ',[data-fair-worker],[data-fair-role],[data-fair-project-open],[data-fair-project-edit],[data-fair-point],[data-checklist-edit],[data-fair-contact]' +
            ',[data-fair-occurrence],[data-fair-truck],[data-truck-add-doc],[data-transport-doc-edit],[data-att-worker],[data-fair-stay],[data-fair-travel]' +
            ',[data-fair-delete]',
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
          const m = await import('../fair-offline-briefcase.js');
          return m.openCloneStandModal(b.dataset.fairProjectClone, fid, fairData, { ...ctx, openFairDetail });
        }
        if (b.dataset.truckCargo) {
          const m = await import('../fair-cargo-planner.js');
          return m.openCargoPlannerModal(fid, b.dataset.truckCargo, fairData, ctx);
        }
        if (b.dataset.truckClaim) {
          const m = await import('../cargo-damage-claims.js');
          return m.openCargoDamageClaimsModal(fid, b.dataset.truckClaim, fairData, ctx);
        }
        if (b.dataset.stayRooming) {
          const m = await import('../fair-printables.js');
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
  function dispose() {
    if (detailCleanup) detailCleanup();
    detailCleanup = null;
    activeScope = null;
    renderSerial++;
  }
  return { fairData, fairReadiness, openFairDetail, activeScope: () => activeScope, dispose };
}
