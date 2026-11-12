import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCostRubricsTable,
  exportFairCapaAndCostsCsv,
  generateStandProposalHtml,
  syncEntityAdjudicationCost,
  QI_COST_RUBRICS
} from '../public/modules/fair-quality-impact.js';
import { searchResultPresentation } from '../public/modules/search-ui.js';

const root = path.resolve(import.meta.dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

// Apuramento de Custos: print/CSV/comparison used a function that did not exist (v0.47–v0.48)
const rows = buildCostRubricsTable({
  budgets: [{ category: 'Camiões', amount: 3000 }, { category: 'Hotel', amount: 1200 }, { category: 'Hotel', amount: 99, archived: true }],
  costs: [{ category: 'Camiões', amount: 2650, costStage: 'Adjudicado' }, { category: 'Hotel', amount: 400, costStage: 'Gasto' }]
});
assert.equal(rows.length, QI_COST_RUBRICS.length);
const trucks = rows.find(r => r.label === 'Camiões'), hotel = rows.find(r => r.label === 'Hotel');
assert.deepEqual([trucks.budgeted, trucks.adjudicated, trucks.spent, trucks.diff], [3000, 2650, 0, 350]);
assert.deepEqual([hotel.budgeted, hotel.adjudicated, hotel.spent, hotel.diff], [1200, 0, 400, 800], 'archived budgets must be ignored');
{
  const saved = {};
  globalThis.document = { createElement: () => ({ click() {}, set href(v) { saved.href = v; }, set download(v) { saved.name = v; } }), body: { appendChild() {}, removeChild() {} } };
  globalThis.URL.createObjectURL = b => { saved.blob = b; return 'blob:x'; };
  globalThis.URL.revokeObjectURL = () => {};
  exportFairCapaAndCostsCsv({ name: 'Feira X' }, [], [{ category: 'Camiões', amount: 3000 }], [{ category: 'Camiões', amount: 2650, costStage: 'Adjudicado' }], () => {});
  const csv = await saved.blob.text();
  assert.ok(csv.includes('"Camiões";"3000.00";"2650.00";"0.00";"2650.00";"350.00"'), 'CSV export must list the rubric totals');
  delete globalThis.document;
}

// Proposal: Portuguese by default, English on request, names escaped
const pt = generateStandProposalHtml({ fair: { name: 'Feira <A&B>' }, project: { projectName: 'Stand "X"', client: 'Cliente & Filhos' } });
assert.ok(pt.includes('PROPOSTA DE ORÇAMENTO') && pt.includes('lang="pt"'));
assert.ok(pt.includes('Feira &lt;A&amp;B&gt;') && pt.includes('Stand &quot;X&quot;') && pt.includes('Cliente &amp; Filhos'));
assert.ok(!pt.includes('<A&B>'), 'raw names must not reach the printed HTML');
const en = generateStandProposalHtml({ fair: { name: 'F' }, project: {}, lang: 'en' });
assert.ok(en.includes('BUDGET PROPOSAL') && en.includes('Dear Sirs') && en.includes('lang="en"'));

// Freight quotes: only stale quote costs of the same fair are removed
{
  const calls = [];
  const api = async (url, opts = {}) => { calls.push({ url, method: opts.method || 'GET' }); return url.startsWith('/records/task?') ? { items: [] } : { item: { id: 'n' } }; };
  const costs = [
    { id: 'c_same', fairId: 'f1', linkedEntityType: 'freight_quote', linkedEntityId: 'q_old' },
    { id: 'c_other', fairId: 'f2', linkedEntityType: 'freight_quote', linkedEntityId: 'q_x' }
  ];
  await syncEntityAdjudicationCost({ fairId: 'f1', rubricKey: 'trucks', entityType: 'freight_quote', entityId: 'q_new', amount: 1800, isAdjudicated: true, costs, api });
  const deleted = calls.filter(c => c.method === 'DELETE').map(c => c.url);
  assert.deepEqual(deleted, ['/records/cost/c_same']);
}

// Global search: notes, cargo-damage claims and freight quotes are found and named
assert.ok(read('app/db.mjs').includes("'truck','accommodation','note']"));
assert.ok(read('public/modules/command-ui.js').includes("note:'Nota'"));
assert.equal(searchResultPresentation('note', { title: 'Lista Batimat', content: 'Levar   escadas\ne berbequins' }).title, 'Nota: Lista Batimat');
assert.equal(searchResultPresentation('note', { content: 'Levar   escadas\ne berbequins' }).meta, 'Levar escadas e berbequins');
assert.equal(searchResultPresentation('fair_transport_doc', { docType: 'cargo_damage_claim', plate: '98-ZZ-45' }).title, 'Dano de Carga · 98-ZZ-45');
assert.equal(searchResultPresentation('fair_transport_doc', { docType: 'freight_quote', carrier: 'TransLousada' }).title, 'Cotação de Frete · TransLousada');

// Plurals: no "(s)" placeholders after a number in the UI templates, and verbs agree
const sources = ['public/app.js', ...fs.readdirSync(path.join(root, 'public/modules')).filter(f => f.endsWith('.js')).map(f => 'public/modules/' + f), ...fs.readdirSync(path.join(root, 'app')).filter(f => f.endsWith('.mjs')).map(f => 'app/' + f)];
for (const f of sources) {
  const s = read(f);
  assert.ok(!/\$\{[^{}`]{1,90}\} [A-Za-zÀ-ÿ]+\((s|es|ns|ões)\)/.test(s), 'numeric plural placeholder left in ' + f);
  if (s.includes('__pl(')) assert.ok(s.includes('const __pl=(n,s,p)=>'), 'plural helper missing in ' + f);
}
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
assert.equal(__pl(1, 'Feira merece', 'Feiras merecem'), '1 Feira merece');
assert.equal(__pl(0, 'ação aberta', 'ações abertas'), '0 ações abertas');
assert.ok(read('public/modules/operational-ui.js').includes("'Feira merece','Feiras merecem'"));

// Pending travel is labelled as passenger tickets
assert.ok(read('public/modules/today-ui.js').includes('<span>Bilhetes por confirmar</span>'));
assert.ok(read('public/modules/operational-ui.js').includes("title:'Bilhetes por confirmar'"));

// Fair header: daily actions visible, the rest in "Mais ▾" (ids unchanged)
const fairUi = read('public/modules/fair-project-ui.js');
const head = fairUi.slice(fairUi.indexOf('<div class="actions fair-head-actions">'), fairUi.indexOf('</details></div>') + 16);
assert.ok(head.includes('<details class="fair-more"><summary class="btn"'));
const menu = head.slice(head.indexOf('fair-more-menu'));
for (const id of ['fairProcessDeliveryBtn', 'fairConflictsBtn', 'fairCloneQuick', 'fairBulk', 'fairMission', 'fairDossier', 'fairSaveTemplate', 'fairCloseoutBtn', 'fairClose', 'fairReopen']) assert.ok(menu.includes(`id="${id}"`), id + ' must be in the Mais menu');
for (const id of ['fairCapaBtn', 'fairNotesBtn', 'fairFieldDashboardBtn', 'fairOfflineBriefcase', 'fairEdit']) assert.ok(head.slice(0, head.indexOf('<details')).includes(`id="${id}"`), id + ' must stay visible');
assert.ok(read('public/styles.bundle.css').includes('.fair-more-menu{position:absolute'));

// Hoje shows Capa progress per fair
assert.ok(read('app/operations.mjs').includes('capaDone,capaTotal,finance:'));
assert.ok(read('public/modules/today-ui.js').includes('· Capa ${f.capaDone}/${f.capaTotal}'));

// Server start-up log uses the real data folder and hides LAN URLs when bound to loopback
const server = read('app/server.mjs');
assert.ok(server.includes("path.join(DATA_DIR,'stand-logistics.db')") && server.includes("if(!['127.0.0.1','localhost','::1'].includes(HOST))for(const u of localUrls())"));

// Release tooling
assert.ok(read('tools/release.mjs').includes('release-notes') && read('tools/run-suite.mjs').includes("n.startsWith('.tmp-')"));

console.log('PASS review-round2-v049-smoke');
