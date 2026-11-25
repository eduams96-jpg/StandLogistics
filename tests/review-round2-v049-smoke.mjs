import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { generateStandProposalHtml } from '../public/modules/fair-quality-impact.js';
import { syncEntityAdjudicationCost } from '../public/modules/money/adjudication.js';
import { planAdjudicationCost } from '../public/modules/money/adjudication-plan.js';
import { RUBRICS } from '../public/modules/money/rubrics.js';
import { searchResultPresentation } from '../public/modules/search-ui.js';

// Proposal: Portuguese by default, English on request, names escaped
const pt = generateStandProposalHtml({
  fair: { name: 'Feira <A&B>' },
  project: { projectName: 'Stand "X"', client: 'Cliente & Filhos' },
});
assert.ok(pt.includes('PROPOSTA DE ORÇAMENTO') && pt.includes('lang="pt"'));
assert.ok(
  pt.includes('Feira &lt;A&amp;B&gt;') &&
    pt.includes('Stand &quot;X&quot;') &&
    pt.includes('Cliente &amp; Filhos'),
);
assert.ok(!pt.includes('<A&B>'), 'raw names must not reach the printed HTML');
const en = generateStandProposalHtml({ fair: { name: 'F' }, project: {}, lang: 'en' });
assert.ok(en.includes('BUDGET PROPOSAL') && en.includes('Dear Sirs') && en.includes('lang="en"'));

// Freight quotes: only stale quote costs of the same fair are removed
{
  const calls = [];
  const api = async (url, opts = {}) => {
    calls.push({ url, method: opts.method || 'GET', json: opts.json });
    return url.startsWith('/records/task?') ? { items: [] } : { item: { id: 'n' } };
  };
  const costs = [
    { id: 'c_same', fairId: 'f1', linkedEntityType: 'freight_quote', linkedEntityId: 'q_old' },
    { id: 'c_other', fairId: 'f2', linkedEntityType: 'freight_quote', linkedEntityId: 'q_x' },
  ];
  await syncEntityAdjudicationCost({
    fairId: 'f1',
    rubricKey: 'trucks',
    entityType: 'freight_quote',
    entityId: 'q_new',
    amount: 1800,
    isAdjudicated: true,
    costs,
    api,
  });
  const sent = calls.find((c) => c.url === '/adjudications/cost');
  assert.deepEqual(planAdjudicationCost(sent.json, { costs }).deleted, ['c_same']);
}

// Global search: notes, cargo-damage claims and freight quotes are found and named
// Notas na pesquisa do servidor: spotlight-search-smoke.
assert.equal(
  searchResultPresentation('note', { title: 'Lista Batimat', content: 'Levar   escadas\ne berbequins' })
    .title,
  'Nota: Lista Batimat',
);
assert.equal(
  searchResultPresentation('note', { content: 'Levar   escadas\ne berbequins' }).meta,
  'Levar escadas e berbequins',
);
assert.equal(
  searchResultPresentation('fair_transport_doc', { docType: 'cargo_damage_claim', plate: '98-ZZ-45' }).title,
  'Dano de Carga · 98-ZZ-45',
);
assert.equal(
  searchResultPresentation('fair_transport_doc', { docType: 'freight_quote', carrier: 'TransLousada' }).title,
  'Cotação de Frete · TransLousada',
);

// Plurais: sem "(s)" depois de números e __pl definido onde é usado → code-rules-smoke.
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
assert.equal(__pl(1, 'Feira merece', 'Feiras merecem'), '1 Feira merece');
assert.equal(__pl(0, 'ação aberta', 'ações abertas'), '0 ações abertas');

// Hoje: "Bilhetes por confirmar" e "Capa x/y" por feira → e2e ui-contracts (o número vem de /operations/today:
// request-consolidation-v03929). Cabeçalho da ficha com "Mais ▾" → e2e fair-tabs; CSS → css-bundle-smoke.
// Registo de arranque com a base real e sem endereços de rede em 127.0.0.1 → ui-workspaces-v03930.

// Release tooling (tools/ não é código do produto)
const root = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
assert.ok(
  read('tools/release.mjs').includes('release-notes') &&
    read('tools/run-suite.mjs').includes("n.startsWith('.tmp-')"),
);

console.log('PASS review-round2-v049-smoke');
