// Ficha da Feira: Apuramento de Custos por rubrica, a partir do modelo fairMoney (`v.money`).
// Puro: recebe `v`, devolve HTML. Abrir/fechar linhas e fornecedor: finance-bind.js.
import { phaseAttr } from '../phases.js';
import { OTHER } from '../../money/rubrics.js';

const ORIGEM = {
  camiao: 'Transportes',
  alojamento: 'Alojamento',
  viagem: 'Viagens',
  cotacao_frete: 'Cotação de frete',
  rent_a_car: 'Rent-a-car',
  direto: 'Apuramento Direto',
  manual: 'Custo manual',
};
const SUMMARY = [
  ['orcamentado', 'Orçamento'],
  ['comprometido', 'Comprometido'],
  ['faturado', 'Faturado'],
  ['porPagar', 'Por pagar'],
  ['saldo', 'Saldo'],
];

const pl = (n, s, p) => `${n} ${n === 1 ? s : p}`;
const tone = (n) => (n < 0 ? 'bad' : n > 0 ? 'good' : '');

// Sem permissão de edição (`v.canEdit === false`): o chip é só texto e não há "+ Fatura".
function faturaChip(f, { esc, euro, canEdit }) {
  const estado = f.pago ? 'paga' : f.vencida ? 'vencida' : 'por pagar';
  const cls = f.pago ? 'good' : f.vencida ? 'bad' : '';
  const label = `${esc(f.numero || 'Sem número')} · ${euro(f.valor)} · ${estado}`;
  if (canEdit === false) return `<span class="money-inv ro ${cls}">${label}</span>`;
  return (
    `<button type="button" class="money-inv ${cls}" data-money-invoice="${esc(f.id)}" title="Abrir fatura">` +
    `${esc(f.numero || 'Sem número')} · ${euro(f.valor)} · ${estado}</button>`
  );
}

function lineHtml(l, v) {
  const { esc, euro } = v;
  const nome = l.origemNome !== l.descricao ? l.origemNome : '';
  const origem = [nome, ORIGEM[l.origem] || ''].filter(Boolean).map(esc).join(' · ');
  const sup = l.fornecedorId
    ? `<button type="button" class="link-btn" data-fin-supplier="${esc(l.fornecedorId)}">` +
      `${esc(l.fornecedor || 'Fornecedor')}</button>`
    : esc(l.fornecedor || '—');
  const faturas = l.faturas.length
    ? l.faturas.map((f) => faturaChip(f, v)).join('') +
      (l.estadoFatura === 'parcial' ? '<small class="money-inv-note">faturado parcialmente</small>' : '')
    : '<small class="money-inv-none">sem fatura</small>';
  return (
    `<div class="money-line" data-money-line="${esc(l.id)}"><span class="money-line-desc">` +
    `<b>${esc(l.descricao || 'Custo')}</b><small class="money-line-origin">${origem}</small></span>` +
    `<span class="money-line-sup">${sup}</span><span class="tag">${esc(l.estado)}</span>` +
    `<b class="money-line-val">${euro(l.valor)}</b><span class="money-line-inv">${faturas}</span>` +
    (v.canEdit === false
      ? ''
      : `<button type="button" class="btn money-inv-new" data-money-invoice-new="${esc(l.id)}">+ Fatura</button>`) +
    '</div>'
  );
}

function amountInput(kind, rubric, value, { esc }, extra = '') {
  return (
    `<input type="number" step="0.01" min="0" class="money-input" data-rubric-${kind}="${esc(rubric)}" ` +
    `${extra}value="${value || ''}" placeholder="0.00">`
  );
}

