// Mapa de Adjudicação de Deslocações: voos, hotel (formato Excel) e rent-a-car (com horários) num só quadro.
// Adjudicar aqui lança/atualiza o custo na rubrica certa (Viagens, Hotel, Despesas de Mobilidade).
import { syncEntityAdjudicationCost } from './money/adjudication.js';
import { wrapOutlookHtmlDocument, ADJ_FONT } from './transport/adjudication-email.js';

const fmtD = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—');
const eur = (n) =>
  (Number(n) || 0).toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const fmtDT = (d, t) => [d ? fmtD(d) : '', t || ''].filter(Boolean).join(' - ') || '—';

export function buildTripAdjudicationRows({ travels = [], stays = [], vans = [], workers = [] } = {}) {
  const wm = new Map(workers.map((w) => [String(w.id), w.name || 'Trabalhador']));
  const names = (ids) => (ids || []).map((id) => wm.get(String(id)) || '—').join(', ');
  const rows = [];

  travels
    .filter((t) => !t.archived)
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
    .forEach((t) => {
      const orig = t.origin || t.from || '';
      const dest = t.destination || t.to || '';
      const bags = [...new Set(Object.values(t.passengerBaggage || {}).filter(Boolean))].join(', ');
      const paxPrices = Object.entries(t.passengerPrices || {})
        .filter(([, p]) => Number(p) > 0)
        .map(([wid, p]) => `${wm.get(String(wid)) || 'Pass.'}: ${eur(p)}`)
        .join(' · ');
      const sd = t.stopoverDetail || {};
      const via = sd.airport || (t.stopover ? String(t.stopover).split('(')[0].trim() : '');
      const hasStop = Boolean(via);
      const routeLines = hasStop
        ? [`${orig || '—'} - ${via}`, `${via} - ${dest || '—'}`]
        : [[orig, dest].filter(Boolean).join(' - ') || '—'];
      const mainT = [t.time, t.arrivalTime].filter(Boolean).join(' - ');
      const timeLines = hasStop
        ? [fmtDT(t.date, mainT), [sd.time, sd.arrivalTime].filter(Boolean).join(' - ')].filter(Boolean)
        : [fmtDT(t.date, mainT)];
      rows.push({
        kind: 'travel',
        id: t.id,
        record: t,
        section: 'Voos',
        what: [t.type || 'Viagem', t.flightNumber].filter(Boolean).join(' · '),
        when: timeLines[0] || '—',
        whenLines: timeLines,
        detail: [orig, via ? `via ${via}` : '', dest].filter(Boolean).join(' → ') || '—',
        detailLines: routeLines,
        baggage: bags,
        paxPrices,
        vendor: t.company || '',
        people: names(t.workerIds),
        amount: Number(t.costAmount || 0),
        adjudicated: t.status === 'Adjudicado',
      });
    });

  stays
    .filter((s) => !s.archived)
    .forEach((s) => {
      const rooms = Array.isArray(s.rooms) ? s.rooms : [];
      const types = ['SINGLE', 'TWIN', 'TRIPLE']
        .map((t) => [t, rooms.filter((r) => String(r.type).toUpperCase() === t).length])
        .filter(([, n]) => n)
        .map(([t, n]) => `${n} ${t}`)
        .join(' · ');
      const mappedRooms = rooms.map((r) => {
        const wids = Array.isArray(r.workerIds) ? r.workerIds.map(String) : [];
        const slots = Math.max(
          String(r.type).toUpperCase() === 'TWIN' ? 2 : String(r.type).toUpperCase() === 'TRIPLE' ? 3 : 1,
          wids.length,
        );
        return {
          type: String(r.type || 'TWIN').toUpperCase(),
          price: r.price != null && r.price !== '' ? Number(r.price) : '',
          occupants: Array.from({ length: slots }, (_, si) => {
            const wid = wids[si] || '';
            const own = (r.dates || {})[wid] || {};
            return {
              name: wid ? wm.get(wid) || 'Trabalhador' : '',
              checkin: own.checkin || s.checkin || '',
              checkout: own.checkout || s.checkout || '',
            };
          }),
        };
      });
      rows.push({
        kind: 'stay',
        id: s.id,
        record: s,
        section: 'Hotel',
        what: s.hotel || 'Hotel',
        when: `${fmtD(s.checkin)} → ${fmtD(s.checkout)}`,
        detail: types || 'Quartos por distribuir',
        vendor: s.hotel || '',
        people: names(s.workerIds),
        hotelRooms: mappedRooms,
        amount: Number(s.costAmount || 0),
        adjudicated: s.status === 'Adjudicado',
      });
    });

  vans
    .filter(
      (v) => !v.archived && v.docType === 'support_van' && String(v.ownership || '').includes('Aluguer'),
    )
    .forEach((v) => {
      const when = `${fmtDT(v.pickupDate, v.pickupTime)} → ${fmtDT(v.returnDate, v.returnTime)}`;
      const locs = [
        v.pickupLocation,
        v.returnLocation && v.returnLocation !== v.pickupLocation ? v.returnLocation : '',
      ]
        .filter(Boolean)
        .join(' → ');
      rows.push({
        kind: 'car',
        id: v.id,
        record: v,
        section: 'Rent-a-car',
        what: [v.rentalCompany || 'Rent-a-car', v.vanType].filter(Boolean).join(' · '),
        when,
        detail: [locs || '—', v.rentalRef ? `Ref: ${v.rentalRef}` : ''].filter(Boolean).join(' · '),
        vendor: v.rentalCompany || '',
        people: names(v.passengerIds),
        amount: Number(v.rentalCost || 0),
        adjudicated: v.status === 'Adjudicado',
      });
    });

  return rows;
}

