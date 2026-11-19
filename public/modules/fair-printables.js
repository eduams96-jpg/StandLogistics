const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
// Stand Logistics — Rooming List (Hotel) & Manifesto de Carga / Packing List por Camião

const calcNights = (checkin, checkout) => {
  const s1 = String(checkin || '').slice(0, 10);
  const s2 = String(checkout || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s1) || !/^\d{4}-\d{2}-\d{2}$/.test(s2)) return 0;
  const d = Math.round((new Date(s2 + 'T12:00:00') - new Date(s1 + 'T12:00:00')) / 86400000);
  return d > 0 ? d : 0;
};

export function buildRoomingListModel({ fair = {}, stays = [], workers = [], team = [], stayId = '' } = {}) {
  const wm = new Map((workers || []).map((w) => [String(w.id), w]));
  const roleByWorker = new Map((team || []).map((t) => [String(t.workerId), t.role || '']));
  const filteredStays = (stays || []).filter(
    (s) => !s.archived && (!stayId || String(s.id) === String(stayId)),
  );

  const hotels = filteredStays.map((s) => {
    const rawRooms = Array.isArray(s.rooms) ? s.rooms : Array.isArray(s.roomRows) ? s.roomRows : [];
    const nights = calcNights(s.checkin, s.checkout);
    const assignedSet = new Set();

    const rooms = rawRooms.map((r, idx) => {
      const wids = Array.isArray(r.workerIds) ? r.workerIds.map(String) : [];
      const occupants = wids.map((wid) => {
        assignedSet.add(wid);
        const w = wm.get(wid) || {};
        return {
          id: wid,
          name: w.name || 'Trabalhador',
          role: roleByWorker.get(wid) || w.role || 'Montador',
          company: w.company || '',
          phone: w.phone || '',
          ccNumber: w.ccNumber || '',
          ccExpiry: w.ccExpiry || '',
          passportNumber: w.passportNumber || '',
          passportExpiry: w.passportExpiry || '',
          docLabel: w.passportNumber
            ? `Passaporte: ${w.passportNumber}`
            : w.ccNumber
              ? `CC: ${w.ccNumber}`
              : '—',
          checkin: r.dates?.[wid]?.checkin || s.checkin || '',
          checkout: r.dates?.[wid]?.checkout || s.checkout || '',
        };
      });
      const type = String(
        r.type || (occupants.length === 1 ? 'SINGLE' : occupants.length === 3 ? 'TRIPLE' : 'TWIN'),
      ).toUpperCase();
      return {
        id: r.id || `room_${idx + 1}`,
        label: r.label || `Quarto ${idx + 1}`,
        type,
        occupants,
      };
    });

    const allStayWorkerIds = [...new Set([...(s.workerIds || []).map(String), ...assignedSet])];
    const unassigned = allStayWorkerIds
      .filter((wid) => !assignedSet.has(wid))
      .map((wid) => {
        const w = wm.get(wid) || {};
        return {
          id: wid,
          name: w.name || 'Trabalhador',
          role: roleByWorker.get(wid) || w.role || 'Montador',
          docLabel: w.passportNumber
            ? `Passaporte: ${w.passportNumber}`
            : w.ccNumber
              ? `CC: ${w.ccNumber}`
              : '—',
        };
      });

    return {
      id: s.id,
      hotel: s.hotel || s.hotelName || 'Hotel',
      address: s.address || '',
      phone: s.phone || '',
      bookingRef: s.bookingRef || '',
      checkin: s.checkin || '',
      checkout: s.checkout || '',
      nights,
      rooms,
      unassigned,
      totalGuests: allStayWorkerIds.length,
      singleCount: rooms.filter((r) => r.type === 'SINGLE').length,
      twinCount: rooms.filter((r) => r.type === 'TWIN').length,
      tripleCount: rooms.filter((r) => r.type === 'TRIPLE').length,
    };
  });

  return {
    fairName: fair.name || 'Feira',
    city: fair.city || '',
    country: fair.country || '',
    venue: fair.venue || '',
    hotels,
    totalRooms: hotels.reduce((n, h) => n + h.rooms.length, 0),
    totalGuests: hotels.reduce((n, h) => n + h.totalGuests, 0),
  };
}

