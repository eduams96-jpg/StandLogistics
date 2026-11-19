// Ficha da Feira: junta os módulos de fair-page/ numa única fábrica. As funções chamam-se entre si
// através de `h` (resolvido no momento da chamada), por isso a ordem de criação não importa.
import { createFairDetail } from './fair-page/detail.js';
import { createEntityForms } from './fair-page/forms/entities.js';
import { createChecklistForms } from './fair-page/forms/checklist.js';
import { createBulkForms } from './fair-page/forms/bulk.js';
import { createAttendanceCloseout } from './fair-page/forms/attendance-closeout.js';
import { createCloseExport } from './fair-page/close-export.js';
import { createDossier } from './fair-page/dossier.js';

export function createFairProjectPage(ctx) {
  const h = {};
  Object.assign(
    h,
    createFairDetail(ctx, h),
    createEntityForms(ctx, h),
    createChecklistForms(ctx, h),
    createBulkForms(ctx, h),
    createAttendanceCloseout(ctx, h),
    createCloseExport(ctx, h),
    createDossier(ctx, h),
  );
  return {
    fairData: h.fairData,
    openFairDetail: h.openFairDetail,
    openFairMissionSheet: h.openFairMissionSheet,
    openFairDossier: h.openFairDossier,
    exportOperationalData: h.exportOperationalData,
    reopenFair: h.reopenFair,
    editFairStaffingNeeds: h.editFairStaffingNeeds,
    duplicateFair: h.duplicateFair,
    fairAttendanceGrid: h.fairAttendanceGrid,
    fairAttendanceWorkerDetail: h.fairAttendanceWorkerDetail,
    fairQuickTransportDoc: h.fairQuickTransportDoc,
    fairCloseoutModal: h.fairCloseoutModal,
    dispose: h.dispose,
  };
}