function excelHotelSectionHtml(stays = [], td, th, eurFn) {
  if (!stays.length) return '';
  const bodyRows = [];
  for (const s of stays) {
    const rooms = s.hotelRooms?.length
      ? s.hotelRooms
      : [
          {
            type: 'TWIN',
            price: s.amount || '',
            occupants: (s.people ? s.people.split(', ') : ['']).map((n) => ({
              name: n,
              checkin: s.record?.checkin || '',
              checkout: s.record?.checkout || '',
            })),
          },
        ];
    const totalSpan = rooms.reduce((n, r) => n + Math.max(1, r.occupants.length), 0);
    let hotelFirst = true;
    rooms.forEach((r) => {
      const occ = r.occupants.length ? r.occupants : [{ name: '', checkin: '', checkout: '' }];
      occ.forEach((o, oi) => {
        const bg = '#eff6ff';
        bodyRows.push(
          `<tr>` +
            `<td style="${td};text-align:left;background:${bg}">${escHtml(o.name)}</td>` +
            (oi === 0
              ? `<td rowspan="${occ.length}" style="${td};white-space:nowrap;background:${bg}">${
                  r.price !== '' && r.price != null ? escHtml(eurFn(r.price)) : ''
                }</td><td rowspan="${occ.length}" style="${td};font-weight:700;background:${bg}">${escHtml(
                  r.type,
                )}</td>`
              : '') +
            `<td style="${td};white-space:nowrap;background:${bg}">${o.name ? fmtD(o.checkin) : ''}</td>` +
            `<td style="${td};white-space:nowrap;background:${bg}">${o.name ? fmtD(o.checkout) : ''}</td>` +
            (hotelFirst
              ? `<td rowspan="${totalSpan}" style="${td};font-weight:700;background:${bg}">${escHtml(
                  s.what,
                )}<br>` +
                `<small style="font-weight:400;color:#475569">${
                  s.adjudicated ? 'Adjudicado' : 'Em cotação'
                }</small></td>`
              : '') +
            `</tr>`,
        );
        hotelFirst = false;
      });
    });
  }
  const sub = stays.reduce((n, r) => n + (Number(r.amount) || 0), 0);
  const tbl = `border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;width:690.0pt;font-family:${ADJ_FONT};color:#0f172a;background:#fff`;
  return (
    `<p style="margin:10pt 0 4pt 0;font-family:${ADJ_FONT};font-size:10.5pt;font-weight:700;color:#0f172a">HOTEL</p>` +
    `<table cellpadding="0" cellspacing="0" border="1" bordercolor="#94a3b8" style="${tbl}">` +
    `<thead><tr><th style="${th}">NAME</th><th style="${th}">HOTEL</th><th style="${th}">ROOM</th>` +
    `<th style="${th}">CHECK-IN</th><th style="${th}">CHECK-OUT</th><th style="${th}">HOTEL / NOME</th></tr></thead>` +
    `<tbody>${bodyRows.join('')}</tbody></table>` +
    `<p style="margin:4pt 0 0 0;font-family:${ADJ_FONT}">` +
    `<table cellpadding="0" cellspacing="0" border="1" bordercolor="#94a3b8" ` +
    `style="border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;width:240.0pt;font-family:${ADJ_FONT};color:#0f172a">` +
    `<tr><td style="${td};font-weight:700;width:120.0pt;text-align:center;background:#f8fafc">Hotel</td>` +
    `<td style="${td};font-weight:700;width:120.0pt;text-align:center;background:#f8fafc">${escHtml(
      eurFn(sub),
    )}</td></tr></table></p>`
  );
}

function escHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function tripAdjudicationTableHtml(rows = [], { fair = {}, esc = (v) => String(v ?? '') } = {}) {
  const th =
    `border:1.0pt solid #94a3b8;mso-border-alt:solid #94a3b8 .75pt;padding:5.25pt 7.5pt;` +
    `mso-padding-alt:5.25pt 7.5pt 5.25pt 7.5pt;font-size:9.5pt;font-weight:700;background:#f1f5f9;` +
    `color:#0f172a;text-align:center;font-family:${ADJ_FONT};vertical-align:middle`;
  const td =
    `border:1.0pt solid #94a3b8;mso-border-alt:solid #94a3b8 .75pt;padding:5.25pt 7.5pt;` +
    `mso-padding-alt:5.25pt 7.5pt 5.25pt 7.5pt;font-size:10.0pt;color:#0f172a;vertical-align:middle;` +
    `font-family:${ADJ_FONT};text-align:center`;
  const tbl =
    `border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;width:690.0pt;` +
    `table-layout:fixed;font-family:${ADJ_FONT};color:#0f172a;background:#fff`;
  const flights = rows.filter((r) => r.section === 'Voos');
  const stays = rows.filter((r) => r.section === 'Hotel');
  const cars = rows.filter((r) => r.section === 'Rent-a-car');
  const parts = [];

  const renderGeneric = (title, bg, list) => {
    if (!list.length) return '';
    const sub = list.reduce((n, r) => n + (Number(r.amount) || 0), 0);
    return (
      `<p style="margin:10pt 0 4pt 0;font-family:${ADJ_FONT};font-size:10.5pt;font-weight:700;color:#0f172a">${esc(
        title,
      )}</p>` +
      `<table cellpadding="0" cellspacing="0" border="1" bordercolor="#94a3b8" style="${tbl}">` +
      `<thead><tr><th style="${th}">SERVIÇO</th><th style="${th}">DATA / HORA</th><th style="${th}">PERCURSO / DETALHE</th>` +
      `<th style="${th}">PESSOAS</th><th style="${th}">ESTADO</th><th style="${th}">VALOR</th></tr></thead>` +
      `<tbody>${list
        .map(
          (r) =>
            `<tr><td style="${td};text-align:left;background:${bg}"><b>${esc(r.what)}</b>${
              r.vendor && r.vendor !== r.what ? `<br><small>${esc(r.vendor)}</small>` : ''
            }</td><td style="${td};white-space:nowrap;background:${bg}">${(r.whenLines || [r.when])
              .map((l) => esc(l))
              .join('<br>')}</td>` +
            `<td style="${td};text-align:left;background:${bg}">${(r.detailLines || [r.detail])
              .map((l) => esc(l))
              .join('<br>')}${r.baggage ? `<br><small>🧳 ${esc(r.baggage)}</small>` : ''}</td>` +
            `<td style="${td};text-align:left;background:${bg}">${esc(r.people || '—')}</td>` +
            `<td style="${td};background:${bg}">${r.adjudicated ? 'Adjudicado' : 'Em cotação'}</td>` +
            `<td style="${td};text-align:right;white-space:nowrap;background:${bg}">${
              r.amount ? esc(eur(r.amount)) : ''
            }</td></tr>`,
        )
        .join(
          '',
        )}<tr><td colspan="5" style="${td};text-align:right;font-weight:700;background:#f8fafc">Subtotal ${esc(
        title,
      )}</td><td style="${td};text-align:right;font-weight:700;white-space:nowrap;background:#f8fafc">${esc(
        eur(sub),
      )}</td></tr></tbody></table>`
    );
  };

  if (flights.length) parts.push(renderGeneric('VOOS', '#dcfce7', flights));
  if (stays.length) parts.push(excelHotelSectionHtml(stays, td, th, eur));
  if (cars.length) parts.push(renderGeneric('RENT-A-CAR', '#fef3c7', cars));

  const total = rows.reduce((n, r) => n + (Number(r.amount) || 0), 0);
  if (!parts.length) {
    return `<p style="font-family:${ADJ_FONT};font-size:10pt;color:#475569">Sem deslocações registadas${
      fair.name ? ` em ${esc(fair.name)}` : ''
    }.</p>`;
  }
  parts.push(
    `<p style="margin:12pt 0 0 0;font-family:${ADJ_FONT}">` +
      `<table cellpadding="0" cellspacing="0" border="1" bordercolor="#94a3b8" ` +
      `style="border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;width:300.0pt;font-family:${ADJ_FONT};color:#0f172a">` +
      `<tr><td style="${td};font-weight:800;background:#f1f5f9">TOTAL DESLOCAÇÕES</td>` +
      `<td style="${td};font-weight:800;background:#f1f5f9;white-space:nowrap">${esc(
        eur(total),
      )}</td></tr></table></p>`,
  );
  return parts.join('\n');
}

