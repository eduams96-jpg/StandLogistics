const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
// Stand Logistics — Matriz de Credenciação no Recinto & Gerador de Viagens / Itinerários Individuais

import { BADGE_STATUSES } from './people/badges.js';

export function buildCredentialsModel({
  fair = {},
  team = [],
  workers = [],
  trucks = [],
  transportDocs = [],
} = {}) {
  const wm = new Map((workers || []).map((w) => [String(w.id), w]));
  const docs = (transportDocs || []).filter((d) => !d.archived);

  const teamRows = (team || [])
    .filter((t) => !t.archived)
    .map((t) => {
      const w = wm.get(String(t.workerId)) || {};
      const badgeStatus = t.badgeStatus || 'Por pedir';
      const badgeType = t.badgeType || 'Montagem / Desmontagem';
      const badgeRef = t.badgeRef || '';
      const exhibitorBadgeStatus =
        t.exhibitorBadgeStatus ||
        (t.badgeType === 'Passe Expositor' || t.badgeType === 'Montagem + Expositor'
          ? badgeStatus
          : 'Não aplicável');
      const exhibitorBadgeRef = t.exhibitorBadgeRef || '';
      const docNumber = w.passportNumber
        ? `Passaporte: ${w.passportNumber}`
        : w.ccNumber
          ? `CC: ${w.ccNumber}`
          : 'Sem doc.';
      return {
        teamRecordId: t.id,
        workerId: String(t.workerId),
        name: w.name || 'Trabalhador',
        role: t.role || w.role || 'Montador',
        company: w.company || 'Interno',
        phone: w.phone || '',
        docNumber,
        badgeStatus,
        badgeType,
        badgeRef,
        exhibitorBadgeStatus,
        exhibitorBadgeRef,
        isReady: badgeStatus === 'Emitido / Entregue' || badgeStatus === 'Não aplicável',
        isExhibitorReady:
          exhibitorBadgeStatus === 'Emitido / Entregue' || exhibitorBadgeStatus === 'Não aplicável',
      };
    });

  const truckRows = (trucks || [])
    .filter((tr) => !tr.archived)
    .map((tr, idx) => {
      const linkedPass = docs.find(
        (d) => String(d.truckId) === String(tr.id) && /passe|acesso|slot/i.test(String(d.docType || '')),
      );
      const passStatus = tr.passStatus || (linkedPass ? 'Emitido / Entregue' : 'Por pedir');
      const passSlot = tr.passSlot || '';
      const passRef = tr.passRef || linkedPass?.ref || '';
      return {
        truckId: tr.id,
        company: tr.company || `Camião ${idx + 1}`,
        plate: tr.plate || 'Sem matrícula',
        driver: tr.driver || 'Sem motorista',
        date: tr.date || '',
        time: tr.time || '',
        passStatus,
        passSlot,
        passRef,
        isReady: passStatus === 'Emitido / Entregue' || passStatus === 'Não aplicável',
      };
    });

  const totalItems = teamRows.length + truckRows.length;
  const readyItems = teamRows.filter((x) => x.isReady).length + truckRows.filter((x) => x.isReady).length;
  const exhibitorActive = teamRows.filter((x) => x.exhibitorBadgeStatus !== 'Não aplicável');
  const exhibitorIssued = exhibitorActive.filter(
    (x) => x.exhibitorBadgeStatus === 'Emitido / Entregue',
  ).length;

  return {
    fairName: fair.name || 'Feira',
    venue: fair.venue || '',
    city: fair.city || '',
    teamRows,
    truckRows,
    teamTotal: teamRows.length,
    teamIssued: teamRows.filter((x) => x.isReady).length,
    teamPending: teamRows.filter((x) => !x.isReady).length,
    exhibitorTotal: exhibitorActive.length,
    exhibitorIssued,
    trucksTotal: truckRows.length,
    trucksIssued: truckRows.filter((x) => x.isReady).length,
    trucksPending: truckRows.filter((x) => !x.isReady).length,
    completionPct: totalItems ? Math.round((readyItems / totalItems) * 100) : 100,
  };
}

