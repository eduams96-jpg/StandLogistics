// Exportação do dinheiro de uma feira (CSV e impressão da ficha) e Comparativo Multi-Feira.
// Tudo lê fairMoney → os mesmos totais da ficha (inclui "Outras despesas" e Faturado). Spec 2a §3 e §10.7.
import { fairMoney } from './fair-money.js';
import { RUBRICS, OTHER, rubricOf } from './rubrics.js';
import { localDay } from '../fair-status/text.js';

const num = (v) => Number(v) || 0;
const fix = (n) => num(n).toFixed(2);
const escCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
const csvLine = (cells) => cells.map(escCsv).join(';');
const escHtml = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m],
  );
const fmtEur = (n) => num(n).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' });
const today = () => localDay(); // data local no nome do ficheiro (não UTC)
const sameFair = (fid) => (x) => !x.archived && String(x.fairId ?? '') === String(fid);

/** Linhas por rubrica para exportar: as 8 oficiais + "Outras despesas" se existir. */
export function moneyRowsForExport(fm) {
  return (fm?.rubricas || []).map((r) => ({
    rubrica: r.rubrica,
    orcamentado: r.orcamentado,
    adjudicado: r.adjudicado,
    gasto: r.gasto,
    comprometido: r.comprometido,
    faturado: r.faturado,
    saldo: r.saldo,
  }));
}

// Faturas sem custo (não ligadas a nenhuma linha): só contam no Faturado; 0 quando não há.
const semCustoTotal = (fm) => (fm?.faturasSemCusto || []).reduce((s, f) => s + num(f.valor), 0);
const SEM_CUSTO = 'Faturas sem custo';

/** Tabela de custos do CSV (cabeçalho, uma linha por rubrica, Faturas sem custo, TOTAL GLOBAL), já em texto. */
export function costCsvRows(fm) {
  const T = fm.totais;
  const semCusto = fm.faturasSemCusto?.length
    ? [[SEM_CUSTO, '', '', '', '', '', fix(semCustoTotal(fm))]]
    : [];
  return [
    [
      'Rubrica Oficial',
      'Orçamentado (€)',
      'Adjudicado (€)',
      'Gasto Real (€)',
      'Total Comprometido (€)',
      'Saldo (€)',
      'Faturado (€)',
    ],
    ...moneyRowsForExport(fm).map((r) => [
      r.rubrica,
      fix(r.orcamentado),
      fix(r.adjudicado),
      fix(r.gasto),
      fix(r.comprometido),
      fix(r.saldo),
      fix(r.faturado),
    ]),
    ...semCusto,
    ['TOTAL GLOBAL', fix(T.orcamentado), '', '', fix(T.comprometido), fix(T.saldo), fix(T.faturado)],
  ];
}

