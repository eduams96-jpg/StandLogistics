// Secções da ficha da Feira, pela ordem da ficha. Cada uma é pura: recebe `v` (montado em openFairDetail)
// e devolve HTML com o seu id e data-phases (ver ../phases.js).
import { contextSectionHtml } from './context.js';
import { projectsSectionHtml } from './projects.js';
import { teamSectionHtml } from './team.js';
import { tasksSectionHtml } from './tasks.js';
import { contactsSectionHtml } from './contacts.js';
import { documentsSectionHtml } from './documents.js';
import { occurrencesSectionHtml } from './occurrences.js';
import { transportSectionHtml } from './transport.js';
import { attendanceSectionHtml } from './attendance.js';
import { staySectionHtml } from './stay-travel.js';
import { financeSectionHtml } from './finance.js';
import { closeoutSectionHtml } from './closeout.js';

const SECTIONS = [
  contextSectionHtml,
  projectsSectionHtml,
  teamSectionHtml,
  tasksSectionHtml,
  contactsSectionHtml,
  documentsSectionHtml,
  occurrencesSectionHtml,
  transportSectionHtml,
  attendanceSectionHtml,
  staySectionHtml,
  financeSectionHtml,
  closeoutSectionHtml,
];

export function sectionsHtml(v) {
  return SECTIONS.map((section) => section(v)).join('');
}