export function buildTravelAgencyRequestText(
  { fair = {}, team = [], workers = [], travels = [] } = {},
  fmtDate = (v) => v || '—',
) {
  const wm = new Map((workers || []).map((w) => [String(w.id), w]));
  const activeTeam = (team || []).filter((t) => !t.archived);
  const flights = (travels || []).filter((t) => !t.archived && t.date);
  const outs = flights
    .filter((t) => /ida/i.test(t.type || ''))
    .map((t) => t.date)
    .sort();
  const rets = flights
    .filter((t) => /volta|regresso/i.test(t.type || ''))
    .map((t) => t.date)
    .sort();
  const outDate = outs[0] || fair.anticipationStart || fair.buildStart || fair.eventStart || '';
  const retDate = rets[rets.length - 1] || fair.dismantleEnd || fair.eventEnd || '';

  const lines = [];
  lines.push(`✈️ PEDIDO DE COTAÇÃO / EMISSÃO DE VIAGENS — ${fair.name || 'Feira'}`);
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  lines.push(`📍 Destino: ${[fair.city, fair.country, fair.venue].filter(Boolean).join(' · ') || '—'}`);
  lines.push(
    `📅 ${outs.length || rets.length ? 'Datas dos voos' : 'Datas previstas'}: Ida ${fmtDate(outDate)} → Regresso ${fmtDate(retDate)}`,
  );
  lines.push(`👷 Total de Passageiros: ${__pl(activeTeam.length, 'pessoa', 'pessoas')}\n`);
  lines.push('📋 LISTA NOMINAL DE PASSAGEIROS (DADOS DE DOCUMENTO):');

  activeTeam.forEach((t, idx) => {
    const w = wm.get(String(t.workerId)) || {};
    const doc = w.passportNumber
      ? `Passaporte: ${w.passportNumber}${w.passportExpiry ? ` (Val: ${fmtDate(w.passportExpiry)})` : ''}`
      : w.ccNumber
        ? `CC: ${w.ccNumber}${w.ccExpiry ? ` (Val: ${fmtDate(w.ccExpiry)})` : ''}`
        : 'Documento por confirmar';
    lines.push(
      `${idx + 1}. ${w.name || 'Trabalhador'} | ${doc} | Função: ${t.role || w.role || 'Montador'}${w.phone ? ` | Tel: ${w.phone}` : ''}`,
    );
  });

  if ((travels || []).length) {
    lines.push('\n🛫 VOOS / DESLOCAÇÕES JÁ REGISTADOS NA FEIRA:');
    for (const tr of travels) {
      const flight = String(tr.flightNumber || tr.flight || '').replace(/^voo\s*/i, '');
      const route = tr.origin || tr.destination ? ` · ${tr.origin || '?'} → ${tr.destination || '?'}` : '';
      const pax = (tr.workerIds || [tr.workerId]).filter(Boolean).map((id) => wm.get(String(id))?.name || id);
      lines.push(
        `  • ${tr.type || 'Viagem'} ${fmtDate(tr.date)}${tr.time ? ` às ${tr.time}` : ''} ` +
          `— ${tr.company || 'Companhia'}${flight ? ` ${flight}` : ''}${route}${tr.ref ? ` [Ref: ${tr.ref}]` : ''}${
            pax.length ? ` ` + `(${pax.length}: ${pax.join(', ')})` : ''
          }`,
      );
    }
  }
  lines.push(
    '\n🧳 Nota: Incluir bagagem de porão / mala de ferramentas conforme aplicável à equipa técnica.',
  );
  return lines.join('\n').trim();
}

