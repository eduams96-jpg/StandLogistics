import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sources = [
  'public/styles.css',
  'public/styles/data-area.css',
  'public/styles/operational-ui.css',
  'public/styles/bulk-table.css',
  'public/styles/table-tools.css',
  'public/styles/planning-team.css',
  'public/styles/capacity-planning.css',
  'public/styles/staffing-planning.css',
  'public/styles/workforce-qualifications.css',
  'public/styles/qualification-forecast.css',
  'public/styles/daily-ux.css',
  'public/styles/runtime-polish.css',
  'public/styles/workflow-polish.css',
  'public/styles/execution-polish.css',
  'public/styles/flow-polish.css',
  'public/styles/review-polish.css',
  'public/styles/search-ui.css',
  'public/styles/fair-status-panel.css',
  'public/styles/side-panel.css',
  'public/styles/fair-page.css',
  'public/styles/travel-board.css',
  'public/styles/money.css',
  'public/styles/money-page.css',
  'public/styles/people.css',
  'public/styles/transport.css',
  'public/styles/area-overview.css',
  'public/styles/field-lead.css',
  'public/styles/support-vans.css',
  'public/styles/cargo-claims.css',
  'public/styles/subcontractor-timesheet.css',
  'public/styles/cargo-planner.css',
  'public/styles/venue-handling.css',
  'public/styles/capa-modal.css',
  'public/styles/fleet-timeline.css',
  'public/styles/budget-form.css',
  'public/styles/conflict-radar.css',
  'public/styles/notes-pad.css',
  'public/styles/invoice-radar.css',
  'public/styles/fair-kanban.css',
  'public/styles/shared-utilities.css',
  'public/styles/screens-money.css',
  'public/styles/screens-people.css',
  'public/styles/screens-transport.css',
  'public/styles/screens-today.css',
  'public/styles/screens-settings.css',
  'public/styles/screens-fair.css',
  'public/styles/comm-packs.css',
  'public/styles/theme-twenty.css',
  'public/styles/editions-control.css',
  'public/styles/theme-dark.css',
];
const chunks = ['/* Stand Logistics runtime CSS bundle. Generated; edit source files, not this file. */'];
for (const rel of sources) {
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) throw new Error(`missing_css_source:${rel}`);
  chunks.push(`\n/* source: /${rel.replace(/^public\//, '')} */\n${fs.readFileSync(abs, 'utf8').trimEnd()}`);
}
const out = path.join(root, 'public/styles.bundle.css');
fs.writeFileSync(out, chunks.join('\n') + '\n');
console.log(
  JSON.stringify({ output: path.relative(root, out), sources: sources.length, bytes: fs.statSync(out).size }),
);
