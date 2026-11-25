import { fmtDate, euro } from './api.js';
import { csvText } from './csv.js';
import { active } from '../../../public/modules/fair-status/text.js';
import { taskState } from '../../../public/modules/task-fields.js';

function esc(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function downloadBlob(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slugify(s) {
  return (
    String(s || 'feira')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'feira'
  );
}

export function buildWhatsappBriefing(ws, computed) {
  const f = ws?.fair || {};
  const projects = active(ws?.project);
  const trucks = active(ws?.truck);
  const hotels = active(ws?.accommodation);
  const people = computed?.people?.pessoas || [];

  const lines = [
    `*${f.name || 'Feira'}*`,
    [f.venue, f.city, f.country].filter(Boolean).join(' · '),
    '',
    `*Datas*`,
    `• Montagem: ${fmtDate(f.buildStart)} → ${fmtDate(f.buildEnd || f.buildStart)}`,
    `• Evento: ${fmtDate(f.eventStart)} → ${fmtDate(f.eventEnd)}`,
    `• Desmontagem: ${fmtDate(f.dismantleStart || f.eventEnd)} → ${fmtDate(f.dismantleEnd || f.dismantleStart)}`,
  ];

  if (projects.length) {
    lines.push('', `*Stands (${projects.length})*`);
    for (const p of projects) {
      const loc = [p.hall, p.stand].filter(Boolean).join(' · ');
      lines.push(`• ${p.projectName || p.name}${loc ? ` (${loc})` : ''}`);
    }
  }

  if (people.length) {
    lines.push('', `*Equipa (${people.length})*`);
    for (const p of people) {
      lines.push(`• ${p.nome}${p.funcao ? ` — ${p.funcao}` : ''} [Passe: ${p.passe || 'Por pedir'}]`);
    }
  }

  if (trucks.length) {
    lines.push('', `*Transportes (${trucks.length})*`);
    for (const t of trucks) {
      const dir = t.direction || (t.leg === 'volta' ? 'Volta' : 'Ida');
      lines.push(
        `• ${dir}: ${t.carrier || t.supplierName || 'Transportadora'}${t.plate ? ` (${t.plate})` : ''} · ${fmtDate(t.loadingDate)} → ${fmtDate(t.arrivalDate)}`,
      );
    }
  }

  if (hotels.length) {
    lines.push('', `*Alojamento*`);
    for (const h of hotels) {
      lines.push(`• ${h.name || h.hotel} (${fmtDate(h.checkIn ?? h.checkin)} → ${fmtDate(h.checkOut ?? h.checkout)})`);
    }
  }

  return lines.filter((l) => l !== undefined).join('\n');
}

export function exportCostsCsv(fair, money) {
  const rows = [['Rubrica', 'Orçamentado (€)', 'Adjudicado (€)', 'Gasto (€)', 'Saldo (€)']];
  for (const r of money?.rubricas || []) {
    rows.push([
      csvText(r.rubrica),
      Number(r.orcamentado || 0).toFixed(2).replace('.', ','),
      Number(r.adjudicado || 0).toFixed(2).replace('.', ','),
      Number(r.gasto || 0).toFixed(2).replace('.', ','),
      Number(r.saldo || 0).toFixed(2).replace('.', ','),
    ]);
  }
  const t = money?.totais || {};
  rows.push([
    'TOTAL',
    Number(t.orcamentado || 0).toFixed(2).replace('.', ','),
    Number(t.adjudicado || 0).toFixed(2).replace('.', ','),
    Number(t.gasto || 0).toFixed(2).replace('.', ','),
    Number(t.saldo || 0).toFixed(2).replace('.', ','),
  ]);

  const csv = '\uFEFF' + rows.map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(';')).join('\r\n');
  downloadBlob(`custos-${slugify(fair?.name)}.csv`, csv, 'text/csv;charset=utf-8');
}

export function exportOfflineBriefcaseHtml(ws, computed) {
  const f = ws?.fair || {};
  const projects = active(ws?.project);
  const people = computed?.people?.pessoas || [];
  const trucks = active(ws?.truck);
  const travels = active(ws?.travel);
  const hotels = active(ws?.accommodation);
  const tasks = active(ws?.task);

  const html = `<!doctype html>
<html lang="pt">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Mala Offline — ${esc(f.name)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif; margin: 0; background: #f4f4f5; color: #18181b; }
  .wrap { max-width: 900px; margin: 24px auto; background: #fff; border: 1px solid #e4e4e7; border-radius: 10px; overflow: hidden; }
  header { padding: 20px 24px; border-bottom: 1px solid #e4e4e7; display: flex; justify-content: space-between; align-items: center; gap: 16px; }
  h1 { margin: 0; font-size: 20px; }
  .sub { color: #71717a; font-size: 13px; margin-top: 4px; }
  section { padding: 18px 24px; border-bottom: 1px solid #f4f4f5; }
  h2 { margin: 0 0 10px; font-size: 13px; text-transform: uppercase; letter-spacing: .04em; color: #71717a; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 7px 8px; border-bottom: 1px solid #f4f4f5; }
  th { color: #71717a; font-weight: 500; font-size: 11.5px; }
  .travel-entry { margin-bottom: 4px; font-size: 13px; }
  .task-entry { display: block; font-size: 13px; margin: 4px 0; }
  .btn { border: 1px solid #d4d4d8; background: #fff; border-radius: 6px; padding: 6px 12px; font-size: 12px; cursor: pointer; }
  @media print { body { background: #fff; } .wrap { border: none; margin: 0; } .btn { display: none; } }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>${esc(f.name)}</h1>
      <div class="sub">${esc([f.venue, f.city, f.country].filter(Boolean).join(' · '))} · Montagem ${esc(fmtDate(f.buildStart))} · Evento ${esc(fmtDate(f.eventStart))} → ${esc(fmtDate(f.eventEnd))} · Desmontagem ${esc(fmtDate(f.dismantleEnd))}</div>
    </div>
    <button class="btn" onclick="window.print()">Imprimir / PDF</button>
  </header>

  <section>
    <h2>Projetos / Stands (${projects.length})</h2>
    ${projects.length ? `<table><thead><tr><th>Projeto</th><th>Cliente</th><th>Pavilhão / Stand</th><th>Estado</th></tr></thead><tbody>${projects.map((p) => `<tr><td><b>${esc(p.projectName || p.name)}</b></td><td>${esc(p.client || '—')}</td><td>${esc([p.hall, p.stand].filter(Boolean).join(' · ') || '—')}</td><td>${esc(p.status || p.state || 'Ativo')}</td></tr>`).join('')}</tbody></table>` : '<div class="sub">Sem projetos.</div>'}
  </section>

  <section>
    <h2>Equipa & Credenciação (${people.length})</h2>
    ${people.length ? `<table><thead><tr><th>Pessoa</th><th>Função</th><th>Passe</th><th>Hotel</th></tr></thead><tbody>${people.map((p) => `<tr><td><b>${esc(p.nome)}</b></td><td>${esc(p.funcao || '—')}</td><td>${esc(p.passe || 'Por pedir')}</td><td>${esc(p.alojamento?.hotel || '—')}</td></tr>`).join('')}</tbody></table>` : '<div class="sub">Sem equipa.</div>'}
  </section>

  <section>
    <h2>Transportes (${trucks.length})</h2>
    ${trucks.length ? `<table><thead><tr><th>Sentido</th><th>Transportadora</th><th>Matrícula</th><th>Datas</th><th>Estado</th></tr></thead><tbody>${trucks.map((t) => `<tr><td>${esc(t.direction || t.leg || 'Ida')}</td><td><b>${esc(t.carrier || t.supplierName || '—')}</b></td><td>${esc(t.plate || '—')}</td><td>${esc(fmtDate(t.loadingDate))} → ${esc(fmtDate(t.arrivalDate))}</td><td>${esc(t.status || '—')}</td></tr>`).join('')}</tbody></table>` : '<div class="sub">Sem camiões registados.</div>'}
  </section>

  <section>
    <h2>Viagens (${travels.length}) & Alojamento (${hotels.length})</h2>
    ${travels.map((t) => `<div class="travel-entry"><b>${esc(t.type || 'Viagem')}</b> · ${esc([t.origin, t.destination].filter(Boolean).join(' → '))} · ${esc(fmtDate(t.departureDate || t.date))} ${t.bookingRef ? `(${esc(t.bookingRef)})` : ''}</div>`).join('')}
    ${hotels.map((h) => `<div class="travel-entry"><b>${esc(h.name || h.hotel)}</b> · ${esc(fmtDate(h.checkIn ?? h.checkin))} → ${esc(fmtDate(h.checkOut ?? h.checkout))} (${esc(h.status || '—')})</div>`).join('')}
    ${!travels.length && !hotels.length ? '<div class="sub">Sem viagens nem alojamento.</div>' : ''}
  </section>

  <section>
    <h2>Tarefas (${tasks.length})</h2>
    ${tasks.length ? tasks.map((t) => `<label class="task-entry"><input type="checkbox" ${taskState(t) === 'Concluído' ? 'checked' : ''} /> ${esc(t.title || t.name)}</label>`).join('') : '<div class="sub">Sem tarefas.</div>'}
  </section>
</div>
</body>
</html>`;

  downloadBlob(`mala-digital-${slugify(f.name)}.html`, html, 'text/html;charset=utf-8');
}