// Quadro da Rooming List no formato da folha Excel: uma linha por pessoa, hotel e quarto em células unidas
export function roomingExcelTableHtml(
  model = {},
  { esc = (v) => String(v ?? ''), fmtDate = (v) => v || '' } = {},
) {
  const td =
    'border:1px solid #475569;padding:7px 10px;text-align:center;vertical-align:middle;font-size:12px';
  const th =
    'border:1px solid #475569;padding:8px 10px;text-align:center;font-size:12px;font-weight:800;background:#f1f5f9';
  const rows = [];
  for (const h of model.hotels || []) {
    const rooms = h.rooms.length ? h.rooms : [];
    const span = rooms.reduce((n, r) => n + Math.max(1, r.occupants.length), 0) || 1;
    let firstOfHotel = true;
    for (const r of rooms) {
      const occ = r.occupants.length ? r.occupants : [null];
      occ.forEach((o, i) => {
        rows.push(
          `<tr><td
            style="${td};text-align:left">${o ? esc(o.name) : '<span style="color:#94a3b8">— livre —</span>'}</td>${
              firstOfHotel
                ? `<td
            rowspan="${span}" style="${td}"><b>${esc(h.hotel)}</b>${
              h.bookingRef
                ? `<br>
            <small>Reserva ${esc(h.bookingRef)}</small>`
                : ''
            }</td>`
                : ''
            }${
              i === 0
                ? `<td
            rowspan="${occ.length}" style="${td};font-weight:700">${esc(r.type)}</td>`
                : ''
            }<td
            style="${td}">${fmtDate(o?.checkin || h.checkin)}</td><td
            style="${td}">${fmtDate(o?.checkout || h.checkout)}</td></tr>`,
        );
        firstOfHotel = false;
      });
    }
  }
  return `<table
    style="border-collapse:collapse;width:100%;font-family:'Segoe UI',Arial,sans-serif;color:#0f172a;background:#fff">
    <thead><tr><th style="${th}">NAME</th><th style="${th}">HOTEL</th><th style="${th}">ROOM</th><th
    style="${th}">CHECK-IN</th><th style="${th}">CHECK-OUT</th></tr></thead><tbody>${
      rows.join('') ||
      `<tr>
    <td colspan="5" style="${td}">Ainda sem quartos distribuídos.</td></tr>`
    }</tbody></table>`;
}

// E-mail ao hotel com a Rooming List (quadro compacto para colar no Outlook) e a assinatura do utilizador
export function roomingEmailSubject(fair = {}, stay = null) {
  const ref = String(stay?.checkin || fair.buildStart || fair.eventStart || '').slice(0, 10),
    m = ref.match(/^(\d{4})-(\d{2})/);
  const months = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];
  return ['Rooming List', fair.name || 'Feira', m ? months[Number(m[2]) - 1] : '', m ? m[1] : '']
    .filter(Boolean)
    .join(' ');
}
export function roomingEmailHtml(
  model = {},
  { signature = '', signatureHtml = (x) => x, esc = (v) => String(v ?? ''), fmtDate = (v) => v || '' } = {},
) {
  const table = roomingExcelTableHtml(model, { esc, fmtDate })
    .replace('width:100%', 'width:auto')
    .split('padding:7px 10px')
    .join('padding:4px 8px')
    .split('padding:8px 10px')
    .join('padding:4px 8px')
    .split('font-size:12px')
    .join('font-size:11px');
  const hotels = (model.hotels || [])
    .map(
      (h) =>
        `${esc(h.hotel)}: ${h.rooms.length} ${h.rooms.length === 1 ? 'quarto' : 'quartos'} (${[
          ['SINGLE', h.singleCount],
          ['TWIN', h.twinCount],
          ['TRIPLE', h.tripleCount],
        ]
          .filter(([, n]) => n)
          .map(([t, n]) => `${n} ${t}`)
          .join(', ')})`,
    )
    .join('<br>');
  return `<div style="font-family:Calibri,'Segoe UI',Arial,sans-serif;font-size:12px;color:#0f172a;line-height:1.45">
  <p style="margin:0 0 10px">Exmos. Senhores,</p>
  <p style="margin:0 0 10px">Segue a rooming list da nossa equipa para a feira "${esc(model.fairName || 'Feira')}":</p>
  <p style="margin:0 0 8px">${hotels}</p>
  ${table}
  <p style="margin:12px 0 10px">Agradecemos a confirmação da reserva por esta via, com o número de confirmação.</p>
  ${signatureHtml(signature, esc)}
</div>`;
}

