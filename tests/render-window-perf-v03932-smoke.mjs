import assert from 'node:assert/strict';
import { createRenderWindow } from '../public/modules/render-window.js';
import { workerListTable } from '../public/modules/list-tables.js';
const esc = (s) => String(s ?? ''),
  fmtDate = (s) => s || '',
  rows = Array.from({ length: 2000 }, (_, i) => ({
    id: String(i),
    name: `Worker ${i}`,
    role: 'Montador',
    workerType: 'Interno',
    company: 'QI',
    _overall: 'ok',
    _cc: { label: 'Em dia' },
    _pp: { label: 'Em dia' },
    _qual: { state: 'ok', skills: ['A'], certifications: [], expired: 0, soon: 0 },
    _next: null,
  }));
const state = {
    visible: ['worker', 'link', 'identity', 'qualifications', 'nextFair', 'actions'],
    sortKey: 'worker',
    sortDir: 'asc',
  },
  rw = createRenderWindow({ size: 80, step: 80 }),
  shown = rw.slice(rows, 'workers');
const full = workerListTable(rows, { esc, fmtDate, state, canEdit: true, selected: new Set() }),
  partial = workerListTable(shown, { esc, fmtDate, state, canEdit: true, selected: new Set() });
assert.equal(shown.length, 80);
assert.ok(
  partial.length < full.length * 0.08,
  `initial table markup not reduced enough: ${partial.length}/${full.length}`,
);
assert.ok(full.includes('Worker 1999'));
assert.ok(!partial.includes('Worker 1999'));
console.log(
  'PASS',
  JSON.stringify({
    rows: rows.length,
    initial: shown.length,
    fullBytes: full.length,
    initialBytes: partial.length,
    reductionPct: Math.round((1 - partial.length / full.length) * 1000) / 10,
  }),
);