export async function openTripAdjudicationMap(fid, ctx) {
  const { $, $$, esc, api, records, modal, toast, openFairDetail, euro } = ctx;
  const [fairs, travels, stays, docs, workers, costs] = await Promise.all([
    records('fair', { archived: 'all' }),
    records('travel', { fairId: fid, archived: 'all' }),
    records('accommodation', { fairId: fid, archived: 'all' }),
    records('fair_transport_doc', { fairId: fid, archived: 'all' }),
    records('worker', { archived: 'all' }),
    records('cost', { fairId: fid, archived: 'all' }),
  ]);
  const fair = fairs.find((f) => String(f.id) === String(fid)) || {};
  let rows = buildTripAdjudicationRows({ travels, stays, vans: docs, workers });
  const money = euro || eur;
  let statusFilter = 'all';
  const visibleRows = () =>
    statusFilter === 'quote'
      ? rows.filter((r) => !r.adjudicated)
      : statusFilter === 'awarded'
        ? rows.filter((r) => r.adjudicated)
        : rows;

  const draw = () => {
    const sections = ['Voos', 'Hotel', 'Rent-a-car'];
    const filtered = visibleRows();
    const total = rows.reduce((n, r) => n + (Number(r.amount) || 0), 0);
    const adjTotal = rows.filter((r) => r.adjudicated).reduce((n, r) => n + (Number(r.amount) || 0), 0);
    const qCount = rows.filter((r) => !r.adjudicated).length;
    const aCount = rows.length - qCount;
    const subOf = (s) =>
      filtered.filter((r) => r.section === s).reduce((n, r) => n + (Number(r.amount) || 0), 0);
    $('#tamHost').innerHTML =
      `<div class="tam-sum"><span>Total Geral <b>${money(total)}</b></span>` +
      `<span>✈️ Voos <b>${money(subOf('Voos'))}</b></span>` +
      `<span>🏨 Hotel <b>${money(subOf('Hotel'))}</b></span>` +
      `<span>🚗 Rent-a-car <b>${money(subOf('Rent-a-car'))}</b></span>` +
      `<span>Adjudicado <b class="good">${money(adjTotal)}</b></span>` +
      `<span>Por adjudicar <b class="${total - adjTotal > 0 ? 'warn' : ''}">${money(total - adjTotal)}</b></span></div>` +
      `<div class="tam-filter-bar">` +
      `<button type="button" class="btn compact tam-filter-btn ${statusFilter === 'all' ? 'primary' : ''}" data-tam-filter="all">Todas (${rows.length})</button>` +
      `<button type="button" class="btn compact tam-filter-btn ${statusFilter === 'quote' ? 'primary' : ''}" data-tam-filter="quote">Em cotação (${qCount})</button>` +
      `<button type="button" class="btn compact tam-filter-btn ${statusFilter === 'awarded' ? 'primary' : ''}" data-tam-filter="awarded">Adjudicadas (${aCount})</button>` +
      `</div>` +
      `<div class="tam-wrap"><table class="tam-table"><thead><tr><th>Serviço</th><th>Datas / Hora</th>` +
      `<th>Percurso / detalhe</th><th>Pessoas</th><th>Valor (€)</th><th>Adjudicado</th></tr></thead><tbody>
      ${
        sections
          .map((s) => {
            const list = filtered.filter((r) => r.section === s);
            return list.length
              ? `<tr class="tam-sec tam-${s === 'Voos' ? 'fly' : s === 'Hotel' ? 'stay' : 'car'}"><td
                colspan="6">${s === 'Voos' ? '✈️' : s === 'Hotel' ? '🏨' : '🚗'} ${s} <small>${money(subOf(s))}</small>
                </td></tr>` +
                  list
                    .map(
                      (r) =>
                        `<tr data-tam="${esc(r.kind)}|${esc(r.id)}"><td>
                          <b>${esc(r.what)}</b>${r.vendor && r.vendor !== r.what ? `<small>${esc(r.vendor)}</small>` : ''}</td>
                          <td class="nowrap">${(r.whenLines || [r.when]).map((l) => esc(l)).join('<br>')}</td>
                          <td>${(r.detailLines || [r.detail]).map((l) => esc(l)).join('<br>')}${
                            r.baggage ? `<small>🧳 ${esc(r.baggage)}</small>` : ''
                          }${r.paxPrices ? `<small>${esc(r.paxPrices)}</small>` : ''}</td><td
                          class="tam-people">${esc(r.people || '—')}</td><td><input type="number" min="0"
                          step="0.01" data-tam-amount value="${r.amount || ''}" placeholder="0.00"></td><td
                          class="tam-chk"><label><input type="checkbox" data-tam-adj
                          ${r.adjudicated ? 'checked' : ''}> ${r.adjudicated ? 'Sim' : 'Não'}</label></td>
                          </tr>`,
                    )
                    .join('')
              : '';
          })
          .join('') ||
        '<tr><td colspan="6" class="tam-empty">Sem voos, hotel ou rent-a-car nesta feira. Cria-os em + Viagem / Hotel / Carro.</td></tr>'
      }
      </tbody></table></div>`;
  };
  const rowOf = (el) => {
    const tr = el.closest('[data-tam]');
    if (!tr) return null;
    const [kind, id] = tr.dataset.tam.split('|');
    return rows.find((x) => x.kind === kind && String(x.id) === id);
  };
  modal(`<div class="modal-head"><div><h3>🧾 Mapa de Adjudicação · ${esc(fair.name || 'Feira')}</h3>
    <small>Voos, hotel e rent-a-car num só quadro. Confirma os valores e marca "Adjudicado" para lançar em Custos.</small>
    </div><button class="btn" data-close>Fechar</button></div>
    <div class="tam-body" id="tamHost"></div>
    <div class="modal-actions full"><button type="button" class="btn"
      id="tamRequestQuote">📩 Pedido de Cotação / Agência</button><button type="button" class="btn"
      id="tamAwardAll">✓ Marcar tudo adjudicado</button><button type="button" class="btn"
      id="tamPrint">🖨️ Imprimir / PDF</button><button type="button" class="btn"
      id="tamCopy">📋 Copiar quadro (e-mail)</button><button type="button" class="btn primary"
      id="tamSave">Guardar adjudicações</button></div>`);
  draw();
  $('#tamHost').addEventListener('input', (e) => {
    const r = rowOf(e.target);
    if (r && e.target.matches('[data-tam-amount]')) {
      r.amount = Number(e.target.value || 0);
      r.dirty = true;
    }
  });
  $('#tamHost').addEventListener('click', (e) => {
    const fb = e.target.closest('[data-tam-filter]');
    if (!fb) return;
    statusFilter = fb.dataset.tamFilter || 'all';
    draw();
  });
  $('#tamHost').addEventListener('change', (e) => {
    const r = rowOf(e.target);
    if (!r) return;
    if (e.target.matches('[data-tam-adj]')) {
      r.adjudicated = e.target.checked;
      r.dirty = true;
    }
    draw();
  });
  $('#tamAwardAll').onclick = () => {
    rows.forEach((r) => {
      if (!r.adjudicated) {
        r.adjudicated = true;
        r.dirty = true;
      }
    });
    draw();
  };
  $('#tamRequestQuote').onclick = async () => {
    if (!ctx.fairData) return toast('Abre a partir da ficha da feira para gerar o pedido.');
    const m = await import('./fair-credentials-travel.js');
    await m.openTravelAgencyAndItinerariesModal(fid, ctx.fairData, { ...ctx, openFairDetail });
  };
  $('#tamCopy').onclick = async () => {
    const cur = visibleRows();
    const html = wrapOutlookHtmlDocument(tripAdjudicationTableHtml(cur, { fair, esc }));
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob(
            [cur.map((r) => `${r.section} · ${r.what} · ${r.when} · ${eur(r.amount)}`).join('\n')],
            { type: 'text/plain' },
          ),
        }),
      ]);
      toast('Quadro copiado no formato Outlook: cola (Ctrl+V) no e-mail');
    } catch {
      toast('Não foi possível copiar o quadro');
    }
  };
  $('#tamPrint').onclick = async () => {
    const { openPrintableHtmlWindow } = await import('./fair-quality-impact.js');
    openPrintableHtmlWindow(
      `<!doctype html><html lang="pt"><head><meta
        charset="utf-8"><title>Mapa de Adjudicação — ${esc(fair.name || 'Feira')}</title>` +
        `<style>body{margin:0;padding:24px;font-family:Calibri,'Segoe UI',Arial,sans-serif}h1{font-size:16px;margin:0 0 ` +
        `12px}td,th{-webkit-print-color-adjust:exact;print-color-adjust:exact}.no-print{text-align:right;margin-bottom:12px}@media ` +
        `print{.no-print{display:none}@page{size:A4 landscape;margin:12mm}}</style></head><body>
        <div class="no-print"><button>🖨️ Imprimir / Guardar PDF</button></div>
        <h1>Mapa de Adjudicação — ${esc(fair.name || 'Feira')}</h1>${tripAdjudicationTableHtml(
          visibleRows(),
          {
            fair,
            esc,
          },
        )}</body></html>`,
      toast,
    );
  };
  $('#tamSave').onclick = async () => {
    const changed = rows.filter((r) => r.dirty);
    if (!changed.length) return toast('Sem alterações');
    const missing = changed.find((r) => r.adjudicated && !(Number(r.amount) > 0));
    if (missing) return toast(`Indica o valor de "${missing.what}" para adjudicar.`);
    for (const r of changed) {
      const status = r.adjudicated
        ? 'Adjudicado'
        : r.record.status === 'Adjudicado'
          ? 'Em Cotação'
          : r.record.status || 'Em Cotação';
      const amount = Number(r.amount) || 0;
      if (r.kind === 'travel') {
        const passengerStatus = { ...(r.record.passengerStatus || {}) };
        if (r.adjudicated)
          for (const w of r.record.workerIds || [])
            if (!passengerStatus[w] || passengerStatus[w] === 'Por tratar') passengerStatus[w] = 'Emitida';
        await api('/records/travel/' + encodeURIComponent(r.id), {
          method: 'PATCH',
          json: { ...r.record, costAmount: amount, status, passengerStatus },
        });
        await syncEntityAdjudicationCost({
          fairId: fid,
          rubricKey: 'travel',
          entityType: 'travel',
          entityId: r.id,
          supplierId: r.record.supplierId || '',
          vendor: r.record.company || '',
          description: `Viagens ${r.record.company || ''}`.trim(),
          amount,
          isAdjudicated: r.adjudicated,
          costs,
          api,
        });
      } else if (r.kind === 'stay') {
        await api('/records/accommodation/' + encodeURIComponent(r.id), {
          method: 'PATCH',
          json: { ...r.record, costAmount: amount, status },
        });
        await syncEntityAdjudicationCost({
          fairId: fid,
          rubricKey: 'hotel',
          entityType: 'accommodation',
          entityId: r.id,
          supplierId: r.record.supplierId || '',
          vendor: r.record.hotel || '',
          description: `Alojamento ${r.record.hotel || ''}`.trim(),
          amount,
          isAdjudicated: r.adjudicated,
          costs,
          api,
        });
      } else {
        await api('/records/fair_transport_doc/' + encodeURIComponent(r.id), {
          method: 'PATCH',
          json: { ...r.record, rentalCost: amount, status },
        });
        await syncEntityAdjudicationCost({
          fairId: fid,
          rubricKey: 'mobility',
          entityType: 'support_van',
          entityId: r.id,
          vendor: r.record.rentalCompany || '',
          description: `Rent-a-car ${r.record.rentalCompany || ''}`.trim(),
          amount,
          isAdjudicated: r.adjudicated,
          costs,
          api,
        });
      }
      r.dirty = false;
    }
    const box = $('#modalContainer');
    if (box) delete box.dataset.dirty;
    toast(
      `${changed.length} ${changed.length === 1 ? 'linha guardada' : 'linhas guardadas'} · Apuramento atualizado`,
    );
    openFairDetail?.(fid);
  };
}
