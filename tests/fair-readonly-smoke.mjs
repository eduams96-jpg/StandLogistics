// Ficha da Feira: os botões "+ ..." (#fairAdd*) só existem para quem pode editar (mesma regra `canEdit` do resto).
import assert from 'node:assert/strict';
import { projectsSectionHtml } from '../public/modules/fair-page/sections/projects.js';
import { tasksSectionHtml } from '../public/modules/fair-page/sections/tasks.js';
import { contactsSectionHtml } from '../public/modules/fair-page/sections/contacts.js';
import { documentsSectionHtml } from '../public/modules/fair-page/sections/documents.js';
import { occurrencesSectionHtml } from '../public/modules/fair-page/sections/occurrences.js';
import { staySectionHtml } from '../public/modules/fair-page/sections/stay-travel.js';

const base = {
  d: {
    project: [],
    files: [],
    contact: [],
    occurrence: [],
    accommodation: [],
    travel: [],
    requirement: [],
    task: [],
  },
  capaRows: [],
  esc: (x) => String(x ?? ''),
  fmtDate: (x) => String(x ?? ''),
  euro: (x) => String(x ?? ''),
  stayPeople: [],
  roomingGridHtml: () => '',
  accommodationRooms: () => [],
  workers: [],
};
const SECTIONS = [
  ['fairAddProject', projectsSectionHtml],
  ['fairAddPoint', tasksSectionHtml],
  ['fairAddContact', contactsSectionHtml],
  ['fairAddFile', documentsSectionHtml],
  ['fairAddOccurrence', occurrencesSectionHtml],
  ['fairAddStay', staySectionHtml],
  ['fairAddTravel', staySectionHtml],
];
for (const [id, render] of SECTIONS) {
  const has = (v) => render({ ...base, ...v }).includes(`id="${id}"`);
  assert.equal(has({ canEdit: true }), true, `${id} com canEdit`);
  assert.equal(has({}), true, `${id} sem canEdit definido (como antes)`);
  assert.equal(has({ canEdit: false }), false, `${id} só de leitura`);
}
console.log('fair-readonly-smoke OK');