export function buildWorkerItineraryText(
  {
    fair = {},
    worker = {},
    role = '',
    badgeStatus = '',
    badgeRef = '',
    exhibitorBadgeStatus = '',
    exhibitorBadgeRef = '',
    travels = [],
    stays = [],
    workers = [],
  } = {},
  fmtDate = (v) => v || '—',
) {
  const wid = String(worker.id || '');
  const wm = new Map((workers || []).map((w) => [String(w.id), w]));
  const myTravels = (travels || []).filter(
    (t) => !t.archived && (t.workerIds || [t.workerId]).map(String).includes(wid),
  );
  const myStays = (stays || []).filter((s) => {
    if (s.archived) return false;
    const inStay = (s.workerIds || []).map(String).includes(wid);
    const inRoom = (s.rooms || s.roomRows || []).some((r) => (r.workerIds || []).map(String).includes(wid));
    return inStay || inRoom;
  });

  const lines = [];
  lines.push(`🎫 *ITINERÁRIO INDIVIDUAL DE MISSÃO — ${fair.name || 'Feira'}*`);
  lines.push(`👷 *Colaborador:* ${worker.name || 'Trabalhador'} (${role || worker.role || 'Equipa'})`);
  lines.push(`📍 *Destino:* ${[fair.venue, fair.city, fair.country].filter(Boolean).join(' · ') || '—'}`);
  if (fair.address) lines.push(`🗺️ *Morada Recinto:* ${fair.address}`);

  lines.push('\n✈️ *VIAGENS / VOOS:*');
  if (myTravels.length) {
    for (const t of myTravels) {
      const st = (t.passengerStatus || {})[wid] || 'Confirmada';
      lines.push(
        `  • *${t.type || 'Viagem'}:* ${fmtDate(t.date)}${t.time ? ` às ${t.time}` : ''} · ${t.company || '—'}${t.ref ? ` (Ref/Loc: ${t.ref})` : ''} [${st}]`,
      );
    }
  } else {
    lines.push('  • Sem voo/viagem individual atribuída (ou deslocação em viatura da equipa).');
  }

  lines.push('\n🏨 *ALOJAMENTO & QUARTO:*');
  if (myStays.length) {
    for (const s of myStays) {
      const rooms = s.rooms || s.roomRows || [];
      const myRoom = rooms.find((r) => (r.workerIds || []).map(String).includes(wid));
      const roommates = myRoom
        ? (myRoom.workerIds || [])
            .map(String)
            .filter((id) => id !== wid)
            .map((id) => wm.get(id)?.name || 'Colega')
        : [];
      lines.push(
        `  • *Hotel:* ${s.hotel || s.hotelName || 'Hotel'}${s.bookingRef ? ` (Reserva: ${s.bookingRef})` : ''}`,
      );
      if (s.address) lines.push(`    📍 Morada: ${s.address}`);
      lines.push(`    📅 Check-in: ${fmtDate(s.checkin)} → Check-out: ${fmtDate(s.checkout)}`);
      if (myRoom) {
        lines.push(
          `    🛏️ Quarto: *${myRoom.label || 'Quarto'} (${myRoom.type || 'TWIN'})*${roommates.length ? ` · Partilha com: ${roommates.join(', ')}` : ' · Individual'}`,
        );
      }
    }
  } else {
    lines.push('  • Alojamento ainda por atribuir.');
  }

  lines.push('\n🪪 *CREDENCIAIS DO RECINTO:*');
  lines.push(
    `  • Montagem / Desmontagem: *${badgeStatus || 'Por pedir'}*${badgeRef ? ` (Ref/Passe: ${badgeRef})` : ''}`,
  );
  if (exhibitorBadgeStatus && exhibitorBadgeStatus !== 'Não aplicável') {
    lines.push(
      `  • Expositor: *${exhibitorBadgeStatus}*${exhibitorBadgeRef ? ` (Ref/Passe: ${exhibitorBadgeRef})` : ''}`,
    );
  }
  lines.push('\nBoa viagem e bom trabalho! 🛠️');
  return lines.join('\n').trim();
}

