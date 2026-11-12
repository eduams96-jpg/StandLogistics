import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildCapacityModel } from '../public/modules/capacity-planning.js';
import { isSubcontractorWorker } from '../public/modules/subcontractor-timesheet.js';
import { saveDirectRubricAmount, buildCostRubricsTable, rubricStandLines, defaultAdjudicationRows, adjudicationTotal, adjudicationTableHtml, adjudicationTableText } from '../public/modules/fair-quality-impact.js';
import { groupTravelLegs } from '../public/modules/travel-roundtrip.js';
import { buildRoomingListModel, roomingExcelTableHtml } from '../public/modules/fair-printables.js';
import { buildOfflineBriefcaseHtml, briefcaseSectionsHtml, formatBriefcaseWhatsAppText } from '../public/modules/fair-offline-briefcase.js';
import { buildFreightQuotesModel } from '../public/modules/freight-quotes-ui.js';

const root = path.resolve(import.meta.dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

// prompt() does not work in the desktop app: no module may use it
for (const f of fs.readdirSync(path.join(root, 'public/modules')).filter(f => f.endsWith('.js'))) {
  assert.ok(!/(?<![.\w])prompt\(/.test(read('public/modules/' + f)), 'window.prompt used in ' + f);
}
assert.ok(read('public/modules/templates-ui.js').includes("await askText('Nome do modelo:'"));

// Capacidade: all days of the month count (31 days in October)
{
  const m = buildCapacityModel({ fairs: [{ id: 'f', buildStart: '2026-10-01', dismantleEnd: '2026-10-24' }], workers: [{ id: 'w', name: 'A' }], team: [{ workerId: 'w', fairId: 'f' }], availability: [], year: 2026, today: '2026-01-01' });
  const oct = m.rows[0].monthLoad[9];
  assert.equal(oct.capacity, 31);
  assert.equal(oct.state, 'attention', '24 of 31 days is attention, not overload');
}

// Subcontractor list: the worker bond wins over the company name
assert.equal(isSubcontractorWorker({ workerType: 'Externo', company: 'Quality Impact' }, 'Quality Impact'), true);
assert.equal(isSubcontractorWorker({ workerType: 'Interno', company: 'Outra' }, 'Quality Impact'), false);

// Apuramento: direct edits save with the fair page's argument names and never overwrite linked costs
{
  const calls = [];
  const api = async (url, opts = {}) => { calls.push({ url, method: opts.method, json: opts.json }); return { item: { id: 'x' } }; };
  await saveDirectRubricAmount({ fairId: 'f1', rubricLabel: 'Hotel', kind: 'budget', amount: 1200, budgets: [], costs: [], api });
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].json.category, 'Hotel');
  assert.equal(calls[0].json.amount, 1200);
  calls.length = 0;
  const linked = { id: 'c_truck', fairId: 'f1', category: 'Camiões', amount: 2650, costStage: 'Adjudicado', linkedEntityType: 'truck' };
  await saveDirectRubricAmount({ fairId: 'f1', rubricLabel: 'Camiões', kind: 'cost', amount: 3000, budgets: [], costs: [linked], api });
  assert.ok(!calls.some(c => c.url.includes('c_truck')), 'linked truck cost must not be rewritten');
  assert.equal(calls[0].json.amount, 350, 'only the difference goes into the direct entry');
}
// ...and per-stand budget lines sum into the rubric and print as sub-lines
{
  const budgets = [{ fairId: 'f1', category: 'Camiões', amount: 1500, projectId: 'p1', isStandBudget: true, description: 'Camiões · Stand A' }, { fairId: 'f1', category: 'Camiões', amount: 1100, projectId: 'p2', isStandBudget: true, description: 'Camiões · Stand B' }];
  assert.equal(rubricStandLines(budgets, 'f1', 'Camiões').length, 2);
  const row = buildCostRubricsTable({ budgets, costs: [] }).find(r => r.label === 'Camiões');
  assert.equal(row.budgeted, 2600);
  assert.deepEqual(row.stands.map(x => x.label), ['Stand A', 'Stand B']);
}

// Quadro de adjudicação (Excel layout)
{
  const rows = defaultAdjudicationRows({ fair: { buildStart: '2027-10-02T08:00', dismantleEnd: '2027-10-09T22:00' }, quotes: [{ docType: 'freight_quote', status: 'Adjudicada', exportPrice: 2050, importPrice: 2150 }] });
  assert.deepEqual(rows.map(r => r.service), ['Exportação', 'Importação']);
  assert.equal(adjudicationTotal(rows), 4200);
  const html = adjudicationTableHtml({ rows, fair: { venue: 'Paris Nord Villepinte' } });
  assert.ok(html.includes('A definir pelo transportador') && html.includes('#dcfce7') && html.includes('#fecaca') && html.includes('VALOR TOTAL') && html.includes('Morada das Nossas Instalações'));
  assert.ok(adjudicationTableText(rows).includes('Descarga: 02/10/2027 08:00'));
}