export function formatRoomingListEmailText(model, fmtDate = (v) => v || '—') {
  const lines = [];
  lines.push(`🏨 ROOMING LIST — ${model.fairName}${model.city ? ` (${model.city})` : ''}`);
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  for (const h of model.hotels || []) {
    lines.push(`\n📍 Hotel: ${h.hotel}`);
    if (h.bookingRef) lines.push(`🔖 Reserva: ${h.bookingRef}`);
    lines.push(
      `📅 Check-in: ${fmtDate(h.checkin)} | Check-out: ${fmtDate(h.checkout)}${h.nights ? ` (${__pl(h.nights, 'noite', 'noites')})` : ''}`,
    );
    lines.push(
      `🛏️ Resumo: ${__pl(h.rooms.length, 'quarto', 'quartos')} (${h.singleCount} Single, ${h.twinCount} Twin/Duplo, ${h.tripleCount} Triplo) · ${__pl(h.totalGuests, 'hóspede', 'hóspedes')}\n`,
    );
    if (h.rooms.length) {
      for (const r of h.rooms) {
        const names =
          r.occupants
            .map((o) => `${o.name}${o.docLabel && o.docLabel !== '—' ? ` [${o.docLabel}]` : ''}`)
            .join(' + ') || 'Livre';
        lines.push(`  • ${r.label} (${r.type}): ${names}`);
      }
    } else if (h.unassigned.length) {
      lines.push(
        `  • Hóspedes (quartos a distribuir): ${h.unassigned.map((u) => `${u.name} [${u.docLabel}]`).join(', ')}`,
      );
    }
    if (h.rooms.length && h.unassigned.length) {
      lines.push(
        `  ⚠ Sem quarto atribuído (${h.unassigned.length}): ${h.unassigned.map((u) => u.name).join(', ')}`,
      );
    }
  }
  return lines.join('\n').trim();
}

export function buildTruckManifestModel({
  fair = {},
  trucks = [],
  transportDocs = [],
  checklist = [],
  projects = [],
  truckId = '',
} = {}) {
  const filteredTrucks = (trucks || []).filter(
    (t) => !t.archived && (!truckId || String(t.id) === String(truckId)),
  );
  const activeProjects = (projects || []).filter((p) => !p.archived);
  const allDocs = (transportDocs || []).filter((d) => !d.archived);
  const allChecklist = (checklist || []).filter((c) => !c.archived);

  const items = filteredTrucks.map((t, idx) => {
    const docs = allDocs.filter(
      (d) =>
        String(d.truckId) === String(t.id) ||
        (t.plate && d.plate && String(d.plate).toUpperCase() === String(t.plate).toUpperCase()),
    );
    return {
      id: t.id,
      index: idx + 1,
      company: t.company || t.name || `Camião ${idx + 1}`,
      plate: t.plate || 'Por atribuir',
      driver: t.driver || 'Por atribuir',
      date: t.date || t.departureDate || fair.loadStart || fair.buildStart || '',
      time: t.time || '',
      ref: t.ref || '',
      notes: t.notes || '',
      docs,
    };
  });

  const checklistChecked = allChecklist.filter((c) => c.checked).length;

  return {
    fairName: fair.name || 'Feira',
    city: fair.city || '',
    country: fair.country || '',
    venue: fair.venue || '',
    address: fair.address || '',
    projects: activeProjects.map((p) => ({
      id: p.id,
      name: p.projectName || p.name || 'Stand',
      client: p.client || '—',
      hall: p.hall || '—',
      stand: p.stand || p.standCode || '—',
      notes: p.notes || '',
    })),
    trucks: items,
    unlinkedDocs: truckId ? [] : allDocs.filter((d) => !d.truckId),
    checklist: allChecklist.map((c) => ({
      id: c.id,
      stage: c.stage || 'Carga Armazém',
      category: c.category || 'Geral',
      title: c.title || c.label || 'Material',
      quantity: c.quantity || '1',
      notes: c.notes || '',
      checked: !!c.checked,
    })),
    checklistTotal: allChecklist.length,
    checklistChecked,
  };
}

