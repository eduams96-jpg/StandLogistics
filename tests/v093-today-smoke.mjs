import assert from 'node:assert/strict';
import { importanceOf, clampDays } from '../public/modules/today-importance.js';
assert.equal(importanceOf({ date: '2026-11-25' }, '2026-11-26'), 'late');
assert.equal(importanceOf({ date: '2026-11-29' }, '2026-11-26'), 'soon'); // ≤ 3 dias
assert.equal(importanceOf({ date: '2026-12-07' }, '2026-11-26'), 'normal');
assert.equal(importanceOf({ date: '2026-12-07', overBudget: true }, '2026-11-26'), 'over');
assert.equal(importanceOf({ date: '2026-12-07', state: 'overdue' }, '2026-11-26'), 'late');
assert.equal(importanceOf({}, '2026-11-26'), 'normal');
assert.equal(clampDays(30), 30);
assert.equal(clampDays(500), 90);
assert.equal(clampDays(0), 7);
assert.equal(clampDays('x'), 7);
console.log('v093-today-smoke OK');
