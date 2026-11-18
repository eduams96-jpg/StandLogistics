// Secção Transportes por perna: HTML puro a partir do modelo fairTransport.
import assert from 'node:assert/strict';
import { fairTransport } from '../public/modules/transport/fair-transport.js';
import { legSummaryText } from '../public/modules/transport/leg-text.js';
import { transportSectionHtml } from '../public/modules/fair-page/sections/transport.js';

const euro = (n) => `${Number(n) || 0} €`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const fmtDate = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '—');
const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const fair = { id: 'f1', eventEnd: '2026-03-15', dismantleEnd: '2026-03-16' };
const quote = (o) => ({
  id: 'teste',
  docType: 'freight_quote',
  carrier: 'teste',
  exportPrice: 1750,
  route: 'X (Exportação e Importação)',
  ...o,
});

function render(data, canEdit = true) {
  const d = { fair, truck: [], fair_transport_doc: [], cost: [], ...data };
  const transport = fairTransport(d, { today: '2026-03-01' });
  return transportSectionHtml({ d, f: fair, esc, fmtDate, euro, pl, canEdit, transport });
}
const count = (html, re) => (html.match(re) || []).length;

const OLD_IDS = [
  'fairCargoPlannerBtn',
  'fairVenueHandlingBtn',
  'fairCargoClaimsBtn',
  'fairFleetTimelineBtn',
  'fairFreightQuotesBtn',
  'fairSecAdjudicationBtn',
  'fairSupportVansBtn',
];

// Fixture Exporiva: cotação adjudicada (volta incluída), camião vazio, documento geral
{
  const html = render({
    fair_transport_doc: [quote({ status: 'Adjudicada' }), { id: 'd1', docType: 'CMR', ref: 'CMR-9' }],
    truck: [{ id: 't1', company: '', status: 'Em Cotação' }],
  });
  assert.equal(count(html, /data-transport-leg="(ida|volta)"[^>]*data-leg=/g), 2);
  assert.match(html, /↗ Ida/);
  assert.match(html, /↙ Volta/);
  assert.match(html, /✓ teste/);
  assert.ok(html.includes(euro(1750)));
  assert.match(html, /incluída/);
  assert.match(html, /Camião: sem matrícula/);
  assert.match(html, /✓ Adjudicado \(cotação\)/);
  assert.doesNotMatch(html, /data-truck-adjudicate/);
  assert.match(html, /id="fairTransportPanelBtn"/);
  for (const id of OLD_IDS) assert.equal(count(html, new RegExp(`id="${id}"`, 'g')), 1, id);
  assert.match(html, /id="fairAddTruck"/);
  assert.match(html, /id="fairAddTransportDoc"/);
  assert.match(
    html,
    /<details class="fair-more"><summary class="btn">Mais ▾<\/summary><div class="fair-more-menu">/,
  );
  assert.match(html, /data-transport-add-truck="ida"/);
  assert.match(html, /data-fair-truck="t1"/);
  assert.match(html, /data-truck-add-doc="t1"/);
  assert.match(
    html,
    /data-transport-step="cotacoes"[^>]*data-transport-leg="ida"|data-transport-leg="ida"[^>]*data-transport-step="cotacoes"/,
  );
  const general = html.match(/data-transport-general-docs[\s\S]*?<\/div>\s*<\/div>/)?.[0] || '';
  assert.match(general, /CMR-9/);
  assert.match(general, /data-transport-doc-edit="d1"/);
  assert.match(general, /data-fair-delete="fair_transport_doc\|d1\|/);
  assert.doesNotMatch(html, /data-transport-claims/); // sem danos, sem linha
}

// Com danos registados: a linha "Danos de carga" aparece (abre os Danos)
{
  const html = render({
    fair_transport_doc: [
      { id: 'c1', docType: 'cargo_damage_claim', status: 'Pendente / Em Peritagem' },
      { id: 'c2', docType: 'cargo_damage_claim', status: 'Resolvida' },
    ],
  });
  assert.match(
    html,
    /<button[^>]*data-transport-claims[^>]*>⚠️ Danos de carga: 1 em aberto \(2 registados\)/,
  );
}

// Sem nada: ida a pedir cotações; volta não aplicável não aparece
{
  const html = render({ fair: { id: 'f2', eventEnd: '2026-03-15' } });
  assert.match(html, /data-transport-leg="ida"/);
  assert.doesNotMatch(html, /data-transport-leg="volta"/);
  assert.match(html, /data-transport-step="cotacoes"[\s\S]*?Pedir cotações/);
}

// Camião sem adjudicação mostra "✓ Adjudicar"
{
  const html = render({ truck: [{ id: 't2', company: 'Trans', status: 'Em Cotação', plate: 'AA-00-BB' }] });
  assert.match(html, /data-truck-adjudicate="t2"/);
}

// Só leitura: sem botões "+" nem ×
{
  const html = render(
    {
      fair_transport_doc: [quote({ status: 'Adjudicada' }), { id: 'd1', docType: 'CMR', ref: 'CMR-9' }],
      truck: [{ id: 't1', company: 'T', plate: 'AA-00-BB', status: 'Adjudicado' }],
    },
    false,
  );
  assert.doesNotMatch(html, /\+ /);
  assert.doesNotMatch(html, /×/);
  assert.doesNotMatch(
    html,
    /data-fair-delete|data-truck-adjudicate|data-transport-add-truck|id="fairAddTruck"/,
  );
}
// Texto curto do estado de uma perna (partilhado com o servidor e os blocos do browser)
{
  const text = (data, leg) => {
    const d = { fair, truck: [], fair_transport_doc: [], cost: [], ...data };
    return legSummaryText(fairTransport(d, { today: '2026-03-01' }).pernas[leg], { euro });
  };
  const norm = (s) => s.replace(/\s+/g, ' ');
  assert.equal(text({}, 'ida'), 'Sem transporte');
  assert.equal(text({}, 'volta'), 'Sem transporte');
  assert.equal(text({ fair: { id: 'f2', eventEnd: '2026-03-15' } }, 'volta'), '—');
  assert.equal(text({ fair_transport_doc: [quote({ status: 'Pedida' })] }, 'ida'), 'Em cotação (1)');
  assert.equal(text({ truck: [{ id: 't1', company: 'T', status: 'Em Cotação' }] }, 'ida'), 'Em cotação');
  const adj = { fair_transport_doc: [quote({ status: 'Adjudicada' })] };
  assert.equal(norm(text(adj, 'ida')), '✓ teste 1750 €');
  assert.equal(text(adj, 'volta'), '✓ teste (incluída)');
  const byTruck = {
    truck: [{ id: 't1', company: 'Trans', status: 'Adjudicado', costAmount: 900, plate: 'AA-00-BB' }],
  };
  assert.equal(norm(text(byTruck, 'ida')), '✓ Trans 900 €');
  const pt = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format;
  const t = fairTransport(
    { fair, truck: [], fair_transport_doc: [quote({ status: 'Adjudicada' })], cost: [] },
    { today: '2026-03-01' },
  );
  assert.equal(legSummaryText(t.pernas.ida, { euro: pt }).replace(/\s/g, ' '), '✓ teste 1750,00 €');
}
console.log('transport-section-smoke OK');
