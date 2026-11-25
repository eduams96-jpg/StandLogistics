import { fmtDate } from './api.js';
import { csvText } from './csv.js';
import { active } from '../../../public/modules/fair-status/text.js';

function esc(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function openTruckManifestPrint(fair, truck, allProjects = []) {
  const projects = active(allProjects);
  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) return;
  const html = `<!doctype html>
<html lang="pt">
<head>
<meta charset="utf-8" />
<title>Manifesto de Carga — ${esc(fair?.name)} (${esc(truck?.plate || truck?.carrier)})</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif; color: #18181b; margin: 28px; }
  h1 { margin: 0; font-size: 20px; }
  .sub { color: #71717a; font-size: 13px; margin-top: 4px; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 18px 0; padding: 14px; border: 1px solid #d4d4d8; border-radius: 8px; }
  .lbl { font-size: 11px; text-transform: uppercase; color: #71717a; letter-spacing: .04em; }
  .val { font-size: 14px; font-weight: 600; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 13px; }
  th, td { border: 1px solid #d4d4d8; padding: 8px 10px; text-align: left; }
  th { background: #f4f4f5; font-size: 11.5px; text-transform: uppercase; color: #52525b; }
  .sigs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 48px; }
  .sig { border-top: 1px solid #18181b; padding-top: 6px; font-size: 12px; color: #52525b; }
  .heading { display: flex; justify-content: space-between; align-items: flex-start; }
  .print-btn { padding: 7px 14px; border: 1px solid #18181b; background: #18181b; color: #fff; border-radius: 6px; cursor: pointer; }
  .stands-title { font-size: 13px; text-transform: uppercase; color: #52525b; margin-top: 20px; }
  .load { width: 90px; }
  .unload { width: 100px; }
  @media print { button { display: none; } }
</style>
</head>
<body>
  <div class="heading">
    <div>
      <h1>Manifesto de Carga / Packing List</h1>
      <div class="sub">${esc(fair?.name)} · ${esc([fair?.venue, fair?.city, fair?.country].filter(Boolean).join(' · '))}</div>
    </div>
    <button type="button" class="print-btn">Imprimir A4</button>
  </div>

  <div class="grid">
    <div><div class="lbl">Transportadora</div><div class="val">${esc(truck?.carrier || truck?.supplierName || '—')}</div></div>
    <div><div class="lbl">Matrícula</div><div class="val">${esc(truck?.plate || 'Por definir')}</div></div>
    <div><div class="lbl">Sentido</div><div class="val">${esc(truck?.direction || (truck?.leg === 'volta' ? 'Volta (Importação)' : 'Ida (Exportação)'))}</div></div>
    <div><div class="lbl">Data de Carga</div><div class="val">${esc(fmtDate(truck?.loadingDate))}</div></div>
    <div><div class="lbl">Data de Descarga</div><div class="val">${esc(fmtDate(truck?.arrivalDate))}</div></div>
    <div><div class="lbl">Estado</div><div class="val">${esc(truck?.status || 'Confirmado')}</div></div>
  </div>

  <h2 class="stands-title">Stands de Destino (${projects.length})</h2>
  <table>
    <thead><tr><th>Stand / Projeto</th><th>Cliente</th><th>Pavilhão / Localização</th><th class="load">Carga OK</th><th class="unload">Descarga OK</th></tr></thead>
    <tbody>
      ${
        projects.length
          ? projects
              .map(
                (p) =>
                  `<tr><td><b>${esc(p.projectName || p.name)}</b></td><td>${esc(p.client || '—')}</td><td>${esc([p.hall, p.stand].filter(Boolean).join(' · ') || '—')}</td><td></td><td></td></tr>`,
              )
              .join('')
          : '<tr><td colspan="5">Sem stands associados.</td></tr>'
      }
    </tbody>
  </table>

  <div class="sigs">
    <div class="sig">Armazém / Expedição</div>
    <div class="sig">Motorista (${esc(truck?.plate || 'Matrícula')})</div>
    <div class="sig">Receção no Pavilhão</div>
  </div>
</body>
</html>`;
  win.document.write(html);
  win.document.close();
  win.document.querySelector('.print-btn')?.addEventListener('click', () => win.print());
}

export function exportAttendanceCsv(fair, attendance = []) {
  const rows = [['Colaborador', 'Data', 'Tipo', 'Horas Normais', 'Horas Extra', 'Notas']];
  for (const a of active(attendance)) {
    rows.push([
      csvText(a.workerName || '—'),
      fmtDate(a.date),
      csvText(a.type || a.status || 'Normal'),
      Number(a.normalHours ?? a.hours ?? 0).toFixed(1).replace('.', ','),
      Number(a.extraHours ?? 0).toFixed(1).replace('.', ','),
      csvText(a.notes),
    ]);
  }
  const csv = '\uFEFF' + rows.map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(';')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `horas-${String(fair?.name || 'feira').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