function downloadCsv(lines, name) {
  const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// O modelo da feira com os registos dela. `data` = objeto da ficha (budget, cost, invoice, …).
const moneyOf = (fair, data = {}) => fairMoney({ ...data, fair });

/** CSV "Capa & Custos" da ficha. `capaRows` = linhas da Capa já montadas. */
export function exportFairCapaAndCostsCsv(fair = {}, capaRows = [], data = {}, toast) {
  const lines = [
    csvLine(['CAPA DA FEIRA & APURAMENTO DE CUSTOS - QUALITY IMPACT']),
    csvLine(['Feira', fair.name || '—', 'Cidade', fair.city || '—', 'Recinto', fair.venue || '—']),
    csvLine([
      'Início',
      fair.eventStart || fair.buildStart || '—',
      'Fim',
      fair.eventEnd || fair.dismantleEnd || '—',
    ]),
    '',
    csvLine(['1. APURAMENTO DE CUSTOS']),
    ...costCsvRows(moneyOf(fair, data)).map(csvLine),
    '',
    csvLine(['2. CAPA OPERACIONAL DA FEIRA (REQUISITOS, TAREFAS & QUEM TRATA)']),
    csvLine(['Grupo', 'Alínea / Ponto Operacional', 'Estado', 'Quem Trata', 'Data Limite', 'Notas']),
    ...capaRows.map((it) =>
      csvLine([
        it.group || 'Geral',
        it.label || it.title || '',
        it.state || it.status || 'Por fazer',
        it.handledBy || 'Nós',
        it.due || '',
        it.notes || '',
      ]),
    ),
  ];
  const safeName = String(fair.name || 'feira').replace(/[^a-zA-Z0-9_-]/g, '_');
  downloadCsv(lines, `Capa_e_Custos_${safeName}_${today()}.csv`);
  if (toast) toast('Capa da Feira e Custos exportados para Excel (.csv)');
}

export function openPrintableHtmlWindow(html, toast) {
  const w = window.open('about:blank', '_blank');
  if (!w) {
    if (toast) toast('Permite a abertura de janelas para imprimir ou guardar em PDF.');
    return null;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  const pb = w.document.querySelector('.no-print button, .btn-print');
  if (pb) pb.onclick = () => w.print();
  try {
    w.focus();
  } catch {}
  return w;
}

// Linhas de orçamento por stand de uma rubrica (sub-linhas da impressão).
function standLines(budgets, label) {
  return budgets
    .filter((x) => !x.archived && x.isStandBudget && rubricOf(x) === label)
    .map((x) => ({
      label:
        String(x.description || '')
          .split(' · ')
          .slice(1)
          .join(' · ') || (x.projectId ? 'Stand' : 'Geral da feira'),
      amount: num(x.amount),
    }));
}

function costsTableHtml(fm, budgets) {
  const T = fm.totais;
  const tone = (n) => (n < 0 ? 'bad' : 'ok');
  const sub = (st) =>
    `<tr class="sub"><td style="padding-left:22px;color:#475569">↳ ${escHtml(st.label)}</td>` +
    `<td class="num" style="color:#475569">${fmtEur(st.amount)}</td><td></td><td></td><td></td></tr>`;
  const row = (r) =>
    `<tr><td><b>${escHtml(r.rubrica)}</b></td><td class="num">${fmtEur(r.orcamentado)}</td>` +
    `<td class="num">${fmtEur(r.comprometido)}</td><td class="num ${tone(r.saldo)}">${fmtEur(r.saldo)}</td>` +
    `<td class="num">${fmtEur(r.faturado)}</td></tr>` +
    standLines(budgets, r.rubrica).map(sub).join('');
  const semCusto = fm.faturasSemCusto?.length
    ? `<tr><td><b>${SEM_CUSTO}</b></td><td></td><td></td><td></td><td class="num">${fmtEur(semCustoTotal(fm))}</td></tr>`
    : '';
  return `<table>
      <thead><tr><th>Rubrica Oficial</th><th class="num">Orçamentado</th><th class="num">Gasto / Adjudicado</th><th class="num">Saldo</th><th class="num">Faturado</th></tr></thead>
      <tbody>
        ${moneyRowsForExport(fm).map(row).join('')}${semCusto}
        <tr class="tot"><td>TOTAL GLOBAL</td><td class="num">${fmtEur(T.orcamentado)}</td>
        <td class="num">${fmtEur(T.comprometido)}</td><td class="num ${tone(T.saldo)}">${fmtEur(T.saldo)}</td>
        <td class="num">${fmtEur(T.faturado)}</td></tr>
      </tbody>
    </table>`;
}

const CAPA_LABEL = {
  'Por fazer': 'Pendente',
  'Por tratar': 'Pendente',
  'Em curso': 'Pedido / Em curso',
  'Não aplicável': 'N/A',
  OK: 'Concluído',
};

function capaTableHtml(capaRows) {
  const row = (it) => {
    const st = it.state || it.status || 'Por fazer';
    const done = st === 'Concluído' || st === 'OK';
    const cls = done
      ? 'st-done'
      : st === 'Não aplicável'
        ? 'st-na'
        : st === 'Em curso'
          ? 'st-doing'
          : 'st-todo';
    return (
      `<tr class="${cls}"><td>${escHtml(it.group || '')}</td><td><b>${escHtml(it.label || it.title || '')}</b></td>` +
      `<td>${escHtml(it.handledBy || 'Nós')}</td><td>${escHtml(it.due || '—')}</td>` +
      `<td class="st">${escHtml(CAPA_LABEL[st] || st)}</td><td>${escHtml(it.notes || '')}</td></tr>`
    );
  };
  return `<div class="legend"><span><i style="background:#bbf7d0"></i>Concluído</span>
    <span><i style="background:#fde68a"></i>Pedido / Em curso</span><span><i style="background:#fecaca"></i>Pendente</span><span><i style="background:#e2e8f0"></i>N/A</span></div>
    <table>
      <thead><tr><th>Grupo</th><th>Alínea / Ponto Operacional</th><th>Quem Trata</th><th>Prazo</th><th>Estado</th><th>Notas</th></tr></thead>
      <tbody>${capaRows.map(row).join('')}</tbody>
    </table>`;
}

const PRINT_CSS = `body{font:12px "Segoe UI",Arial,sans-serif;color:#0f172a;margin:0;padding:24px;background:#f8fafc}
    .sheet{max-width:980px;margin:0 auto;background:#fff;padding:28px 32px;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.06)}
    .head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:16px}
    h1{margin:0 0 4px;font-size:22px}
    h2{font-size:13px;text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid #cbd5e1;padding-bottom:5px;margin:20px 0 8px;color:#1e293b}
    table{width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:14px}
    th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}
    th{background:#f1f5f9;font-weight:700;text-transform:uppercase;font-size:10px;color:#475569}
    .num{text-align:right;font-variant-numeric:tabular-nums}
    .tot{background:#f8fafc;font-weight:800}
    .ok{color:#166534;font-weight:700}
    .bad{color:#b91c1c;font-weight:700}
    .st{font-weight:800;white-space:nowrap}
    tr.st-done td{background:#f0fdf4}tr.st-done .st{color:#166534}
    tr.st-doing td{background:#fffbeb}tr.st-doing .st{color:#b45309}
    tr.st-todo td{background:#fef2f2}tr.st-todo .st{color:#b91c1c}
    tr.st-na td{color:#94a3b8}
    .legend{display:flex;gap:14px;font-size:11px;margin:-2px 0 8px}.legend span{display:inline-flex;align-items:center;gap:5px}
    .legend i{width:11px;height:11px;border-radius:3px;display:inline-block}
    @media print{tr td{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
    .no-print{display:flex;justify-content:space-between;align-items:center;background:#0f172a;color:#fff;padding:10px 16px;border-radius:6px;margin-bottom:16px}
    .btn-print{background:#2563eb;color:#fff;border:none;padding:7px 14px;border-radius:5px;font-weight:700;cursor:pointer}
    @media print{body{background:#fff;padding:0}.sheet{box-shadow:none;padding:0}.no-print{display:none!important}@page{size:A4;margin:10mm}}`;

/** HTML da folha para imprimir: Apuramento de Custos e/ou Capa da Feira. */
export function fairCapaAndCostsPrintHtml(
  fair = {},
  capaRows = [],
  data = {},
  { showCosts = true, showCapa = true } = {},
) {
  const title =
    showCosts && showCapa ? 'Capa & Custos' : showCosts ? 'Apuramento de Custos' : 'Capa da Feira';
  const bar = showCosts && showCapa ? 'Capa da Feira & Apuramento de Custos' : title;
  const done = capaRows.filter((x) => x.state === 'Concluído' || x.status === 'OK').length;
  const costs = showCosts
    ? `<h2>${showCapa ? '1. ' : ''}Apuramento de Custos</h2>${costsTableHtml(moneyOf(fair, data), data.budget || [])}`
    : '';
  const capa = showCapa
    ? `<h2>${showCosts ? '2. ' : ''}Capa Operacional da Feira (${done}/${capaRows.length} Concluídas)</h2>${capaTableHtml(capaRows)}`
    : '';
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title} - ${escHtml(fair.name || 'Feira')}</title>
  <style>${PRINT_CSS}</style></head><body><div class="sheet">
    <div class="no-print"><b>${bar}</b><button class="btn-print">🖨️ Imprimir / Guardar PDF</button></div>
    <div class="head">
      <div><h1>${escHtml(fair.name || 'Feira')}</h1><div>${escHtml([fair.city, fair.country, fair.venue].filter(Boolean).join(' · '))}</div></div>
      <div style="text-align:right;font-size:11px;color:#475569"><b>Quality Impact, Lda.</b><br>Emitido em ${new Date().toLocaleDateString('pt-PT')}</div>
    </div>
    ${costs}
    ${capa}
  </div></body></html>`;
}

/** Abre a folha para imprimir numa janela nova. */
export function openFairCapaAndCostsPrint(fair = {}, capaRows = [], data = {}, toast, opts = {}) {
  return openPrintableHtmlWindow(fairCapaAndCostsPrintHtml(fair, capaRows, data, opts), toast);
}

/** Comparativo Multi-Feira: Comprometido por rubrica, "Outras despesas", Orçamento, total e Saldo de cada feira. */
export function comparisonRows(fairs = [], { budgets = [], costs = [], invoices = [] } = {}) {
  return fairs
    .filter((f) => !f.archived)
    .map((fair) => {
      const own = sameFair(fair.id);
      const fm = fairMoney({
        fair,
        budget: budgets.filter(own),
        cost: costs.filter(own),
        invoice: invoices.filter(own), // só as do fairId da feira, como a ficha (§10.3)
      });
      const porRubrica = Object.fromEntries(RUBRICS.map((r) => [r.label, 0]));
      let outras = 0;
      for (const r of fm.rubricas) {
        if (r.rubrica === OTHER) outras = r.comprometido;
        else porRubrica[r.rubrica] = r.comprometido;
      }
      const T = fm.totais;
      return {
        fair,
        porRubrica,
        outras,
        total: T.comprometido,
        orcamentado: T.orcamentado,
        saldo: T.saldo,
        faturado: T.faturado,
      };
    });
}

export function openFairsCostComparisonModal({
  fairs = [],
  budgets = [],
  costs = [],
  invoices = [],
  esc,
  euro,
  modal,
  toast,
}) {
  const rows = comparisonRows(fairs, { budgets, costs, invoices });
  const th = (t, left) => `<th style="padding:8px;text-align:${left ? 'left' : 'right'}">${t}</th>`;
  const cell = (n) =>
    `<td style="padding:8px;text-align:right;font-variant-numeric:tabular-nums">${n > 0 ? euro(n) : '<span class="muted">—</span>'}</td>`;
  const body = rows
    .map(
      (row) => `<tr style="border-bottom:1px solid #e2e8f0">
          <td style="padding:8px"><b>${esc(row.fair.name || 'Feira')}</b><br><small class="muted">${esc(row.fair.city || '')}</small></td>
          ${RUBRICS.map((r) => cell(row.porRubrica[r.label])).join('')}${cell(row.outras)}
          <td style="padding:8px;text-align:right;font-weight:700">${euro(row.orcamentado)}</td>
          <td style="padding:8px;text-align:right;font-weight:700">${euro(row.total)}</td>
          <td style="padding:8px;text-align:right;font-weight:800" class="${row.saldo < 0 ? 'bad' : 'good'}">${euro(row.saldo)}</td>
        </tr>`,
    )
    .join('');
  modal(`<div class="modal-head" style="background:#0f172a;color:#fff;border-bottom:none">
    <div>
      <h3 style="color:#fff">📊 Comparativo Multi-Feira & Rubricas (Quality Impact)</h3>
      <small style="color:#cbd5e1">Visão consolidada de Orçamentado vs. Gasto/Adjudicado por Feira e por rubrica</small>
    </div>
    <div style="display:flex;gap:8px">
      <button type="button" class="btn primary" id="cmpExportCsvBtn">📊 Exportar Excel (.csv)</button>
      <button class="btn" data-close>Fechar</button>
    </div>
  </div>
  <div style="padding:16px 20px;max-height:74vh;overflow:auto">
    <table class="table" style="width:100%;font-size:12px;border-collapse:collapse">
      <thead>
        <tr style="background:#f1f5f9;position:sticky;top:0">
          ${th('Feira', true)}${RUBRICS.map((r) => th(esc(r.short || r.label))).join('')}${th(OTHER)}
          ${th('Orçamento')}${th('Comprometido')}${th('Saldo')}
        </tr>
      </thead>
      <tbody>${body || '<tr><td colspan="13" class="empty">Sem feiras ativas para comparar.</td></tr>'}</tbody>
    </table>
  </div>`);

  const modalBox = document.querySelector('#modal .modal-box');
  if (modalBox) modalBox.style.width = 'min(1180px, 96vw)';
  const expBtn = document.getElementById('cmpExportCsvBtn');
  if (!expBtn) return;
  expBtn.onclick = () => {
    const headers = ['Feira', 'Cidade', ...RUBRICS.map((r) => r.label), OTHER];
    const lines = [
      csvLine([...headers, 'Orçamento Total (€)', 'Gasto/Adjudicado Total (€)', 'Saldo (€)']),
      ...rows.map((row) =>
        csvLine([
          row.fair.name || '',
          row.fair.city || '',
          ...RUBRICS.map((r) => fix(row.porRubrica[r.label])),
          fix(row.outras),
          fix(row.orcamentado),
          fix(row.total),
          fix(row.saldo),
        ]),
      ),
    ];
    downloadCsv(lines, `Comparativo_Feiras_Rubricas_${today()}.csv`);
    if (toast) toast('Comparativo Multi-Feira exportado para Excel (.csv)');
  };
}