export async function openCredentialsMatrixModal(fid, fairDataFn, ctx) {
  const { $, $$, api, esc, fmtDate, modal, toast, openFairDetail } = ctx;
  let d = await fairDataFn(fid);

  const renderBody = () => {
    const model = buildCredentialsModel({
      fair: d.fair,
      team: d.fair_team || [],
      workers: d.workers || [],
      trucks: d.truck || [],
      transportDocs: d.fair_transport_doc || [],
    });

    const stateCls = (v) =>
      v === 'Emitido / Entregue'
        ? 'ok'
        : v === 'Submetido no Portal'
          ? 'sent'
          : v === 'Não aplicável'
            ? 'na'
            : 'todo';
    const sel = (cls, label, value) =>
      `<select class="${cls} cred-state" data-state="${stateCls(value)}"
        aria-label="${label}">${BADGE_STATUSES.map(
          (s) => `<option value="${s}"
        ${s === value ? 'selected' : ''}>${s}</option>`,
        ).join('')}</select>`;
    const allSel = (id, label) =>
      `<select class="cred-all" id="${id}" aria-label="${label}"><option value="">Aplicar a todos…</option>${BADGE_STATUSES.map((s) => `<option value="${s}">${s}</option>`).join('')}</select>`;
    const chip = (label, done, total) =>
      `<span class="cred-chip ${total && done === total ? 'ok' : ''}"><b>${done}/${total}</b> ${label}</span>`;
    return `
      <div class="cred-progress">
        <div class="cred-progress-bar"><i style="width:${model.completionPct}%"></i></div>
        <b>${model.completionPct}%</b>
        ${chip('Montagem', model.teamIssued, model.teamTotal)}
        ${chip('Expositor', model.exhibitorIssued, model.exhibitorTotal)}
        ${chip('Viaturas', model.trucksIssued, model.trucksTotal)}
      </div>

      <h4 class="cred-h">Equipa <small>${model.teamTotal} ${model.teamTotal === 1 ? 'pessoa' : 'pessoas'}</small></h4>
      <div class="cred-table-wrap">
        <table class="cred-grid">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Documento</th>
              <th><div class="cred-th">Montagem / Desmontagem ${allSel('credAllTeam', 'Aplicar estado de montagem a todos')}</div></th>
              <th><div class="cred-th">Passe Expositor ${allSel('credAllExh', 'Aplicar estado de expositor a todos')}</div></th>
            </tr>
          </thead>
          <tbody>
            ${
              model.teamRows.length
                ? model.teamRows
                    .map(
                      (r) => `
              <tr data-cred-team-id="${esc(r.teamRecordId)}" data-cred-exh-id="${esc(r.teamRecordId)}">
                <td><b>${esc(r.name)}</b><small>${esc([r.role, r.company].filter(Boolean).join(' · '))}</small></td>
                <td class="${r.docNumber === 'Sem doc.' ? 'muted' : ''}">${r.docNumber === 'Sem doc.' ? '—' : esc(r.docNumber)}</td>
                <td><div
                  class="cred-pair">${sel('cred-team-status', 'Estado da credencial de montagem', r.badgeStatus)}<input
                  type="text" class="cred-team-ref" value="${esc(r.badgeRef)}" placeholder="N.º passe"
                  aria-label="Número do passe de montagem"></div></td>
                <td><div
                  class="cred-pair">${sel('cred-exh-status', 'Estado do passe de expositor', r.exhibitorBadgeStatus)}<input
                  type="text" class="cred-exh-ref" value="${esc(r.exhibitorBadgeRef)}"
                  placeholder="N.º passe" aria-label="Número do passe de expositor"></div></td>
              </tr>
            `,
                    )
                    .join('')
                : '<tr><td colspan="4" class="empty">Sem equipa atribuída a esta feira.</td></tr>'
            }
          </tbody>
        </table>
      </div>

      <h4 class="cred-h">Viaturas <small>passes de acesso e descarga</small></h4>
      <div class="cred-table-wrap">
        <table class="cred-grid">
          <thead>
            <tr>
              <th>Viatura</th>
              <th>Motorista · Data</th>
              <th><div class="cred-th">Estado do passe ${allSel('credAllTruck', 'Aplicar estado a todas as viaturas')}</div></th>
              <th>Portão / Slot</th>
              <th>Ref. passe</th>
            </tr>
          </thead>
          <tbody>
            ${
              model.truckRows.length
                ? model.truckRows
                    .map(
                      (tr) => `
              <tr data-cred-truck-id="${esc(tr.truckId)}">
                <td><b>${esc(tr.company)}</b><small>${esc(tr.plate)}</small></td>
                <td>${esc(tr.driver)}<small>${tr.date ? fmtDate(tr.date) : '—'}</small></td>
                <td>${sel('cred-truck-status', 'Estado do passe da viatura', tr.passStatus)}</td>
                <td><input type="text" class="cred-truck-slot" value="${esc(tr.passSlot)}" placeholder="Porta 4 · 08h-10h"></td>
                <td><input type="text" class="cred-truck-ref" value="${esc(tr.passRef)}" placeholder="SLOT-441"></td>
              </tr>
            `,
                    )
                    .join('')
                : '<tr><td colspan="5" class="empty">Sem viaturas registadas nesta feira.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `;
  };

  modal(`
    <div class="modal-head">
      <div>
        <h3>🪪 Matriz de Credenciação & Passes · ${esc(d.fair?.name || 'Feira')}</h3>
        <small>Passes de montagem, expositor e viaturas. Usa "Aplicar a todos…" no cabeçalho de cada coluna.</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>
    <div id="credMatrixHost">${renderBody()}</div>
    <div class="modal-actions full" style="margin-top:14px">
      <button type="button" class="btn" data-close>Cancelar</button>
      <button type="button" class="btn primary" id="credSaveAllBtn">Guardar Credenciação</button>
    </div>
  `);

  const saveAll = async () => {
    const teamMap = new Map((d.fair_team || []).map((x) => [String(x.id), x]));
    const truckMap = new Map((d.truck || []).map((x) => [String(x.id), x]));
    const exhByTeamId = new Map();
    $$('tr[data-cred-exh-id]').forEach((row) => {
      const id = row.dataset.credExhId;
      exhByTeamId.set(String(id), {
        exhibitorBadgeStatus: row.querySelector('.cred-exh-status')?.value || 'Não aplicável',
        exhibitorBadgeRef: row.querySelector('.cred-exh-ref')?.value?.trim() || '',
      });
    });

    const ops = [];

    $$('tr[data-cred-team-id]').forEach((row) => {
      const id = row.dataset.credTeamId;
      const old = teamMap.get(String(id));
      if (!old) return;
      const badgeStatus = row.querySelector('.cred-team-status')?.value || 'Por pedir';
      const badgeRef = row.querySelector('.cred-team-ref')?.value?.trim() || '';
      const exh = exhByTeamId.get(String(id)) || {};
      ops.push(
        api('/records/fair_team/' + encodeURIComponent(id), {
          method: 'PATCH',
          json: {
            ...old,
            badgeType: 'Montagem / Desmontagem',
            badgeStatus,
            badgeRef,
            exhibitorBadgeStatus: exh.exhibitorBadgeStatus || 'Não aplicável',
            exhibitorBadgeRef: exh.exhibitorBadgeRef || '',
          },
        }),
      );
    });

    $$('tr[data-cred-truck-id]').forEach((row) => {
      const id = row.dataset.credTruckId;
      const old = truckMap.get(String(id));
      if (!old) return;
      const passStatus = row.querySelector('.cred-truck-status')?.value || 'Por pedir';
      const passSlot = row.querySelector('.cred-truck-slot')?.value?.trim() || '';
      const passRef = row.querySelector('.cred-truck-ref')?.value?.trim() || '';
      ops.push(
        api('/records/truck/' + encodeURIComponent(id), {
          method: 'PATCH',
          json: { ...old, passStatus, passSlot, passRef },
        }),
      );
    });

    await Promise.all(ops);
    toast('Matriz de credenciação guardada com sucesso!');
    d = await fairDataFn(fid);
    $('#credMatrixHost').innerHTML = renderBody();
    bindActions();
    if (openFairDetail) openFairDetail(fid);
  };

  const bindActions = () => {
    const host = $('#credMatrixHost');
    const paint = (el) => {
      el.dataset.state =
        el.value === 'Emitido / Entregue'
          ? 'ok'
          : el.value === 'Submetido no Portal'
            ? 'sent'
            : el.value === 'Não aplicável'
              ? 'na'
              : 'todo';
    };
    if (host)
      host.onchange = (e) => {
        const t = e.target;
        if (t.classList.contains('cred-state')) paint(t);
        const target = {
          credAllTeam: '.cred-team-status',
          credAllExh: '.cred-exh-status',
          credAllTruck: '.cred-truck-status',
        }[t.id];
        if (target && t.value) {
          $$(target).forEach((x) => {
            x.value = t.value;
            paint(x);
          });
          t.value = '';
        }
      };
    const saveBtn = $('#credSaveAllBtn');
    if (saveBtn) saveBtn.onclick = saveAll;
  };

  bindActions();
}