export async function openRoomingListModal(fid, stayId = '', fairDataFn, ctx) {
  const { $, esc, fmtDate, modal, toast } = ctx;
  const d = await fairDataFn(fid);
  const stays = d.accommodation || [];
  if (!stays.length) return toast('Cria primeiro um alojamento nesta Feira para gerar a Rooming List.');

  let currentStayId = stayId || '';

  const renderModalBody = () => {
    const model = buildRoomingListModel({
      fair: d.fair,
      stays,
      workers: d.workers || [],
      team: d.fair_team || [],
      stayId: currentStayId,
    });
    const emailText = formatRoomingListEmailText(model, fmtDate);

    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">
        <label style="margin:0;display:flex;align-items:center;gap:8px;font-weight:600">
          Hotel:
          <select id="rlStaySelect" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px">
            <option value="">Todos os hotéis (${stays.length})</option>
            ${stays
              .map(
                (s) => `<option value="${esc(s.id)}"
              ${String(s.id) === String(currentStayId) ? 'selected' : ''}>${esc(s.hotel || 'Hotel')} (${fmtDate(s.checkin)} → ${fmtDate(s.checkout)})</option>`,
              )
              .join('')}
          </select>
        </label>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn primary" id="rlMailBtn"
            title="Copia o e-mail com o quadro e abre uma mensagem nova com o assunto">✉️ E-mail ao hotel</button><button
            type="button" class="btn" id="rlCopyBtn">📋 Copiar texto</button>
          <button type="button" class="btn" id="rlWhatsAppBtn">📲 WhatsApp</button>
          <button type="button" class="btn" id="rlPrintBtn">🖨️ Imprimir / PDF (A4)</button>
        </div>
      </div>
      <div style="max-height:420px;overflow-y:auto;display:grid;gap:12px">
        ${model.hotels
          .map(
            (h) =>
              `
          <div style="border:1px solid #e2e8f0;border-radius:8px;padding:14px;background:#f8fafc">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;margin-bottom:10px">
              <div>
                <h4 style="margin:0;font-size:15px">🏨 ${esc(h.hotel)}</h4>
                <small
                  style="color:#475569">Check-in: <b>${fmtDate(h.checkin)}</b> · Check-out: ` +
              `<b>${fmtDate(h.checkout)}</b>${
                h.nights ? ` · ` + `<b>${__pl(h.nights, 'noite', 'noites')}</b>` : ''
              }${h.bookingRef ? ` · Reserva: ` + `<code>${esc(h.bookingRef)}</code>` : ''}</small>
              </div>
              <div style="font-size:12px;background:#fff;border:1px solid #cbd5e1;padding:4px 10px;border-radius:999px">
                <b>${__pl(h.rooms.length, 'quarto', 'quartos')}</b> · <b>${__pl(h.totalGuests, 'hóspede', 'hóspedes')}</b>
              </div>
            </div>
            ${h.rooms.length ? roomingExcelTableHtml({ hotels: [h] }, { esc, fmtDate }) : '<div class="empty">Ainda sem quartos distribuídos no mapa de quartos.</div>'}
            ${
              h.unassigned.length
                ? `<div
              style="margin-top:8px;padding:8px 10px;background:#fff7ed;border-left:3px solid #f97316;font-size:12px">⚠ <b>Sem ` +
                  `quarto atribuído (${h.unassigned.length}):</b> ${h.unassigned.map((u) => esc(u.name)).join(', ')}</div>`
                : ''
            }
          </div>
        `,
          )
          .join('')}
      </div>
      <details style="margin-top:10px">
        <summary style="cursor:pointer;font-size:12px;color:#475569;font-weight:600">Pré-visualizar texto para Email / Reserva</summary>
        <textarea id="rlRawText" rows="6" readonly
          style="width:100%;margin-top:6px;font:12px monospace;padding:8px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc">${esc(emailText)}</textarea>
      </details>
    `;
  };

  modal(`
    <div class="modal-head">
      <div>
        <h3>🏨 Rooming List · ${esc(d.fair?.name || 'Feira')}</h3>
        <small>Lista estruturada de quartos, hóspedes e documentos de identificação para enviar ao hotel.</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>
    <div id="rlModalHost">${renderModalBody()}</div>
  `);

  const bindEvents = () => {
    const sel = $('#rlStaySelect');
    if (sel) {
      sel.onchange = () => {
        currentStayId = sel.value;
        $('#rlModalHost').innerHTML = renderModalBody();
        bindEvents();
      };
    }
    const copyBtn = $('#rlCopyBtn');
    if (copyBtn) {
      copyBtn.onclick = async () => {
        const text = $('#rlRawText')?.value || '';
        try {
          await navigator.clipboard.writeText(text);
          toast('Rooming List copiada para a área de transferência!');
        } catch {
          const ta = $('#rlRawText');
          if (ta) {
            ta.select();
            document.execCommand('copy');
            toast('Rooming List copiada!');
          }
        }
      };
    }
    const mailBtn = $('#rlMailBtn');
    if (mailBtn) {
      mailBtn.onclick = async () => {
        const qi = await import('./email-signature.js');
        const model = buildRoomingListModel({
          fair: d.fair,
          stays,
          workers: d.workers || [],
          team: d.fair_team || [],
          stayId: currentStayId,
        });
        const html = roomingEmailHtml(model, {
          signature: qi.readEmailSignature(),
          signatureHtml: qi.signatureHtml,
          esc,
          fmtDate,
        });
        const div = document.createElement('div');
        div.innerHTML = html;
        try {
          await navigator.clipboard.write([
            new ClipboardItem({
              'text/html': new Blob([html], { type: 'text/html' }),
              'text/plain': new Blob([div.innerText], { type: 'text/plain' }),
            }),
          ]);
        } catch {
          try {
            await navigator.clipboard.writeText(div.innerText);
          } catch {}
        }
        const stay = currentStayId
          ? stays.find((x) => String(x.id) === String(currentStayId))
          : stays.length === 1
            ? stays[0]
            : null;
        const sup =
          stay &&
          (d.suppliers || []).find((x) => String(x.id) === String(stay.supplierId) || x.name === stay.hotel);
        const to = sup?.email || stay?.email || '';
        location.href = `mailto:${encodeURIComponent(to).replace(/%40/g, '@')}?subject=${encodeURIComponent(roomingEmailSubject(d.fair, stay))}`;
        toast('E-mail copiado: cola (Ctrl+V) na mensagem nova');
      };
    }
    const waBtn = $('#rlWhatsAppBtn');
    if (waBtn) {
      waBtn.onclick = () => {
        const text = $('#rlRawText')?.value || '';
        window.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(text), '_blank');
      };
    }
    const printBtn = $('#rlPrintBtn');
    if (printBtn) {
      printBtn.onclick = () => {
        const model = buildRoomingListModel({
          fair: d.fair,
          stays,
          workers: d.workers || [],
          team: d.fair_team || [],
          stayId: currentStayId,
        });
        const w = window.open('about:blank', '_blank');
        if (!w) return toast('Permite a abertura de janelas para imprimir a Rooming List.');
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>Rooming List - ${esc(model.fairName)}</title><style>
          body{font:12px "Segoe UI",Arial,sans-serif;color:#0f172a;margin:0;padding:24px}td,th{-webkit-print-color-adjust:exact;print-color-adjust:exact}
          .head{border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:18px;display:flex;justify-content:space-between;align-items:flex-end}
          h1{font-size:22px;margin:4px 0}
          .hotel-box{border:1px solid #cbd5e1;border-radius:8px;padding:14px;margin-bottom:18px;break-inside:avoid}
          table{width:100%;border-collapse:collapse;margin-top:10px;font-size:11px}
          th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}
          th{background:#f1f5f9;text-transform:uppercase;font-size:10px}
          .no-print{margin-bottom:16px;display:flex;justify-content:flex-end}
          .btn{background:#2563eb;color:#fff;border:none;padding:8px 16px;border-radius:6px;cursor:pointer;font-weight:600}
          @media print{.no-print{display:none}@page{size:A4;margin:12mm}}
        </style></head><body>
          <div class="no-print"><button class="btn" onclick="window.print()">🖨️ Imprimir / Guardar PDF</button></div>
          <div class="head">
            <div><small style="font-weight:700;color:#475569;text-transform:uppercase">Rooming List</small>
              <h1>${esc(model.fairName)}</h1>
              <div>${esc([model.venue, model.city, model.country].filter(Boolean).join(' · '))}</div></div>
            <div style="text-align:right"><small>Emitido em ${new Date().toLocaleDateString('pt-PT')}</small>
              <br>
              <b>${__pl(model.totalRooms, 'quarto', 'quartos')} · ${__pl(model.totalGuests, 'hóspede', 'hóspedes')}</b>
              </div>
          </div>
          ${roomingExcelTableHtml(model, { esc, fmtDate })}
        </body></html>`;
        w.document.open();
        w.document.write(html);
        w.document.close();
        const pb = w.document.querySelector('.no-print button');
        if (pb) pb.onclick = () => w.print();
      };
    }
  };

  bindEvents();
}

