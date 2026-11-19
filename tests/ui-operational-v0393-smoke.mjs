import {
  renderTodayNow,
  renderTodayFocusFair,
  todayOperationalHeadline,
} from '../public/modules/operational-ui.js';
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m],
  );
const fmtDate = (s) => s || '—';
const r = {
  configured: true,
  teamIds: [],
  docMissing: [1, 2],
  missingStay: ['w1'],
  roomUnassigned: ['w2'],
  pendingTravel: 3,
  budget: 1000,
  committed: 1200,
  openTasks: 4,
  score: 31,
};
const queue = [
  {
    id: 'a1',
    severity: 'critical',
    title: 'Tratar viagem',
    fairName: 'Lisboa Expo',
    meta: 'Passageiro pendente',
    dueDate: '2026-09-23',
    type: 'task',
    entityId: 't1',
    quickAction: 'complete',
    quickLabel: 'Concluir',
  },
];
const now = renderTodayNow(queue, { esc, fmtDate, viewer: false });
if (!now.includes('Faz agora') || !now.includes('data-now-complete="a1"') || !now.includes('Lisboa Expo'))
  throw new Error('today action queue incomplete');
const viewer = renderTodayNow(queue, { esc, fmtDate, viewer: true });
if (viewer.includes('data-now-complete=')) throw new Error('viewer got write action');
const focus = renderTodayFocusFair(
  {
    fairId: 'f1',
    name: 'Expo',
    readiness: 'attention',
    score: 72,
    critical: 1,
    pendingTravel: 2,
    missingStay: 1,
    missingRoom: 0,
    openPoints: 3,
    start: '2026-09-25',
    end: '2026-09-30',
    days: 3,
  },
  { esc, fmtDate },
);
if (!focus.includes('data-today-focus="f1"') || !focus.includes('72%'))
  throw new Error('today focus fair incomplete');
const headline = todayOperationalHeadline({
  summary: { activeFairs: 3, criticalFairs: 1, attentionFairs: 1, readyFairs: 1 },
});
if (headline.tone !== 'critical') throw new Error('headline priority wrong');
console.log('PASS', JSON.stringify({ viewerReadOnly: true, focus: true, headline: headline.tone }));
