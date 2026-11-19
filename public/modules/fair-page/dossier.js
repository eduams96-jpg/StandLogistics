import { fairStatus } from '../fair-status/index.js';
import { dossierStatus } from '../fair-status-panel.js';
import { openFairDossierImpl } from '../fair-quality-impact.js';
import { __pl } from './pl.js';
export function createDossier(ctx, h) {
  const { esc, toast, fairBounds, fmtDate, accommodationRooms } = ctx;
  const fairData = (...args) => h.fairData(...args);
  const fairReadiness = (...args) => h.fairReadiness(...args);
  const openFairDetail = (...args) => h.openFairDetail(...args);
  async function openFairDossier(fid, targetWindow = null) {
    const d = await fairData(fid),
      r = { ...fairReadiness(d), ...dossierStatus(fairStatus(d)) };
    return openFairDossierImpl(d, r, ctx, targetWindow);
  }
  async function openFairMissionSheet(fid, targetWindow = null) {
    const d = await fairData(fid),
      f = d.fair,
      wm = new Map(d.workers.map((x) => [String(x.id), x])),
      team = d.fair_team.map((x) => ({ ...x, worker: wm.get(String(x.workerId)) })).filter((x) => x.worker),
      b = fairBounds(f);
    const fmtPhase = (value) => {
        if (!value) return '—';
        const text = fmtDate(value),
          m = String(value).match(/[T ](\d{2}:\d{2})/);
        return m ? `${text} · ${m[1]}` : text;
      },
      timeline = [
        ['Antecipação', f.anticipationStart, f.anticipationEnd],
        ['Montagem', f.buildStart, f.buildEnd],
        ['Feira / Evento', f.eventStart, f.eventEnd],
        ['Desmontagem', f.dismantleStart, f.dismantleEnd],
      ].filter(([, a, z]) => a || z);
    const isLeader = (x) => {
      const r = String(x.role || x.worker?.role || '').toLowerCase();
      return (
        r.includes('chefe') ||
        r.includes('responsável') ||
        r.includes('responsavel') ||
        r.includes('líder') ||
        r.includes('lider') ||
        r.includes('gestor') ||
        r.includes('coordenador')
      );
    };
    const leaders = team.filter(isLeader),
      others = team.filter((x) => !isLeader(x)),
      orderedTeam = [...leaders, ...others];
    const section = (title, body, badge = '') =>
      `<section class="sheet-sec"><h2>${title}${badge ? ` <span class="sec-badge">${badge}</span>` : ''}</h2>${body}</section>`;
    const table = (headers, rows) =>
      `<table class="sheet-table"><thead><tr>${headers.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead>
        <tbody>${
          rows.length
            ? rows.map((r) => `<tr>${r.map((v) => `<td>${v ?? '—'}</td>`).join('')}</tr>`).join('')
            : `<tr><td colspan="${headers.length}" class="muted-cell">Sem registos ` + `definidos.</td></tr>`
        }</tbody>
        </table>`;

    const html =
      `<!doctype html><html><head><meta charset="utf-8"><title>Ficha de Missão - ${esc(f.name || 'Feira')}</title><meta name="viewport"
      content="width=device-width,initial-scale=1"><style>body{font:13px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:#0f172a;background:#f8fafc;margin:0;` +
      `padding:0;line-height:1.45}.sheet-container{max-width:980px;margin:20px auto;background:#fff;padding:32px 36px;box-shadow:0 4px 20px rgba(0,0,0,.06);` +
      `border-radius:8px}.sheet-header{border-bottom:2px solid #0f172a;padding-bottom:16px;margin-bottom:20px}.sheet-brand{font-size:11px;font-weight:800;letter-spacing:.14em;` +
      `color:#475569;text-transform:uppercase}.sheet-title{font-size:30px;font-weight:800;color:#0f172a;margin:6px 0 4px}.sheet-subtitle{font-size:14px;color:#475569;margin:0 0 ` +
      `10px}.sheet-address{font-size:12px;color:#334155;margin:4px 0 0}.meta-strip{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px;background:#f1f5f9;padding:10px 14px;` +
      `border-radius:6px}.meta-strip div{flex:1 1 180px}.meta-strip small{display:block;font-size:10px;font-weight:700;text-transform:uppercase;color:#64748b}.meta-strip b{font-size:13px;` +
      `color:#0f172a}.timeline-strip{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}.phase-card{flex:1 1 180px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:8px ` +
      `12px}.phase-card b{display:block;font-size:11px;color:#334155;text-transform:uppercase}.phase-card span{font-size:12px;font-weight:600;color:#0f172a}.sheet-sec{margin:24px 0;` +
      `break-inside:avoid}.sheet-sec h2{font-size:14px;font-weight:700;color:#0f172a;border-bottom:1px solid #cbd5e1;padding-bottom:5px;margin:0 0 8px;text-transform:uppercase;` +
      `letter-spacing:.03em}.sec-badge{font-size:11px;color:#64748b;font-weight:400;text-transform:none}.sheet-table{width:100%;border-collapse:collapse;font-size:12px}.sheet-table th,` +
      `.sheet-table td{padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top}.sheet-table th{background:#f8fafc;font-weight:700;color:#475569;font-size:11px;` +
      `text-transform:uppercase}.leader-banner{background:#eff6ff;border:1px solid #bfdbfe;border-left:4px solid #2563eb;padding:10px 14px;border-radius:6px;margin-bottom:12px;` +
      `font-size:13px;color:#1e3a8a}.tag-lead{background:#dbeafe;color:#1d4ed8;font-size:10px;font-weight:700;padding:2px 6px;border-radius:4px;margin-left:6px;` +
      `text-transform:uppercase}.tel-link{color:#0284c7;text-decoration:none;font-weight:600;white-space:nowrap}.tel-link:hover{text-decoration:underline}.mail-link{color:#475569;` +
      `text-decoration:none}.mono{font-family:monospace;font-size:11px;color:#475569}.mono-badge{font-family:monospace;font-weight:700;background:#e2e8f0;padding:2px 6px;` +
      `border-radius:4px}.muted{color:#64748b;font-size:11px}.muted-cell{color:#94a3b8;font-style:italic}.safety-box{background:#fffbeb;border:1px solid #fde68a;border-radius:6px;` +
      `padding:12px 16px;margin-top:14px;display:grid;gap:8px}.safety-item{font-size:12px;color:#92400e}.safety-item b{display:block;margin-bottom:2px}.no-print-bar{display:flex;` +
      `justify-content:space-between;align-items:center;background:#1e293b;color:#fff;padding:10px 20px;border-radius:8px;margin-bottom:16px}.btn-print{background:#2563eb;color:#fff;` +
      `border:none;padding:8px 16px;border-radius:6px;font-weight:600;font-size:13px;cursor:pointer}.btn-print:hover{background:#1d4ed8}@media ` +
      `print{body{background:#fff}.no-print{display:none!important}.sheet-container{box-shadow:none;border-radius:0;padding:0;margin:0;max-width:100%}.sheet-sec{break-inside:avoid;` +
      `page-break-inside:avoid}@page{size:A4;margin:10mm 12mm}}</style></head><body>
      <div class="sheet-container"><div class="no-print no-print-bar"><div><b>Ficha de Missão & Deslocação</b> · Formato de impressão e telemóvel</div><div><button class="btn-print"
      id="missionWhatsApp" style="background:#16a34a;margin-right:8px">📲 WhatsApp</button><button class="btn-print" id="missionPrint">Imprimir / Guardar PDF</button></div></div>
<div class="sheet-header"><div class="sheet-brand">FICHA DE MISSÃO NO TERRENO</div><h1 class="sheet-title">${esc(f.name || 'Feira')}</h1>
  <p class="sheet-subtitle">${esc([f.venue, f.city, f.country].filter(Boolean).join(' · '))}</p>${f.address ? `<div class="sheet-address">📍 <b>Morada:</b> ${esc(f.address)}</div>` : ''}<div ` +
      `class="meta-strip">
  <div><small>Período de Missão</small><b>${fmtDate(b.start)} → ${fmtDate(b.end)}</b></div><div><small>Stands a Montar</small><b>${__pl(d.project.length, 'projeto', 'projetos')}</b></div>
  <div><small>Equipa no Terreno</small><b>${__pl(team.length, 'pessoa', 'pessoas')}</b></div><div>
  <small>Viagens / Alojamento</small><b>${__pl(d.travel.length, 'viagem', 'viagens')} · ${__pl(d.accommodation.length, 'estadia', 'estadias')}</b></div>
  </div>${
    timeline.length
      ? `<div class="timeline-strip">${timeline
          .map(
            ([name, start, end]) =>
              `<div class="phase-card"><b>${esc(name)}</b><span>${fmtPhase(start)}${
                end && end !== start ? ` ` + `→ ${fmtPhase(end)}` : ''
              }</span></div>`,
          )
          .join('')}</div>`
      : ''
  }</div>
${section(
  '1. Stands & Projetos a Montar',
  table(
    ['Projeto', 'Cliente', 'Pavilhão (Hall)', 'N.º Stand', 'Notas'],
    d.project.map((p) => [
      esc(p.projectName || p.name || 'Projeto'),
      esc(p.client || '—'),
      esc(p.hall || '—'),
      esc(p.stand || '—'),
      esc(p.notes || '—'),
    ]),
  ),
  `${__pl(d.project.length, 'stand', 'stands')}`,
)}
${section(
  '2. Equipa no Terreno & Contactos Rápidos',
  `${
    leaders.length
      ? `<div class="leader-banner">⭐ <b>Responsável no Terreno:</b> ${leaders
          .map(
            (l) =>
              `${esc(l.worker.name)} ` +
              `(${esc(l.role || l.worker.role || 'Chefe de Equipa')})${
                l.worker.phone
                  ? ` · 📞 <a href="tel:${esc(l.worker.phone)}" ` +
                    `class="tel-link">${esc(l.worker.phone)}</a>`
                  : ''
              }`,
          )
          .join(' | ')}</div>`
      : ''
  }${table(
    ['Nome', 'Função na Feira', 'Empresa', 'Telefone'],
    orderedTeam.map((x) => {
      const w = x.worker;
      return [
        `<b>${esc(w.name)}</b>${isLeader(x) ? ' <span class="tag-lead">Responsável</span>' : ''}`,
        esc(x.role || w.role || 'Montador'),
        esc(w.company || '—'),
        w.phone
          ? `<a href="tel:${esc(w.phone)}" class="tel-link">📞 ${esc(w.phone)}</a>`
          : '<span class="muted">Sem telefone</span>',
      ];
    }),
  )}`,
  `${__pl(team.length, 'elemento', 'elementos')}`,
)}
${section(
  '3. Logística de Viagem & Deslocação',
  `${table(
    ['Tipo', 'Data / Hora', 'Companhia / Voo', 'Origem → Destino', 'Passageiros'],
    d.travel.map((t) => [
      esc(t.type || 'Viagem'),
      `${fmtDate(t.date)}${t.time ? ` · ${esc(t.time)}` : ''}`,
      esc(t.company || '—') +
        (t.ticket || t.locator || t.flightNumber
          ? `<br><small class="mono">${esc([t.flightNumber, t.ticket, t.locator].filter(Boolean).join(' · '))}</small>`
          : ''),
      esc([t.origin, t.destination].filter(Boolean).join(' → ') || '—'),
      (t.workerIds || [t.workerId])
        .filter(Boolean)
        .map((id) => wm.get(String(id))?.name || id)
        .map(esc)
        .join(', '),
    ]),
  )}${
    d.truck.length
      ? `<div style="margin-top:14px"><b>Viaturas de Transporte / Camiões de Carga:</b>${table(
          ['Viatura / Camião', 'Matrícula', 'Condutor', 'Data / Hora Carga', 'Notas'],
          d.truck.map((tr) => [
            esc(tr.company || tr.type || 'Viatura'),
            `<span class="mono-badge">${esc(tr.plate || '—')}</span>`,
            esc(tr.driver || '—'),
            `${fmtDate(tr.date)}${tr.time ? ` · ${esc(tr.time)}` : ''}`,
            esc(tr.notes || '—'),
          ]),
        )}</div>`
      : ''
  }`,
  `${__pl(d.travel.length, 'registo', 'registos')}`,
)}
${
  (d.fair_transport_doc || []).length
    ? section(
        '3b. Guias de Transporte & Documentação de Acesso',
        table(
          ['Tipo Doc', 'Referência', 'Matrícula / Viatura', 'Condutor / Responsável', 'Validade', 'Notas'],
          d.fair_transport_doc.map((td) => [
            esc(td.docType || 'Documento'),
            `<b>${esc(td.ref || '—')}</b>`,
            esc(td.plate || '—'),
            esc(td.driver || '—'),
            [td.validFrom, td.validUntil].filter(Boolean).map(fmtDate).join(' → ') || '—',
            esc(td.notes || '—'),
          ]),
        ),
        `${__pl(d.fair_transport_doc.length, 'documento', 'documentos')}`,
      )
    : ''
}
${section(
  '4. Alojamento & Estadia',
  d.accommodation.length
    ? d.accommodation
        .map((a) => {
          const rooms = accommodationRooms(a);
          return `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:12px;margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;flex-wrap:wrap"><div>
            <b style="font-size:14px">${esc(a.hotel || 'Hotel')}</b>${a.address ? `<br><small style="color:#475569">📍 ${esc(a.address)}</small>` : ''}</div>
            <div>${a.phone ? `<a href="tel:${esc(a.phone)}" class="tel-link">📞 ${esc(a.phone)}</a>` : ''}</div></div><div style="margin-top:6px;font-size:12px">
            <b>Check-in:</b> ${fmtDate(a.checkin)} · <b>Check-out:</b> ${fmtDate(a.checkout)}${a.bookingRef ? ` · <b>Reserva:</b> <span class="mono">${esc(a.bookingRef)}</span>` : ''}</div>${
              rooms.length
                ? `<div style="margin-top:8px;padding-top:8px;border-top:1px dashed #cbd5e1;font-size:11px"><b>Distribuição de Quartos:</b>
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:6px;margin-top:4px">${rooms
                  .map(
                    (r) =>
                      `<div style="background:#fff;border:1px solid #e2e8f0;padding:6px;border-radius:4px"><b>${esc(r.label)} (${esc(r.type)}):</b><br>${
                        r.workerIds
                          .map((id) => wm.get(String(id))?.name || id)
                          .map(esc)
                          .join(', ') || '<span class="muted">Livre</span>'
                      }</div>`,
                  )
                  .join('')}</div></div>`
                : `<div style="margin-top:6px;font-size:11px;color:#475569"><b>Hóspedes:</b> ${(
                    a.workerIds || []
                  )
                    .map((id) => wm.get(String(id))?.name || id)
                    .map(esc)
                    .join(', ')}</div>`
            }</div>`;
        })
        .join('')
    : '<p class="muted">Sem alojamento configurado para esta Feira.</p>',
  `${__pl(d.accommodation.length, 'estadia', 'estadias')}`,
)}
${
  d.contact.length
    ? section(
        '5. Contactos Úteis & Apoio no Recinto',
        table(
          ['Nome / Entidade', 'Função / Papel', 'Telefone', 'Email'],
          d.contact.map((c) => [
            esc(c.name || '—') + (c.company ? `<br><small class="muted">${esc(c.company)}</small>` : ''),
            esc(c.role || '—'),
            c.phone ? `<a href="tel:${esc(c.phone)}" class="tel-link">📞 ${esc(c.phone)}</a>` : '—',
            c.email ? `<a href="mailto:${esc(c.email)}" class="mail-link">${esc(c.email)}</a>` : '—',
          ]),
        ),
        `${__pl(d.contact.length, 'contacto', 'contactos')}`,
      )
    : ''
}
${
  (d.fair_checklist || []).length
    ? section(
        '6. Checklist Operacional de Carga & Material',
        table(
          ['Fase', 'Categoria', 'Item / Equipamento', 'Qtd / Volumes', 'Estado'],
          d.fair_checklist.map((c) => [
            esc(c.stage || 'Geral'),
            esc(c.category || '—'),
            `<b>${esc(c.title || '—')}</b>${c.notes ? `<br><small class="muted">${esc(c.notes)}</small>` : ''}`,
            esc(c.quantity || '—'),
            c.checked
              ? '<span style="color:#16a34a;font-weight:700">☑ Conferido</span>'
              : '<span style="color:#64748b">☐ Pendente</span>',
          ]),
        ),
        `${d.fair_checklist.filter((x) => x.checked).length}/${__pl(d.fair_checklist.length, 'conferido', 'conferidos')}`,
      )
    : ''
}
<div class="safety-box"><div class="safety-item">
  <b>🦺 Equipamento de Proteção Individual (EPIs):</b><span>É obrigatório o uso permanente de calçado de segurança com biqueira de aço e colete de alta visibilidade durante todas as ` +
      `fases de montagem e desmontagem.</span>
  </div><div class="safety-item">
  <b>🚛 Acessos e Carga / Descarga:</b><span>Respeitar rigorosamente as janelas horárias autorizadas pela feira para entrada e circulação de viaturas no pavilhão. Nunca deixar ferramentas e ` +
      `materiais valiosos sem vigilância.</span>
  </div><div class="safety-item">
  <b>⚠️ Imprevistos e Emergências:</b><span>Qualquer anomalia estrutural, atraso de material ou incidente com a equipa deve ser imediatamente comunicado ao Chefe de Equipa no terreno.</span>
  </div></div>
<div style="margin-top:20px;text-align:right;font-size:11px;color:#94a3b8">Documento operacional gerado em ${new Date().toLocaleString('pt-PT')} · Stand Logistics Desktop</div>
</div></body></html>`;

    const w = targetWindow || window.open('about:blank', '_blank');
    if (!w) return toast('Não foi possível abrir a ficha de missão.');
    w.document.open();
    w.document.write(html);
    w.document.close();
    const printButton = w.document.getElementById('missionPrint');
    if (printButton) printButton.onclick = () => w.print();
    const waButton = w.document.getElementById('missionWhatsApp');
    if (waButton)
      waButton.onclick = async () => {
        const m = await import('../qr-share.js');
        const text = m.formatMissionWhatsAppText({
          fair: f,
          projects: d.project,
          team: d.fair_team,
          workers: d.workers,
          stays: d.accommodation,
          trucks: d.truck,
          contacts: d.contact,
        });
        w.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(text), '_blank');
      };
    try {
      w.focus();
    } catch {}
  }
  async function duplicateFair(fid) {
    // Clona fair_checklist, api('/records/fair_transport_doc', project, budget, fair_team, truck e accommodation
    const m = await import('../fair-clone.js');
    return m.openFairCloneModal(fid, fairData, { ...ctx, openFairDetail });
  }
  return { openFairDossier, openFairMissionSheet, duplicateFair };
}
