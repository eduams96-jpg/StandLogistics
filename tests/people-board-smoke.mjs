// Quadro da equipa (fair-page/sections/people-board.js): HTML puro verificado sem DOM.
import assert from 'node:assert/strict';
import { fairPeople } from '../public/modules/people/fair-people.js';
import { peopleBoardHtml } from '../public/modules/fair-page/sections/people-board.js';
import { teamSectionHtml } from '../public/modules/fair-page/sections/team.js';

const today = '2026-03-01';
const fair = { id: 'f1', name: 'Feira', eventStart: '2026-03-12', eventEnd: '2026-03-15' };
const data = {
  fair,
  workers: [
    { id: 'w1', name: 'João', role: 'Montador', ccNumber: '1', ccExpiry: '2026-03-14' },
    { id: 'w2', name: 'Ana', role: 'Chefe', passportNumber: 'P2', passportExpiry: '2027-01-01' },
    { id: 'w3', name: 'Rui', role: 'Montador' },
    { id: 'w4', name: 'Pedro', role: 'Montador' },
  ],
  fair_team: [
    { id: 't1', fairId: 'f1', workerId: 'w1', badgeStatus: 'Emitido / Entregue', badgeRef: 'X1' },
    { id: 't2', fairId: 'f1', workerId: 'w2', badgeStatus: 'Não aplicável', role: 'Chefe de equipa' },
    { id: 't3', fairId: 'f1', workerId: 'w3', badgeStatus: '' },
  ],
  travel: [
    {
      id: 'v1',
      type: 'Voo Ida',
      date: '2026-03-11',
      flightNumber: 'TP432',
      workerIds: ['w1'],
      passengerStatus: { w1: 'Emitida' },
    },
    { id: 'v2', type: '', date: '2026-03-18', workerIds: ['w1'], passengerStatus: { w1: 'Por tratar' } },
    { id: 'v6', type: 'Voo', date: '2026-03-11', workerIds: ['w4'] },
  ],
  accommodation: [
    {
      id: 's1',
      hotel: 'Hotel A',
      workerIds: ['w1', 'w2'],
      rooms: [{ id: 'r1', type: 'SINGLE', workerIds: ['w1'] }],
    },
  ],
  fair_doc_rule: [{ id: 'r1', fairId: 'f1', types: ['CC ou Passaporte', 'A1'] }],
  documents: [],
};
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const fmtDate = (s) => String(s || '').slice(0, 10);
const make = (over = {}, canEdit = true) => ({
  people: fairPeople({ ...data, ...over }, { today }),
  esc,
  fmtDate,
  canEdit,
  r: { teamIds: ['w1', 'w2', 'w3'] },
  staffingCoverageHtml: () => '',
  staffingPlan: {},
});
const row = (html, id) => html.match(new RegExp(`<tr[^>]*data-people-row="${id}".*?</tr>`, 's'))[0];

const html = peopleBoardHtml(make());
assert.deepEqual(
  [...html.matchAll(/<tr[^>]*data-people-row="(\w+)"/g)].map((m) => m[1]),
  ['w2', 'w1', 'w3'],
);
assert.match(html, /data-people-summary[^>]*>[^<]*1 passe por emitir[^<]*2 sem volta[^<]*1 sem alojamento/);

const joao = row(html, 'w1');
assert.match(joao, /<select[^>]*data-people-badge="t1"/);
assert.match(
  joao,
  /<option[^>]*value="Emitido \/ Entregue"[^>]*selected|<option[^>]*selected[^>]*value="Emitido \/ Entregue"/,
);
assert.match(joao, /data-fair-worker="w1"/);
assert.match(joao, /data-fair-role="w1"/);
assert.match(joao, /data-fair-travel="v1"[^>]*>[^<]*11\/03 TP432 ✓/);
assert.match(joao, /data-fair-travel="v2"[^>]*>[^<]*18\/03[^<]*⏳/);
assert.match(joao, /Hotel A · Q/);

const ana = row(html, 'w2');
assert.match(ana, /⚠ 1/);
assert.match(ana, /title="[^"]*A1[^"]*"/);
assert.match(ana, /data-people-leg="volta"/);
assert.match(ana, /sem quarto/);
assert.match(ana, /data-people-room="s1"/);

const rui = row(html, 'w3');
assert.match(
  rui,
  /data-people-leg="ida"[^>]*data-people-worker="w3"|data-people-worker="w3"[^>]*data-people-leg="ida"/,
);
assert.match(rui, /data-people-leg="volta"/);
assert.match(rui, /data-people-stay="w3"/);
assert.ok(!/conflito/.test(rui));

assert.match(html, /Fora da equipa/);
assert.match(html, /Pedro/);
assert.match(html, /data-people-add="w4"/);
assert.match(html, /Pedro<\/b> \(viagem\)/); // sem número de voo: mantém "viagem"
{
  const h = peopleBoardHtml(
    make({
      travel: [
        ...data.travel.slice(0, 2),
        { id: 'v6', type: 'Voo', date: '2026-03-11', flight: 'TP99', workerIds: ['w4'] },
      ],
    }),
  );
  assert.match(h, /Pedro<\/b> \(voo TP99\)/);
}

// Estado de passe em branco
assert.match(rui, /<option value="Por pedir" selected>/);
assert.ok(!/<option value=""/.test(rui));

// Alojamento não aplicável
{
  const h = peopleBoardHtml(
    make({ accommodation: [], fair: { ...fair, preparationApplicability: { accommodation: false } } }),
  );
  assert.ok(!/data-people-stay/.test(h));
  assert.match(row(h, 'w3'), /—/);
}

// Só leitura
{
  const h = peopleBoardHtml(make({}, false));
  assert.ok(!/<select/.test(h));
  assert.ok(!/data-people-(leg|stay|add|room)/.test(h));
  assert.ok(!/>\s*\+ /.test(h));
  assert.match(row(h, 'w1'), /Emitido \/ Entregue/);
}

// Conflito
{
  const m = make();
  m.people.pessoas.find((p) => p.workerId === 'w3').impacto = 'Noutra feira';
  const h = peopleBoardHtml(m);
  assert.match(row(h, 'w3'), /⚠ conflito/);
  assert.match(row(h, 'w3'), /title="Noutra feira"/);
}

// Secção completa
{
  const h = teamSectionHtml(make());
  assert.match(h, /id="fairSecTeam"/);
  assert.match(h, /<h4>Equipa · 3 pessoas<\/h4>/);
  assert.match(h, /data-phases="preparar montar"/);
  assert.match(h, /id="fairTeamBulk"/);
  assert.match(h, /id="fairCredMatrixBtn"/);
  assert.match(h, /id="fairSecStaffing"/);
  const empty = teamSectionHtml(make({ fair_team: [] }));
  assert.match(empty, /Sem equipa atribuída/);
}

// Revisão final: "sem volta" só com idas; "Adicionar à equipa" só com registo de trabalhador
{
  const none = peopleBoardHtml(make({ travel: [] }));
  assert.doesNotMatch(none, /sem volta/);
  const one = peopleBoardHtml(
    make({
      fair_team: [data.fair_team[0]],
      travel: [{ id: 'v1', type: 'Voo Ida', date: '2026-03-11', workerIds: ['w1'] }],
    }),
  );
  assert.match(one, /1 sem volta/);
  const out = peopleBoardHtml(
    make({ travel: [{ id: 'v7', type: 'Voo', date: '2026-03-11', workerIds: ['w4', 'w99'] }] }),
  );
  assert.match(out, /data-people-add="w4"/);
  assert.doesNotMatch(out, /data-people-add="w99"/);
}
console.log('people-board-smoke OK');
