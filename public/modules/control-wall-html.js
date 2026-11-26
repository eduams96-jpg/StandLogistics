// HTML do mapa de Controlo para impressão / PDF (janela de impressão e «Guardar PDF» do Desktop).
// Todas as cores de texto têm contraste >= 7:1 e a letra nunca desce de 11px: foi isso (cinzentos #64748b/#94a3b8,
// letra de 9,5-10,5px e hairlines claras) que fazia o PDF parecer «fosco».
const WALL_CSS = `
      *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
      body{font:12.5px "Segoe UI",system-ui,Arial,sans-serif;color:#0f172a;margin:0;padding:22px 26px 46px;background:#fff;text-rendering:geometricPrecision;-webkit-font-smoothing:antialiased}
      .no-print{display:flex;justify-content:space-between;align-items:center;background:#0f172a;color:#fff;padding:10px 16px;border-radius:8px;margin-bottom:16px}
      .no-print button{background:#1d4ed8;color:#fff;border:0;padding:8px 16px;border-radius:6px;font-weight:700;cursor:pointer}
      .wall-head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #0f172a;padding-bottom:10px;margin-bottom:14px}
      .wall-head h1{margin:0 0 3px;font-size:22px;letter-spacing:-.01em;color:#020617}
      .wall-head p{margin:0;color:#334155;font-size:12.5px;font-weight:600}
      .wall-meta{text-align:right;font-size:12px}
      .ctrl-agenda-guide{display:none}
      .ctrl-board-group,.ctrl-table-card{border:1.5px solid #475569;border-radius:10px;overflow:hidden;margin-bottom:16px}
      .ctrl-board-banner{display:flex;justify-content:space-between;align-items:center;padding:9px 14px;background:#0f172a;color:#fff}
      .ctrl-board-banner h4{margin:0;font-size:15px;color:#fff}.ctrl-board-banner small{color:#e2e8f0;font-size:11.5px}
      .ctrl-board-counts{display:flex;gap:6px}
      .ctrl-board-banner,.wall-head{break-after:avoid}
      table{width:100%;border-collapse:collapse;font-size:12px}
      thead{display:table-header-group}tfoot{display:table-footer-group}tr{break-inside:avoid}
      th,td{border-bottom:1px solid #94a3b8;padding:7px 10px;text-align:left;vertical-align:middle}
      th{background:#e2e8f0;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#1e293b;font-weight:800}
      .num,.ctrl-amount-col{text-align:right;font-variant-numeric:tabular-nums}
      .ctrl-wk{display:inline-block;text-transform:uppercase;font-size:11px;font-weight:800;color:#334155;margin-right:5px}
      .ctrl-muted{color:#334155}
      .ctrl-kind-pill,.ctrl-op-pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;white-space:nowrap}
      .ctrl-kind-pill.passenger,.ctrl-op-pill.flight-out{background:#e0f2fe;color:#0c4a6e}
      .ctrl-op-pill.flight-ret{background:#ede9fe;color:#4c1d95}
      .ctrl-op-pill.car{background:#fef3c7;color:#78350f}
      .ctrl-kind-pill.truck,.ctrl-op-pill.truck-load{background:#dbeafe;color:#1e3a8a}
      .ctrl-op-pill.truck-unload{background:#dcfce7;color:#14532d}
      .ctrl-kind-pill.van,.ctrl-op-pill.van{background:#ccfbf1;color:#134e4a}
      .ctrl-plate-badge{font-family:monospace;font-weight:800;background:#0f172a;color:#fff;padding:1px 6px;border-radius:4px;font-size:11px}
      .ctrl-flight-badge{font-weight:800;background:#dbeafe;color:#1e3a8a;padding:1px 6px;border-radius:4px;font-size:11px}
      .ctrl-time-pill,.ctrl-route-chip,.ctrl-luggage-chip,.ctrl-checkin-pill{
        display:inline-block;margin:2px 4px 0 0;padding:2px 7px;border-radius:5px;
        background:#e2e8f0;font-size:11px;font-weight:700
      }
      .ctrl-quote-cell.is-adj{background:#dcfce7;color:#14532d;padding:4px 6px;border-radius:6px;border:1px solid #166534}
      .ctrl-row-notes{margin:4px 0 0;color:#1e293b;font-size:11.5px}
      .ctrl-pay-summary{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:14px}
      .ctrl-pay-summary>div{border:1px solid #64748b;border-radius:8px;padding:8px 12px;background:#f1f5f9}
      .ctrl-pay-summary span{display:block;font-size:11px;text-transform:uppercase;color:#334155;font-weight:700}
      .ctrl-pay-summary b{font-size:15px}
      .wall-head-compact{padding-bottom:6px;margin-bottom:10px;border-bottom-width:2px}
      .wall-head-compact h1{font-size:18px}
      .ctrl-pay-states{display:flex;gap:8px;margin:0 0 10px;font-size:12.5px;font-weight:700}
      .ctrl-pay-states>span{padding:3px 12px;border-radius:999px;background:#e2e8f0;color:#1e293b}
      .ctrl-pay-states b{font-size:13px}
      .ctrl-pay-states .ctrl-state-late{background:#ffe4e6;color:#881337}
      .ctrl-pay-states .ctrl-state-soon{background:#fef3c7;color:#78350f}
      .ctrl-due.imp-late{color:#9f1239}.ctrl-due.imp-soon{color:#78350f}
      .ctrl-overdue{background:#ffe4e6;color:#881337;padding:2px 6px;border-radius:999px;font-size:11px;font-weight:800;margin-left:6px}
      .wall-footer{
        position:fixed;left:26px;right:26px;bottom:10px;padding-top:6px;border-top:1px solid #475569;
        display:flex;justify-content:space-between;font-size:11px;font-weight:700;color:#1e293b;background:#fff
      }
`;

// Texto para content: do CSS (rodapé de página): sem aspas, barras nem '<' que fechem o <style>.
const cssText = (v) => String(v ?? '').replace(/[\\"<>\n\r]/g, ' ');

export function buildControlWallHtml({ title, barTitle, headHtml, contentHtml, tabLabel, printedAt, esc }) {
  const pageFont = `font:700 10px 'Segoe UI',Arial,sans-serif;color:#1e293b`;
  return `<!doctype html><html lang="pt"><head><meta charset="utf-8">
    <title>${title}</title>
    <style>${WALL_CSS}
      @media print{
        .no-print,.wall-footer{display:none!important}body{padding:0}
        .ctrl-board-group,.ctrl-table-card{border-radius:0;overflow:visible}
        @page{size:A4 landscape;margin:10mm 10mm 14mm}
        @page{@bottom-left{content:"Stand Logistics · Mapa Operacional (${cssText(tabLabel)}) · Impresso em ${cssText(printedAt)}";${pageFont}}
          @bottom-right{content:"Página " counter(page) " de " counter(pages);${pageFont}}}
      }
    </style></head><body>
    <div class="no-print"><b>🗺️ ${barTitle}</b><button type="button" id="pBtn">🖨️ Imprimir / Guardar PDF</button></div>
    ${headHtml}
    ${contentHtml}
    <footer class="wall-footer">
      <span>Stand Logistics · Mapa Operacional (${esc(tabLabel)})</span>
      <span>Impresso em ${printedAt}</span>
    </footer>
    </body></html>`;
}
