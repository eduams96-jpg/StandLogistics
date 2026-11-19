// Stand Logistics — Folha A4 de Horas & Assinaturas de Subcontratados (documento imprimível).
// O estilo em linha fica aqui de propósito: o documento abre numa janela à parte, sem a folha de estilos da app.

export function formatSubcontractorTimesheetSheet({ model, venue = '', fallbackDays = [], esc, fmtDate }) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Mapa de Horas de Subcontratados - ${esc(model.fairName)}</title><style>
          body{font:12.5px "Segoe UI",Arial,sans-serif;color:#0f172a;margin:0;padding:20px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
          .head{border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:flex-end}
          h1{font-size:20px;margin:4px 0}
          .comp-box{border:1px solid #94a3b8;border-radius:6px;padding:12px;margin-bottom:16px;break-inside:avoid}
          table{width:100%;border-collapse:collapse;font-size:12px;margin-top:8px}
          th,td{border:1px solid #1e293b;padding:8px;text-align:left}
          th{background:#e2e8f0;text-transform:uppercase;font-size:10.5px}
          .sign-cell{height:30px;min-width:140px}
          .sig-footer{display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:18px;padding-top:10px}
          .sig-line{border-top:1px solid #0f172a;padding-top:6px;margin-top:28px;font-size:11px;text-align:center}
          .no-print{margin-bottom:14px;text-align:right}
          .btn{background:#2563eb;color:#fff;border:none;padding:8px 16px;border-radius:6px;cursor:pointer;font-weight:600}
          @media print{.no-print{display:none}@page{size:A4;margin:10mm}}
        </style></head><body>
          <div class="no-print"><button class="btn" onclick="window.print()">🖨️ Imprimir Folha de Horas & Assinaturas / Guardar PDF</button></div>
          <div class="head">
            <div><small
              style="font-weight:700;color:#334155;letter-spacing:.04em">MAPA DE HORAS DE SUBCONTRATADOS · FOLHA DE OBRA E ASSINATURAS</small>
              <h1>${esc(model.fairName)}</h1>
              <div>${esc([venue, model.city, model.country].filter(Boolean).join(' · '))}</div></div>
            <div style="text-align:right"><b>Folha de Controlo do Responsável no Local</b><br><small>Emitido em ${new Date().toLocaleDateString('pt-PT')}</small></div>
          </div>
          ${model.companies
            .flatMap((c) =>
              c.workers.map((wk) => {
                const daysList = wk.entries.length
                  ? wk.entries.map((e) => ({ date: e.date, hours: e.hours, extra: e.extraHours }))
                  : fallbackDays.map((dt) => ({ date: dt, hours: '', extra: '' }));
                return `
              <div class="comp-box">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <div><b style="font-size:13.5px">Subcontratado: ${esc(wk.name)}</b> · <span style="color:#334155">Função: ${esc(wk.role)}</span></div>
                  <div><b>Empresa: ${esc(c.company)}</b></div>
                </div>
                <table>
                  <thead>
                    <tr>
                      <th style="width:95px">Data / Dia</th>
                      <th style="width:75px">Hora Entrada</th>
                      <th style="width:75px">Hora Saída</th>
                      <th style="width:65px">Almoço</th>
                      <th style="width:75px">Total Horas</th>
                      <th style="width:75px">Horas Extra</th>
                      <th>Assinatura do Trabalhador (Subcontratado)</th>
                      <th style="width:95px">Rubrica Resp.</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${daysList
                      .map(
                        (dy) => `
                      <tr>
                        <td><b>${fmtDate(dy.date)}</b></td>
                        <td></td>
                        <td></td>
                        <td></td>
                        <td></td>
                        <td></td>
                        <td class="sign-cell"></td>
                        <td></td>
                      </tr>
                    `,
                      )
                      .join('')}
                  </tbody>
                </table>
                <div class="sig-footer">
                  <div class="sig-line"><b>Assinatura do Trabalhador Subcontratado</b><br><small>${esc(wk.name)} (${esc(c.company)})</small></div>
                  <div class="sig-line"><b>Assinatura do Responsável no Local</b><br><small>Conferência de Horas em Obra</small></div>
                </div>
              </div>
            `;
              }),
            )
            .join('')}
        </body></html>`;
}