export async function openTravelAgencyAndItinerariesModal(fid, fairDataFn, ctx) {
  const { $, $$, esc, fmtDate, modal, toast } = ctx;
  const d = await fairDataFn(fid);
  const wm = new Map((d.workers || []).map((w) => [String(w.id), w]));
  const team = (d.fair_team || []).filter((t) => !t.archived);
  let activeTab = 'agency'; // 'agency' | 'individual'

  const renderContent = () => {
    const agencyText = buildTravelAgencyRequestText(
      {
        fair: d.fair,
        team,
        workers: d.workers || [],
        travels: d.travel || [],
      },
      fmtDate,
    );

    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <div style="display:flex;gap:6px">
          <button type="button" class="btn ${activeTab === 'agency' ? 'primary' : ''}" data-ti-tab="agency">✈️ Lista para Agência de Viagens</button>
          <button type="button" class="btn ${activeTab === 'individual' ? 'primary' : ''}" data-ti-tab="individual">🎫 Itinerário Individual por Trabalhador (${team.length})</button>
        </div>
      </div>

      ${
        activeTab === 'agency'
          ? `
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px">
            <small style="color:#475569">Lista nominal com Nome Completo, N.º de CC/Passaporte, Validades e Datas para enviar à agência:</small>
            <div style="display:flex;gap:6px">
              <button type="button" class="btn" id="tiCopyAgencyBtn">📋 Copiar para Email</button>
              <button type="button" class="btn primary" id="tiWaAgencyBtn">📲 Enviar via WhatsApp</button>
            </div>
          </div>
          <textarea id="tiAgencyTextarea" rows="20" style="width:100%;font:12px monospace;padding:10px;border:1px solid #cbd5e1;border-radius:6px;background:#fff">${esc(agencyText)}</textarea>
        </div>
      `
          : `
        <div style="max-height:400px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:8px;background:#fff">
          <table class="table" style="margin:0;width:100%;font-size:12px">
            <thead>
              <tr>
                <th>Trabalhador</th>
                <th>Viagens Atribuídas</th>
                <th>Hotel & Quarto</th>
                <th>Credencial</th>
                <th style="text-align:right">Enviar Itinerário</th>
              </tr>
            </thead>
            <tbody>
              ${
                team.length
                  ? team
                      .map((t) => {
                        const w = wm.get(String(t.workerId)) || {};
                        const wid = String(t.workerId);
                        const myTravels = (d.travel || []).filter((tr) =>
                          (tr.workerIds || [tr.workerId]).map(String).includes(wid),
                        );
                        const myStays = (d.accommodation || []).filter(
                          (s) =>
                            (s.workerIds || []).map(String).includes(wid) ||
                            (s.rooms || []).some((r) => (r.workerIds || []).map(String).includes(wid)),
                        );
                        return `
                  <tr>
                    <td><b>${esc(w.name || 'Trabalhador')}</b><br><small class="muted">${esc(t.role || w.role || '')}</small></td>
                    <td>${
                      myTravels.length
                        ? myTravels
                            .map(
                              (tr) => `<div>
                      <b>${esc(tr.type || 'Voo')}</b> · ${fmtDate(tr.date)} ${esc(tr.time || '')}</div>`,
                            )
                            .join('')
                        : '<span class="muted">Sem voo</span>'
                    }</td>
                    <td>${
                      myStays.length
                        ? myStays
                            .map((s) => {
                              const rm = (s.rooms || []).find((r) =>
                                (r.workerIds || []).map(String).includes(wid),
                              );
                              return `<div><b>${esc(s.hotel || 'Hotel')}</b>${rm ? ` · <span class="tag">${esc(rm.label)} (${esc(rm.type)})</span>` : ''}</div>`;
                            })
                            .join('')
                        : '<span class="muted">Sem hotel</span>'
                    }</td>
                    <td><span class="tag ${t.badgeStatus === 'Emitido / Entregue' ? 'good' : ''}">${esc(t.badgeStatus || 'Por pedir')}</span></td>
                    <td style="text-align:right;white-space:nowrap">
                      <button type="button" class="btn" style="padding:4px 8px;font-size:11px" data-ti-copy-worker="${esc(wid)}">📋 Copiar</button>
                      <button type="button" class="btn primary" style="padding:4px 8px;font-size:11px" data-ti-wa-worker="${esc(wid)}">📲 WhatsApp</button>
                    </td>
                  </tr>
                `;
                      })
                      .join('')
                  : '<tr><td colspan="5" class="empty">Sem elementos na equipa desta feira.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      `
      }
    `;
  };

  modal(`
    <div class="modal-head">
      <div>
        <h3>✈️ Agência de Viagens & Itinerários Individuais · ${esc(d.fair?.name || 'Feira')}</h3>
        <small>Exporta a lista de passageiros com documentos ou envia o bilhete/itinerário individual a cada elemento.</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>
    <div id="tiModalHost">${renderContent()}</div>
  `);

  const getWorkerText = (wid) => {
    const t = team.find((x) => String(x.workerId) === String(wid)) || {};
    const w = wm.get(String(wid)) || {};
    return buildWorkerItineraryText(
      {
        fair: d.fair,
        worker: w,
        role: t.role || w.role || '',
        badgeStatus: t.badgeStatus || 'Por pedir',
        badgeRef: t.badgeRef || '',
        travels: d.travel || [],
        stays: d.accommodation || [],
        workers: d.workers || [],
      },
      fmtDate,
    );
  };

  const bindEvents = () => {
    $$('[data-ti-tab]').forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.tiTab;
        $('#tiModalHost').innerHTML = renderContent();
        bindEvents();
      };
    });
    const copyAg = $('#tiCopyAgencyBtn');
    if (copyAg) {
      copyAg.onclick = async () => {
        const val = $('#tiAgencyTextarea')?.value || '';
        try {
          await navigator.clipboard.writeText(val);
          toast('Pedido para Agência de Viagens copiado!');
        } catch {
          toast('Copiado!');
        }
      };
    }
    const waAg = $('#tiWaAgencyBtn');
    if (waAg) {
      waAg.onclick = () => {
        const val = $('#tiAgencyTextarea')?.value || '';
        window.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(val), '_blank');
      };
    }
    $$('[data-ti-copy-worker]').forEach((btn) => {
      btn.onclick = async () => {
        const text = getWorkerText(btn.dataset.tiCopyWorker);
        try {
          await navigator.clipboard.writeText(text);
          toast('Itinerário individual copiado!');
        } catch {
          toast('Copiado!');
        }
      };
    });
    $$('[data-ti-wa-worker]').forEach((btn) => {
      btn.onclick = () => {
        const wid = btn.dataset.tiWaWorker;
        const w = wm.get(String(wid)) || {};
        const phone = String(w.phone || '')
          .replace(/[^0-9+]/g, '')
          .replace(/^\+/, '');
        const text = getWorkerText(wid);
        const url = phone
          ? `https://api.whatsapp.com/send?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(text)}`
          : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
        window.open(url, '_blank');
      };
    });
  };

  bindEvents();
}
