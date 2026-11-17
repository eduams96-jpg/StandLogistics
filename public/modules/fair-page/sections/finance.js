// Ficha da Feira: Apuramento de Custos por rubrica oficial. Puro: recebe `v`, devolve HTML.
import { phaseAttr } from '../phases.js';

const RUBRICS = [
  'Camiões',
  'Empilhador',
  'Armazenamento',
  'Antecipações',
  'Porta Paletes Elétrico / Manual Lift',
  'Hotel',
  'Despesas de Mobilidade',
  'Viagens',
];
const COLS = 'grid-template-columns:1.8fr 1fr 1fr 1fr';
const INPUT_STYLE =
  'width:110px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;text-align:right;font-weight:600';

function byCategory(list) {
  const map = new Map();
  (list || []).forEach((x) => {
    const c = String(x.category || x.rubric || '').trim();
    map.set(c, (map.get(c) || 0) + Number(x.amount || 0));
  });
  return map;
}

function rubricRow(rubric, { d, esc, euro, budgetByCat, costByCat }) {
  const bVal = budgetByCat.get(rubric) || 0,
    cVal = costByCat.get(rubric) || 0,
    diff = bVal - cVal,
    stands = (d.budget || []).filter(
      (x) => x.isStandBudget && String(x.category || '').trim() === rubric,
    ).length;
  const standsLabel = stands ? `${stands} ${stands === 1 ? 'linha' : 'linhas'} ✎` : '+ linhas / stands';
  return (
    `<div class="row" style="${COLS};padding:6px 10px;align-items:center"><span><b>${esc(rubric)}</b> ` +
    `<button type="button" class="link-btn rubric-stands-btn" data-rubric-stands="${esc(rubric)}" ` +
    `title="Repartir o orçamento desta rubrica por stand">${standsLabel}</button></span>` +
    `<span style="text-align:right"><input type="number" step="0.01" min="0" data-rubric-budget="${esc(rubric)}" ` +
    `${stands ? 'readonly title="Soma das linhas por stand"' : ''} value="${bVal || ''}" placeholder="0.00" ` +
    `style="${INPUT_STYLE}"></span>` +
    `<span style="text-align:right"><input type="number" step="0.01" min="0" data-rubric-cost="${esc(rubric)}" ` +
    `value="${cVal || ''}" placeholder="0.00" style="${INPUT_STYLE}"></span>` +
    `<span style="text-align:right;font-weight:700" class="${diff < 0 ? 'bad' : diff > 0 ? 'good' : ''}">` +
    `${bVal || cVal ? euro(diff) : '—'}</span></div>`
  );
}

export function financeSectionHtml(v) {
  const { d, adj, spent, euro } = v;
  const { orcamentado, saldo } = v.money.totais;
  const ctx = { ...v, budgetByCat: byCategory(d.budget), costByCat: byCategory(d.cost) };
  return (
    `<section class="card fair-span2" id="fairSecFinance" ${phaseAttr('fairSecFinance')}><div class="card-head">` +
    `<div><h4>Apuramento de Custos</h4><small>Edita diretamente os valores de Orçamentado e Gasto / Adjudicado ` +
    `ou adjudica em Transportes, Alojamento e Viagens</small></div><div class="actions">` +
    `<button class="btn" id="fairPrintCostsBtn" title="Imprimir Capa e Apuramento de Custos">🖨️ Imprimir</button>` +
    `<button class="btn" id="fairExportCostsBtn" title="Exportar Capa e Custos para Excel (.csv)">📊 Exportar Excel</button>` +
    `<button class="btn" id="fairFinanceDetail">Detalhe</button>` +
    `<button class="btn primary" id="fairOpenFinance">Abrir Financeiro Completo</button></div></div>` +
    `<div class="finance-summary" style="margin-bottom:12px"><div><span>Orçamento Total</span><b>${euro(orcamentado)}</b></div>` +
    `<div><span>Adjudicado</span><b>${euro(adj)}</b></div><div><span>Gasto Real</span><b>${euro(spent)}</b></div>` +
    `<div><span>Saldo Operacional</span><b class="${saldo < 0 ? 'bad' : 'good'}">` +
    `${euro(saldo)}</b></div></div>` +
    `<div class="table" style="max-height:310px;overflow:auto"><div class="row head" style="${COLS}">` +
    `<span>Rubrica Oficial</span><span style="text-align:right">Orçamentado (€)</span>` +
    `<span style="text-align:right">Gasto / Adjudicado (€)</span><span style="text-align:right">Saldo</span></div>` +
    `${RUBRICS.map((rubric) => rubricRow(rubric, ctx)).join('')}</div></section>`
  );
}