function rubricHtml(r, v) {
  const { d, esc, euro } = v;
  const other = r.rubrica === OTHER;
  const stands = other
    ? 0
    : (d.budget || []).filter((x) => x.isStandBudget && String(x.category || '').trim() === r.rubrica).length;
  const standsBtn = other
    ? ''
    : `<button type="button" class="link-btn rubric-stands-btn" data-rubric-stands="${esc(r.rubrica)}" ` +
      `title="Repartir o orçamento desta rubrica por stand">` +
      `${stands ? `${pl(stands, 'linha', 'linhas')} ✎` : '+ linhas / stands'}</button>`;
  const budget = other
    ? `<b>${r.orcamentado ? euro(r.orcamentado) : '—'}</b>`
    : amountInput(
        'budget',
        r.rubrica,
        r.orcamentado,
        v,
        stands ? 'readonly title="Soma das linhas por stand" ' : '',
      );
  const cost = other
    ? `<b>${r.comprometido ? euro(r.comprometido) : '—'}</b>`
    : amountInput('cost', r.rubrica, r.comprometido, v);
  const has = r.orcamentado || r.comprometido;
  const lines = r.linhas.length
    ? r.linhas.map((l) => lineHtml(l, v)).join('')
    : '<div class="money-line-empty">Sem custos nesta rubrica.</div>';
  return (
    `<div class="money-rubric" data-money-rubric="${esc(r.rubrica)}"><div class="row money-grid">` +
    `<span class="money-name"><button type="button" class="money-toggle" data-money-toggle="${esc(r.rubrica)}" ` +
    `aria-expanded="false"><span class="money-caret" aria-hidden="true">▸</span><b>${esc(r.rubrica)}</b>` +
    `<small class="money-count">${pl(r.linhas.length, 'linha', 'linhas')}</small></button>${standsBtn}</span>` +
    `<span class="money-num">${budget}</span><span class="money-num">${cost}</span>` +
    `<span class="money-num" data-money-faturado>${has || r.faturado ? euro(r.faturado) : '—'}</span>` +
    `<span class="money-num ${has ? tone(r.saldo) : ''}" data-money-saldo>${has ? euro(r.saldo) : '—'}</span></div>` +
    `<div class="money-lines" data-money-lines="${esc(r.rubrica)}" hidden>${lines}</div></div>`
  );
}

// Faturas que não estão ligadas a nenhum custo desta feira: contam no Faturado/Por pagar, por isso aparecem aqui.
function semCustoHtml(money, v) {
  const list = money.faturasSemCusto || [];
  if (!list.length) return '';
  return (
    `<div class="money-loose" data-money-loose><span class="money-loose-head"><b>Faturas sem custo</b>` +
    `<small>${pl(list.length, 'fatura', 'faturas')} não ligadas a um custo</small></span>` +
    `<span class="money-line-inv">${list.map((f) => faturaChip(f, v)).join('')}</span></div>`
  );
}

export function financeSectionHtml(v) {
  const { euro, money } = v;
  const T = money.totais;
  const summary = SUMMARY.map(
    ([k, label]) =>
      `<div><span>${label}</span><b data-money-total="${k}" class="${k === 'saldo' ? tone(T.saldo) : ''}">` +
      `${euro(T[k])}</b></div>`,
  ).join('');
  return (
    `<section class="card fair-span2 money-section" id="fairSecFinance" ${phaseAttr('fairSecFinance')}>` +
    `<div class="card-head"><div><h4>Apuramento de Custos</h4><small>Edita diretamente Orçamentado e ` +
    `Adjudicado / Gasto, ou adjudica em Transportes, Alojamento e Viagens; abre uma rubrica para ver as linhas</small>` +
    `</div><div class="actions">` +
    (v.canEdit === false
      ? ''
      : `<button type="button" class="btn" id="fairManageRubricsBtn" title="Adicionar, editar ou remover rubricas em todas as feiras">⚙ Rubricas</button>`) +
    `<button class="btn" id="fairPrintCostsBtn" title="Imprimir Capa e Apuramento de Custos">🖨️ Imprimir</button>` +
    `<button class="btn" id="fairExportCostsBtn" title="Exportar Capa e Custos para Excel (.csv)">📊 Exportar Excel</button>` +
    `<button class="btn" id="fairFinanceDetail" title="Abre ou fecha as linhas de todas as rubricas">` +
    `Ver todas as linhas</button>` +
    `<button class="btn primary" id="fairOpenFinance">Abrir em Dinheiro</button></div></div>` +
    `<div class="finance-summary money-summary">${summary}</div>` +
    `<div class="table money-table"><div class="row head money-grid"><span>Rubrica</span>` +
    `<span class="money-num">Orçamentado (€)</span><span class="money-num">Adjudicado / Gasto (€)</span>` +
    `<span class="money-num">Faturado</span><span class="money-num">Saldo</span></div>` +
    `${money.rubricas.map((r) => rubricHtml(r, v)).join('')}</div>${semCustoHtml(money, v)}</section>`
  );
}
