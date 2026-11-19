// Mapa de Adjudicação de Deslocações: voos, hotel e rent-a-car da feira num só quadro, com valor e estado por linha.
// Adjudicar aqui lança/atualiza o custo na rubrica certa (Viagens, Hotel, Despesas de Mobilidade).
import { syncEntityAdjudicationCost } from './money/adjudication.js';

const fmtD = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—');
const eur = (n) =>
  (Number(n) || 0).toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

export function buildTripAdjudicationRows({ travels = [], stays = [], vans = [], workers = [] } = {}) {
  const wm = new Map(workers.map((w) => [String(w.id), w.name || 'Trabalhador']));
  const names = (ids) => (ids || []).map((id) => wm.get(String(id)) || '—').join(', ');
  const rows = [];
  travels
    .filter((t) => !t.archived)
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
    .forEach((t) =>
      rows.push({
        kind: 'travel',
        id: t.id,
        record: t,
        section: 'Voos',
        what: [t.type || 'Viagem', t.flightNumber].filter(Boolean).join(' · '),
        when: [fmtD(t.date), t.time].filter(Boolean).join(' '),
        detail:
          [t.origin, t.stopover ? `via ${t.stopover}` : '', t.destination].filter(Boolean).join(' → ') || '—',
        vendor: t.company || '',
        people: names(t.workerIds),
        amount: Number(t.costAmount || 0),
        adjudicated: t.status === 'Adjudicado',
      }),
    );
  stays
    .filter((s) => !s.archived)
    .forEach((s) => {
      const rooms = Array.isArray(s.rooms) ? s.rooms : [];
      const types = ['SINGLE', 'TWIN', 'TRIPLE']
        .map((t) => [t, rooms.filter((r) => String(r.type).toUpperCase() === t).length])
        .filter(([, n]) => n)
        .map(([t, n]) => `${n} ${t}`)
        .join(' · ');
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
        amount: Number(s.costAmount || 0),
        adjudicated: s.status === 'Adjudicado',
      });
    });
  vans
    .filter(
      (v) => !v.archived && v.docType === 'support_van' && String(v.ownership || '').includes('Aluguer'),
    )
    .forEach((v) =>
      rows.push({
        kind: 'car',
        id: v.id,
        record: v,
        section: 'Rent-a-car',
        what: [v.rentalCompany || 'Rent-a-car', v.vanType].filter(Boolean).join(' · '),
        when: `${fmtD(v.pickupDate)} → ${fmtD(v.returnDate)}`,
        detail:
          [
            v.pickupLocation,
            v.returnLocation && v.returnLocation !== v.pickupLocation ? v.returnLocation : '',
          ]
            .filter(Boolean)
            .join(' → ') || '—',
        vendor: v.rentalCompany || '',
        people: names(v.passengerIds),
        amount: Number(v.rentalCost || 0),
        adjudicated: v.status === 'Adjudicado',
      }),
    );
  return rows;
}

