// Exportação do dinheiro de uma feira (CSV e impressão da ficha) e Comparativo Multi-Feira.
// Tudo lê fairMoney → os mesmos totais da ficha (inclui "Outras despesas" e Faturado). Spec 2a §3 e §10.7.
import { fairMoney } from './fair-money.js';
import { activeRubrics, OTHER, rubricOf } from './rubrics.js';
import { localDay } from '../fair-status/text.js';
import { formatMoney } from './currency.js';

const num = (v) => Number(v) || 0;
const fix = (n) => num(n).toFixed(2);
const escCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
const csvLine = (cells) => cells.map(escCsv).join(';');
const escHtml = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m],
  );
const fmtEur = (n) => formatMoney(num(n));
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
  // Impressão ordenada por Grupo (alfabética) para as alíneas do mesmo grupo ficarem juntas.
  capaRows = [...capaRows].sort((a, b) => String(a.group || '').localeCompare(String(b.group || ''), 'pt'));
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
      const rubrics = activeRubrics();
      const porRubrica = Object.fromEntries(rubrics.map((r) => [r.label, 0]));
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
  const rubrics = activeRubrics();
  const rows = comparisonRows(fairs, { budgets, costs, invoices });
  const totBudget = rows.reduce((s, r) => s + r.orcamentado, 0);
  const totSpent = rows.reduce((s, r) => s + r.total, 0);
  const totSaldo = totBudget - totSpent;
  const totPct = totBudget > 0 ? Math.round((totSpent / totBudget) * 100) : 0;
  const overCount = rows.filter((r) => r.orcamentado > 0 && r.saldo < 0).length;
  const th = (t, { left = false, sep = false, summary = false } = {}) =>
    `<th style="padding:10px;text-align:${left ? 'left' : 'right'};white-space:nowrap;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:${
      summary ? '#0f172a' : '#475569'
    };background:${summary ? '#e2e8f0' : '#f1f5f9'};${
      left ? 'position:sticky;left:0;z-index:2;border-right:2px solid #cbd5e1;' : ''
    }${sep ? 'border-left:2px solid #94a3b8;' : ''}">${t}</th>`;
  const cell = (n) =>
    `<td style="padding:9px 10px;text-align:right;font-variant-numeric:tabular-nums;color:${
      n > 0 ? '#1e293b' : '#94a3b8'
    }">${n > 0 ? euro(n) : '—'}</td>`;
  const saldoPill = (n) => {
    const neg = n < 0;
    return `<span style="display:inline-block;padding:3px 8px;border-radius:999px;font-weight:800;font-size:11.5px;background:${
      neg ? '#fef2f2' : '#ecfdf5'
    };color:${neg ? '#b91c1c' : '#15803d'};border:1px solid ${neg ? '#fecaca' : '#bbf7d0'}">${euro(n)}</span>`;
  };
  const pctCell = (pct, hasBudget) => {
    if (!hasBudget) return '<td style="padding:9px 10px;text-align:right;color:#94a3b8">—</td>';
    const col = pct > 100 ? '#dc2626' : pct > 85 ? '#d97706' : '#2563eb';
    const txtCol = pct > 100 ? '#b91c1c' : pct > 85 ? '#b45309' : '#334155';
    return `<td style="padding:8px 10px;text-align:right;min-width:86px">
      <div style="font-weight:800;color:${txtCol};font-variant-numeric:tabular-nums">${pct}%</div>
      <div style="width:62px;height:5px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin:3px 0 0 auto">
        <i style="display:block;height:100%;width:${Math.min(100, Math.max(0, pct))}%;background:${col}"></i>
      </div>
    </td>`;
  };
  const renderRows = (list) => {
    const body = list
      .map((row, idx) => {
        const pct = row.orcamentado > 0 ? Math.round((row.total / row.orcamentado) * 100) : 0;
        const rowBg = row.saldo < 0 ? '#fffafa' : idx % 2 === 1 ? '#f8fafc' : '#ffffff';
        const sumBg = row.saldo < 0 ? '#fef2f2' : idx % 2 === 1 ? '#f1f5f9' : '#f8fafc';
        return `<tr style="border-bottom:1px solid #e2e8f0;background:${rowBg}">
          <td style="padding:9px 10px;position:sticky;left:0;background:${rowBg};border-right:2px solid #e2e8f0;min-width:185px">
            <b style="color:#0f172a;font-size:12.5px">${esc(row.fair.name || 'Feira')}</b><br><small class="muted">${esc(
              [row.fair.city, row.fair.country].filter(Boolean).join(' · '),
            )}</small>
          </td>
          ${rubrics.map((r) => cell(row.porRubrica[r.label])).join('')}${cell(row.outras)}
          <td style="padding:9px 10px;text-align:right;font-weight:700;font-variant-numeric:tabular-nums;border-left:2px solid #cbd5e1;background:${sumBg}">${euro(row.orcamentado)}</td>
          <td style="padding:9px 10px;text-align:right;font-weight:700;font-variant-numeric:tabular-nums;background:${sumBg}">${euro(row.total)}</td>
          ${pctCell(pct, row.orcamentado > 0)}
          <td style="padding:9px 10px;text-align:right;font-variant-numeric:tabular-nums;background:${sumBg}" class="${row.saldo < 0 ? 'bad' : 'good'}">${saldoPill(row.saldo)}</td>
        </tr>`;
      })
      .join('');
    const sumRub = rubrics.map((r) => cell(list.reduce((s, x) => s + Number(x.porRubrica[r.label] || 0), 0)));
    const sumOut = list.reduce((s, x) => s + Number(x.outras || 0), 0);
    const sumBud = list.reduce((s, x) => s + Number(x.orcamentado || 0), 0);
    const sumTot = list.reduce((s, x) => s + Number(x.total || 0), 0);
    const sumSal = sumBud - sumTot;
    const sumPct = sumBud > 0 ? Math.round((sumTot / sumBud) * 100) : 0;
    const foot = list.length
      ? `<tr style="background:#f1f5f9;border-top:2px solid #64748b;font-weight:800">
          <td style="padding:10px;position:sticky;left:0;background:#f1f5f9;border-right:2px solid #cbd5e1;color:#0f172a">TOTAL (${list.length} feiras)</td>
          ${sumRub.join('')}${cell(sumOut)}
          <td style="padding:10px;text-align:right;border-left:2px solid #94a3b8;background:#e2e8f0">${euro(sumBud)}</td>
          <td style="padding:10px;text-align:right;background:#e2e8f0">${euro(sumTot)}</td>
          <td style="padding:10px;text-align:right;background:#e2e8f0">${sumBud > 0 ? sumPct + '%' : '—'}</td>
          <td style="padding:10px;text-align:right;background:#e2e8f0" class="${sumSal < 0 ? 'bad' : 'good'}">${saldoPill(sumSal)}</td>
        </tr>`
      : '';
    return { body, foot };
  };
  const initial = renderRows(rows);
  modal(`<div class="modal-head" style="background:linear-gradient(135deg,#0f172a,#1e293b);color:#fff;border-bottom:none;padding:16px 20px">
    <div>
      <h3 style="color:#fff;margin:0">📊 Comparativo Multi-Feira & Rubricas</h3>
      <small style="color:#cbd5e1">Matriz comparativa de Orçamento, Gasto/Adjudicado e Saldo por Feira e Rubrica Oficial</small>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button type="button" class="btn" id="cmpPrintBtn">🖨️ Imprimir</button>
      <button type="button" class="btn primary" id="cmpExportCsvBtn">📊 Exportar Excel (.csv)</button>
      <button class="btn" data-close>Fechar</button>
    </div>
  </div>
  <div style="padding:16px 20px;max-height:80vh;overflow:auto;background:#f8fafc">
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:10px;margin-bottom:14px">
      <div class="kpi" style="background:#fff;border-top:3px solid #2563eb"><span>Feiras comparadas</span><b>${rows.length}</b></div>
      <div class="kpi" style="background:#fff;border-top:3px solid #0284c7"><span>Orçamento Global</span><b>${euro(totBudget)}</b></div>
      <div class="kpi" style="background:#fff;border-top:3px solid #7c3aed"><span>Comprometido Global</span><b>${euro(totSpent)}</b></div>
      <div class="kpi" style="background:#fff;border-top:3px solid #d97706"><span>Execução Média</span><b>${totBudget > 0 ? totPct + '%' : '—'}</b></div>
      <div class="kpi" style="background:#fff;border-top:3px solid ${totSaldo < 0 ? '#dc2626' : '#16a34a'}">
        <span>Saldo Global (${overCount} em derrapagem)</span>
        <b class="${totSaldo < 0 ? 'bad' : 'good'}">${euro(totSaldo)}</b>
      </div>
    </div>
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px;background:#fff;padding:10px 12px;border:1px solid #e2e8f0;border-radius:10px">
      <input id="cmpQ" placeholder="Pesquisar Feira ou cidade..." style="flex:1 1 240px;min-width:180px">
      <div style="display:flex;gap:6px;flex-wrap:wrap" id="cmpStateGroup">
        <button type="button" class="btn compact primary" data-cmp-state="all">Todas (${rows.length})</button>
        <button type="button" class="btn compact" data-cmp-state="over">⚠️ Em derrapagem (${overCount})</button>
        <button type="button" class="btn compact" data-cmp-state="ok">✓ Dentro do orçamento (${rows.length - overCount})</button>
      </div>
    </div>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;overflow:auto;box-shadow:0 2px 8px rgba(15,23,42,.04)">
      <table class="table" style="width:100%;font-size:12px;border-collapse:collapse;margin:0">
        <thead>
          <tr style="position:sticky;top:0;z-index:3;border-bottom:2px solid #cbd5e1">
            ${th('Feira', { left: true })}${rubrics.map((r) => th(esc(r.short || r.label))).join('')}${th(OTHER)}
            ${th('Orçamento', { sep: true, summary: true })}${th('Comprometido', { summary: true })}${th('% Uso', { summary: true })}${th('Saldo', { summary: true })}
          </tr>
        </thead>
        <tbody id="cmpTbody">${initial.body || '<tr><td colspan="14" class="empty">Sem feiras ativas para comparar.</td></tr>'}</tbody>
        <tfoot id="cmpTfoot">${initial.foot}</tfoot>
      </table>
    </div>
  </div>`);

  const modalBox = document.querySelector('#modal .modal-box');
  if (modalBox) modalBox.style.width = 'min(1260px, 96vw)';
  let cmpState = 'all';
  let visibleRows = rows;
  const paintCmp = () => {
    const q = (document.getElementById('cmpQ')?.value || '').trim().toLowerCase();
    visibleRows = rows.filter((r) => {
      const over = r.orcamentado > 0 && r.saldo < 0;
      if (cmpState === 'over' && !over) return false;
      if (cmpState === 'ok' && over) return false;
      if (!q) return true;
      return `${r.fair.name || ''} ${r.fair.city || ''}`.toLowerCase().includes(q);
    });
    const out = renderRows(visibleRows);
    const tb = document.getElementById('cmpTbody');
    const tf = document.getElementById('cmpTfoot');
    if (tb)
      tb.innerHTML = out.body || '<tr><td colspan="14" class="empty">Sem feiras com este filtro.</td></tr>';
    if (tf) tf.innerHTML = out.foot;
  };
  const qEl = document.getElementById('cmpQ');
  if (qEl) qEl.oninput = paintCmp;
  document.querySelectorAll('[data-cmp-state]').forEach((b) => {
    b.onclick = () => {
      cmpState = b.dataset.cmpState || 'all';
      document.querySelectorAll('[data-cmp-state]').forEach((x) => {
        x.classList.toggle('primary', x === b);
      });
      paintCmp();
    };
  });
  const printBtn = document.getElementById('cmpPrintBtn');
  if (printBtn) {
    printBtn.onclick = () => {
      const out = renderRows(visibleRows);
      const printDate = new Date().toLocaleDateString('pt-PT');
      const html = `<!doctype html><html lang="pt"><head><meta charset="utf-8"><title>Comparativo Multi-Feira</title><style>
        body{font-family:system-ui,Segoe UI,Arial,sans-serif;padding:20px;color:#0f172a;font-size:11.5px}
        .head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px}
        h2{margin:0 0 3px;font-size:18px}p{margin:0;color:#475569}
        table{width:100%;border-collapse:collapse;font-size:10.5px}th,td{border:1px solid #cbd5e1;padding:6px 8px}
        th{background:#f1f5f9;text-align:right}th:first-child{text-align:left}.bad{color:#b91c1c}.good{color:#15803d}
        .foot-note{margin-top:14px;padding-top:8px;border-top:1px solid #cbd5e1;display:flex;justify-content:space-between;color:#64748b;font-size:10.5px}
        @media print{@page{size:A4 landscape;margin:10mm}tr,td,th,span{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
      </style></head><body><div class="head"><div><h2>📊 Comparativo Multi-Feira & Rubricas</h2>
      <p>${visibleRows.length} feiras comparadas · Orçamento Global: ${euro(totBudget)} · Comprometido: ${euro(totSpent)}</p></div>
      <div><b>Stand Logistics</b> · Impresso em ${printDate}</div></div>
      <table><thead><tr>
        ${th('Feira', { left: true })}${rubrics.map((r) => th(esc(r.short || r.label))).join('')}${th(OTHER)}
        ${th('Orçamento', { sep: true, summary: true })}${th('Comprometido', { summary: true })}
        ${th('% Uso', { summary: true })}${th('Saldo', { summary: true })}
      </tr></thead>
      <tbody>${out.body}</tbody><tfoot>${out.foot}</tfoot></table>
      <div class="foot-note"><span>Stand Logistics · Relatório Financeiro Multi-Feira</span><span>Impresso em ${printDate}</span></div></body></html>`;
      openPrintableHtmlWindow(html, toast);
    };
  }
  const expBtn = document.getElementById('cmpExportCsvBtn');
  if (!expBtn) return;
  expBtn.onclick = () => {
    const headers = ['Feira', 'Cidade', ...rubrics.map((r) => r.label), OTHER];
    const lines = [
      csvLine([...headers, 'Orçamento Total (€)', 'Gasto/Adjudicado Total (€)', 'Saldo (€)']),
      ...visibleRows.map((row) =>
        csvLine([
          row.fair.name || '',
          row.fair.city || '',
          ...rubrics.map((r) => fix(row.porRubrica[r.label])),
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
