import assert from 'node:assert/strict';
import { buildFairTimelineModel } from '../public/modules/fair-timeline.js';

const empty = buildFairTimelineModel([]);
assert.equal(empty.rows.length, 0);

const m = buildFairTimelineModel(
  [
    { id: 'f1', name: 'Feira A', buildStart: '2026-11-01', eventEnd: '2026-11-05' },
    { id: 'f2', name: 'Feira B', eventStart: '2026-11-04', dismantleEnd: '2026-11-10' },
    { id: 'f3', name: 'Feira C', eventStart: '2026-11-20', eventEnd: '2026-11-22' },
  ],
  { today: '2026-11-03' },
);
assert.equal(m.minDay, '2026-11-01');
assert.equal(m.maxDay, '2026-11-22');
assert.equal(m.rows.length, 3);
assert.equal(m.rows[0].overlap, true);
assert.equal(m.rows[1].overlap, true);
assert.equal(m.rows[2].overlap, false);
assert.ok(m.todayPct > 0 && m.todayPct < 20);
assert.ok(m.rows[0].leftPct === 0 && m.rows[0].widthPct > 0);
console.log('PASS fair-timeline-smoke');