export async function openTruckManifestSheet(fid, truckId = '', fairDataFn, ctx, targetWindow = null) {
  const { esc, fmtDate, toast } = ctx;
  const d = await fairDataFn(fid);
  const model = buildTruckManifestModel({
    fair: d.fair,
    trucks: d.truck || [],
    transportDocs: d.fair_transport_doc || [],
    checklist: d.fair_checklist || [],
    projects: d.project || [],
    truckId,
  });

  const w = targetWindow || window.open('about:blank', '_blank');
  if (!w) return toast('Não foi possível abrir a janela de impressão do Manifesto de Carga.');

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Manifesto de Carga - ${esc(model.fairName)}</title><style>
    body{font:12px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:#0f172a;margin:0;padding:24px;background:#f8fafc}
    .page{max-width:960px;margin:0 auto;background:#fff;padding:28px 32px;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.06)}
    .no-print{display:flex;justify-content:space-between;align-items:center;background:#1e293b;color:#fff;padding:10px 16px;border-radius:6px;margin-bottom:18px}
    .btn{background:#2563eb;color:#fff;border:none;padding:8px 16px;border-radius:6px;font-weight:600;cursor:pointer}
    .head{border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:flex-end}
    h1{font-size:24px;margin:4px 0}
    h2{font-size:13px;text-transform:uppercase;letter-spacing:.04em;border-bottom:1px solid #cbd5e1;padding-bottom:4px;margin:18px 0 8px}
    .truck-card{border:1px solid #94a3b8;border-radius:6px;padding:12px;margin-bottom:14px;background:#f8fafc}
    .plate{font-family:monospace;font-size:14px;font-weight:800;background:#0f172a;color:#fff;padding:3px 8px;border-radius:4px}
    table{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:10px}
    th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}
    th{background:#f1f5f9;text-transform:uppercase;font-size:10px}
    .sig-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:26px;break-inside:avoid}
    .sig-box{border:1px solid #94a3b8;border-radius:6px;padding:10px;min-height:70px;display:flex;flex-direction:column;justify-content:space-between;font-size:11px}
    @media print{body{background:#fff;padding:0}.page{box-shadow:none;padding:0;max-width:none}.no-print{display:none!important}@page{size:A4;margin:10mm 12mm}}
  </style></head><body><div class="page">
    <div class="no-print">
      <div><b>🚛 Manifesto de Carga & Packing List</b> · Folha para Motorista / Portaria / Pavilhão</div>
      <button class="btn" id="manifestPrintBtn">🖨️ Imprimir / Guardar PDF</button>
    </div>
    <div class="head">
      <div>
        <div style="font-size:10px;font-weight:800;letter-spacing:.12em;color:#475569">STAND LOGISTICS · MANIFESTO DE CARGA & TRANSPORTE</div>
        <h1>${esc(model.fairName)}</h1>
        <div>📍 <b>Destino:</b> ${esc([model.venue, model.city, model.country].filter(Boolean).join(' · ') || '—')}${model.address ? ` (${esc(model.address)})` : ''}</div>
      </div>
      <div style="text-align:right;font-size:11px">
        <div>Data de Emissão: <b>${new Date().toLocaleDateString('pt-PT')}</b></div>
        <div>Volumes / Itens Conferidos: <b>${model.checklistChecked}/${model.checklistTotal}</b></div>
      </div>
    </div>

    <h2>1. Viaturas & Identificação de Transporte</h2>
    ${
      model.trucks.length
        ? model.trucks
            .map(
              (t) => `
      <div class="truck-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div><b style="font-size:14px">🚛 ${esc(t.company)}</b> · Matrícula: <span class="plate">${esc(t.plate)}</span></div>
          <div><b>Motorista:</b> ${esc(t.driver)} · <b>Data/Hora Carga:</b> ${fmtDate(t.date)}${t.time ? ` às ${esc(t.time)}` : ''}</div>
        </div>
        ${
          t.docs.length
            ? `
          <table style="margin-top:8px;margin-bottom:0;background:#fff">
            <thead><tr><th>Documento / Passe</th><th>Referência / N.º</th><th>Matrícula</th><th>Validade</th><th>Observações</th></tr></thead>
            <tbody>
              ${t.docs
                .map(
                  (doc) => `<tr><td><b>${esc(doc.docType || 'Guia')}</b></td><td>
                <code>${esc(doc.ref || '—')}</code></td><td>${esc(doc.plate || t.plate)}</td>
                <td>${[doc.validFrom, doc.validUntil].filter(Boolean).map(fmtDate).join(' → ') || '—'}</td>
                <td>${esc(doc.notes || '—')}</td></tr>`,
                )
                .join('')}
            </tbody>
          </table>
        `
            : '<div style="margin-top:6px;font-size:11px;color:#64748b">Sem guias CMR / passes específicos associados a esta viatura.</div>'
        }
      </div>
    `,
            )
            .join('')
        : '<p>Sem camiões registados nesta feira.</p>'
    }

    <h2>2. Stands / Projetos a Entregar no Recinto (${model.projects.length})</h2>
    <table>
      <thead><tr><th>Stand / Projeto</th><th>Cliente</th><th>Pavilhão (Hall)</th><th>N.º Stand</th><th>Observações de Entrega</th></tr></thead>
      <tbody>
        ${
          model.projects.length
            ? model.projects
                .map(
                  (p) => `
          <tr><td><b>${esc(p.name)}</b></td><td>${esc(p.client)}</td><td><b>${esc(p.hall)}</b></td><td><b>${esc(p.stand)}</b></td><td>${esc(p.notes || '—')}</td></tr>
        `,
                )
                .join('')
            : '<tr><td colspan="5">Sem stands registados.</td></tr>'
        }
      </tbody>
    </table>

    <h2>3. Packing List / Checklist de Carga & Material (${model.checklistTotal} itens)</h2>
    <table>
      <thead>
        <tr>
          <th style="width:110px">Fase</th>
          <th style="width:110px">Categoria</th>
          <th>Descrição do Material / Volume</th>
          <th style="width:80px">Qtd</th>
          <th style="width:90px">Conf. Carga</th>
          <th style="width:90px">Conf. Descarga</th>
        </tr>
      </thead>
      <tbody>
        ${
          model.checklist.length
            ? model.checklist
                .map(
                  (c) => `
          <tr>
            <td>${esc(c.stage)}</td>
            <td>${esc(c.category)}</td>
            <td><b>${esc(c.title)}</b>${c.notes ? `<br><small style="color:#64748b">${esc(c.notes)}</small>` : ''}</td>
            <td><b>${esc(c.quantity)}</b></td>
            <td style="text-align:center">${c.checked ? '☑ Conferido' : '☐ ______'}</td>
            <td style="text-align:center">☐ ______</td>
          </tr>
        `,
                )
                .join('')
            : '<tr><td colspan="6">Sem itens na checklist de carga.</td></tr>'
        }
      </tbody>
    </table>

    <div class="sig-grid">
      <div class="sig-box"><b>1. Expedição / Armazém (Carga)</b><span>Data e Assinatura: ______________________</span></div>
      <div class="sig-box"><b>2. Motorista / Transportadora</b><span>Data e Assinatura: ______________________</span></div>
      <div class="sig-box"><b>3. Receção no Pavilhão (Chefe Equipa)</b><span>Data e Assinatura: ______________________</span></div>
    </div>
  </div></body></html>`;

  w.document.open();
  w.document.write(html);
  w.document.close();
  const btn = w.document.getElementById('manifestPrintBtn');
  if (btn) btn.onclick = () => w.print();
  try {
    w.focus();
  } catch {}
}