// Nova Viagem em quadro: people on the same flight share one travel record
{
  const rows = [
    { workerId: 'a', out: { flight: 'TP432', date: '2027-10-01', from: 'OPO', to: 'ORY', time: '06:40', bag: '23 kg' }, ret: { flight: 'TP439', date: '2027-10-10' } },
    { workerId: 'b', out: { flight: 'TP432', date: '2027-10-01', from: 'OPO', to: 'ORY', time: '06:40' }, ret: { flight: 'AF1', date: '2027-10-09' } }
  ];
  const out = groupTravelLegs(rows, 'out'), ret = groupTravelLegs(rows, 'ret');
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].workerIds, ['a', 'b']);
  assert.deepEqual(out[0].baggage, { a: '23 kg' });
  assert.equal(ret.length, 2);
}

// Rooming list in the Excel layout (hotel and room cells merged)
{
  const model = buildRoomingListModel({ stays: [{ id: 's', hotel: 'Mercure', checkin: '2027-10-01', checkout: '2027-10-10', rooms: [{ label: 'Q1', type: 'TWIN', workerIds: ['a', 'b'] }, { label: 'Q2', type: 'SINGLE', workerIds: ['c'] }] }], workers: [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Bruno' }, { id: 'c', name: 'Carla' }] });
  const html = roomingExcelTableHtml(model);
  assert.ok(html.includes('>NAME<') && html.includes('rowspan="3"') && html.includes('rowspan="2"') && html.includes('TWIN'));
  assert.ok(!html.includes('CC:'), 'no ID numbers in the rooming table');
}

// Mala da Feira: hours per day, flights with route, no ID documents, same sections in the app and the file
{
  const d = { fair: { name: 'F', phaseSchedule: { build: [{ date: '2027-10-02', startTime: '08:00', endTime: '19:00' }] } }, workers: [{ id: 'w', name: 'Ana', ccNumber: '999888' }], fair_team: [{ workerId: 'w' }], travel: [{ type: 'Voo Ida', date: '2027-10-01', flightNumber: 'TP432', origin: 'OPO', destination: 'ORY', workerIds: ['w'] }] };
  const sec = briefcaseSectionsHtml(d, {});
  assert.ok(sec.stands.includes('08:00 – 19:00'));
  assert.ok(sec.travel.includes('TP432') && sec.travel.includes('OPO → ORY'));
  const html = buildOfflineBriefcaseHtml(d, {});
  assert.ok(!html.includes('999888') && !html.includes('Checklist') && !html.includes('CMR'));
  assert.ok(formatBriefcaseWhatsAppText(d, v => v).includes('TP432 · OPO → ORY'));
}

// Cotações de frete: surcharge on top of the quoted value
{
  const m = buildFreightQuotesModel({ transportDocs: [{ id: 'q', docType: 'freight_quote', exportPrice: 2050, importPrice: 2150, surchargePct: 8 }] });
  assert.equal(m.quotes[0].priceTotal, 4536);
  assert.equal(m.minPrice, 4536);
}

// Source-level checks for UI wiring
const fairUi = read('public/modules/fair-project-ui.js'), app = read('public/app.js');
assert.ok(fairUi.includes("openFairCapaAndCostsPrint(f,capaRows,d.budget||[],d.cost||[],toast,{showCapa:false})"), 'Apuramento prints only the costs');
assert.ok(!fairUi.includes('id="fairSecChecklist"') && !fairUi.includes('fairOpsBarHtml({'), 'checklist section and metrics bar removed');
assert.ok(fairUi.includes("m.openRoundTripTravelModal(fid"), 'Nova Viagem uses the table');
assert.ok(fairUi.includes('data-fair-plan') && read('public/modules/fair-list-ui.js').includes('data-project-plan'), 'plans can be opened');
assert.ok(app.includes("import('./modules/form-ux.js').then(x=>x.mark(box))") && read('public/modules/form-ux.js').includes('export function markRequiredLabels(root)'));
assert.ok(fairUi.includes('const openAuth=p=>openAttachment(p,{api,toast})'), 'fair page opens attachments');
assert.ok(read('desktop/preload.cjs').includes("openAttachment:url=>ipcRenderer.invoke('desktop:open-attachment',url)"));
assert.ok(read('public/modules/planning-team-ui.js').includes("planningView==='list'?f:{...f,window:''}"), 'calendar views ignore the date window filter');
assert.ok(!read('public/modules/planning-team-ui.js').includes('id="teamSubcontractorsBtn"'));
assert.ok(!read('public/modules/capacity-ui.js').includes('data-capacity-tab'), 'capacity tabs removed');
assert.ok(!read('public/modules/fair-quality-impact.js').includes('id="qiAdjudicationEmailBtn"'), 'no Minuta button in the Capa window');

// v0.50.1: Preparação — datas valem pouco; equipa sem plano conta metade
{
  const { fairPreparation } = await import('../public/modules/fair-preparation.js');
  const fair = { id: 'f', eventStart: '2027-05-03', eventEnd: '2027-05-05', buildStart: '2027-05-01', buildEnd: '2027-05-02' };
  const onlyDates = fairPreparation({ fair, configured: true });
  assert.equal(onlyDates.score, 10, 'a fair with only dates is 10% prepared');
  const almostEmpty = fairPreparation({ fair, configured: true, projects: 1, evidence: 1, workers: 1, team: [{ fairId: 'f', workerId: 'w' }], workerRecords: [{ id: 'w', name: 'Ana' }], fairs: [fair] });
  assert.equal(almostEmpty.score, 39, 'dates + 1 stand + plan file + 1 person without staffing plan');
}
console.log('PASS feedback-round3-v050-smoke');