export function tripAdjudicationTableHtml(rows = [], { fair = {}, esc = (v) => String(v ?? '') } = {}) {
  const th =
    'border:1px solid #94a3b8;padding:4px 8px;font-size:11px;font-weight:700;background:#262626;color:#fff;text-align:center';
  const td = 'border:1px solid #cbd5e1;padding:4px 8px;font-size:11px;vertical-align:middle';
  const sec = { Voos: '#dcfce7', Hotel: '#dbeafe', 'Rent-a-car': '#fef3c7' };
  const body = ['Voos', 'Hotel', 'Rent-a-car']
    .map((s) => {
      const list = rows.filter((r) => r.section === s);
      if (!list.length) return '';
      const sub = list.reduce((n, r) => n + (Number(r.amount) || 0), 0);
      return (
        `<tr><td colspan="6" style="${td};background:${sec[s]};font-weight:700">${s.toUpperCase()}</td></tr>` +
        list
          .map(
            (r) =>
              `<tr><td style="${td}">${esc(r.what)}</td><td
                style="${td};white-space:nowrap">${esc(r.when)}</td><td style="${td}">${esc(r.detail)}</td>
                <td style="${td}">${esc(r.people || '—')}</td><td
                style="${td};text-align:center">${r.adjudicated ? 'Adjudicado' : 'Em cotação'}</td><td
                style="${td};text-align:right;white-space:nowrap">${r.amount ? esc(eur(r.amount)) : ''}</td>
                </tr>`,
          )
          .join('') +
        `<tr><td colspan="5" style="${td};text-align:right;font-weight:700">Subtotal ${s}</td><td style="${td};text-align:right;font-weight:700;white-space:nowrap">${esc(eur(sub))}</td></tr>`
      );
    })
    .join('');
  const total = rows.reduce((n, r) => n + (Number(r.amount) || 0), 0);
  return `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:auto;font-family:Calibri,'Segoe UI',Arial,sans-serif;color:#0f172a">
    <thead><tr><th style="${th}">SERVIÇO</th><th style="${th}">DATAS</th><th
      style="${th}">PERCURSO / DETALHE</th><th style="${th}">PESSOAS</th><th style="${th}">ESTADO</th><th
      style="${th}">VALOR</th></tr></thead>
    <tbody>${body || `<tr><td colspan="6" style="${td}">Sem deslocações registadas${fair.name ? ` em ${esc(fair.name)}` : ''}.</td></tr>`}
    <tr><td colspan="5" style="${td};text-align:right;font-weight:800">TOTAL</td><td style="${td};text-align:right;font-weight:800;white-space:nowrap">${esc(eur(total))}</td></tr></tbody></table>`;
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
  const draw = () => {
    const sections = ['Voos', 'Hotel', 'Rent-a-car'];
    const total = rows.reduce((n, r) => n + (Number(r.amount) || 0), 0);
    const adjTotal = rows.filter((r) => r.adjudicated).reduce((n, r) => n + (Number(r.amount) || 0), 0);
    $('#tamHost').innerHTML =
      `<div class="tam-sum"><span>Total <b>${money(total)}</b></span><span>Adjudicado <b
        class="good">${money(adjTotal)}</b></span><span>Por adjudicar <b
        class="${total - adjTotal > 0 ? 'warn' : ''}">${money(total - adjTotal)}</b></span></div>
      <div class="tam-wrap"><table class="tam-table"><thead><tr><th>Serviço</th><th>Datas</th><th>Percurso / detalhe</th><th>Pessoas</th><th>Valor (€)</th><th>Adjudicado</th></tr></thead><tbody>
      ${
        sections
          .map((s) => {
            const list = rows.filter((r) => r.section === s);
            return list.length
              ? `<tr class="tam-sec tam-${s === 'Voos' ? 'fly' : s === 'Hotel' ? 'stay' : 'car'}"><td
                colspan="6">${s === 'Voos' ? '✈️' : s === 'Hotel' ? '🏨' : '🚗'} ${s} <small>${money(list.reduce((n, r) => n + (Number(r.amount) || 0), 0))}</small>
                </td></tr>` +
                  list
                    .map(
                      (r) =>
                        `<tr data-tam="${esc(r.kind)}|${esc(r.id)}"><td>
                          <b>${esc(r.what)}</b>${r.vendor && r.vendor !== r.what ? `<small>${esc(r.vendor)}</small>` : ''}</td>
                          <td class="nowrap">${esc(r.when)}</td><td>${esc(r.detail)}</td><td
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
        '<tr><td colspan="6" class="tam-empty">Sem voos, hotel ou rent-a-car nesta feira. Cria-os em + Viagem.</td></tr>'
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
    <small>Voos, hotel e rent-a-car num só quadro. Marca "Adjudicado" e guarda: os valores vão para o Apuramento de Custos.</small>
    </div><button class="btn" data-close>Fechar</button></div>
    <div class="tam-body" id="tamHost"></div>
    <div class="modal-actions full"><button type="button" class="btn"
      id="tamPrint">🖨️ Imprimir / PDF</button><button type="button" class="btn"
      id="tamCopy">📋 Copiar quadro (e-mail)</button><button type="button" class="btn primary"
      id="tamSave">Guardar adjudicações</button></div>`);
  draw();
  // delegação: o melhorador de tabelas da janela pode reescrever as linhas depois de desenhadas
  $('#tamHost').addEventListener('input', (e) => {
    const r = rowOf(e.target);
    if (r && e.target.matches('[data-tam-amount]')) {
      r.amount = Number(e.target.value || 0);
      r.dirty = true;
    }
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
  $('#tamCopy').onclick = async () => {
    const html = tripAdjudicationTableHtml(rows, { fair, esc });
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob(
            [rows.map((r) => `${r.section} · ${r.what} · ${r.when} · ${eur(r.amount)}`).join('\n')],
            { type: 'text/plain' },
          ),
        }),
      ]);
      toast('Quadro copiado: cola (Ctrl+V) no e-mail');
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
        <h1>Mapa de Adjudicação — ${esc(fair.name || 'Feira')}</h1>${tripAdjudicationTableHtml(rows, { fair, esc })}</body></html>`,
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
    toast(
      `${changed.length} ${changed.length === 1 ? 'linha guardada' : 'linhas guardadas'} · Apuramento atualizado`,
    );
    openFairDetail?.(fid);
  };
}
