// Stand Logistics — Matriz de Credenciação no Recinto & Gerador de Viagens / Itinerários Individuais
import { BADGE_STATUSES } from './people/badges.js';
import {
  buildTravelAgencyRequestText,
  buildTravelQuoteRequestText,
  buildWorkerItineraryText,
} from './travel-comms-text.js';

export { buildTravelAgencyRequestText, buildWorkerItineraryText };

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
          : v === 'Pedido'
            ? 'requested'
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
    <div class="modal-actions full ctv-actions">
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
    const box = $('#modalContainer');
    if (box) delete box.dataset.dirty;
    toast('Matriz de credenciação guardada com sucesso!');
    d = await fairDataFn(fid);
    const host = $('#credMatrixHost');
    if (host) {
      host.innerHTML = renderBody();
      bindActions();
    }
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
            : el.value === 'Pedido'
              ? 'requested'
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
  const cars = (d.fair_transport_doc || []).filter(
    (v) => !v.archived && v.docType === 'support_van' && String(v.ownership || '').includes('Aluguer'),
  );
  let activeTab = 'quote'; // 'quote' | 'agency' | 'individual'
  let previewWorkerId = '';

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
        exhibitorBadgeStatus: t.exhibitorBadgeStatus || 'Não aplicável',
        exhibitorBadgeRef: t.exhibitorBadgeRef || '',
        travels: d.travel || [],
        stays: d.accommodation || [],
        vans: d.fair_transport_doc || [],
        workers: d.workers || [],
      },
      fmtDate,
    );
  };

  const renderContent = () => {
    const payload = {
      fair: d.fair,
      team,
      workers: d.workers || [],
      travels: d.travel || [],
      stays: d.accommodation || [],
      vans: d.fair_transport_doc || [],
    };
    const quoteText = buildTravelQuoteRequestText(payload, fmtDate);
    const agencyText = buildTravelAgencyRequestText(payload, fmtDate);
    const previewText = previewWorkerId ? getWorkerText(previewWorkerId) : '';
    const previewWorkerName = previewWorkerId ? wm.get(String(previewWorkerId))?.name || 'Trabalhador' : '';

    return `
      <div class="ux-row-between ctv-tabs-bar">
        <div class="ux-btn-row">
          <button type="button" class="btn ${activeTab === 'quote' ? 'primary' : ''}" data-ti-tab="quote">📩 Pedido de Cotação (Voos · Hotel · Carro)</button>
          <button type="button" class="btn ${activeTab === 'agency' ? 'primary' : ''}" data-ti-tab="agency">✈️ Lista Agência / Docs</button>
          <button type="button" class="btn ${activeTab === 'individual' ? 'primary' : ''}" data-ti-tab="individual">🎫 Itinerários Individuais (${team.length})</button>
        </div>
      </div>

      ${
        activeTab === 'quote'
          ? `
        <div class="ctv-agency-panel">
          <div class="ux-row-between ctv-agency-head">
            <small class="ctv-agency-hint">Pedido completo com Voos, Quartos de Hotel, Rent-a-car (com horários) e dados da equipa:</small>
            <div class="ux-btn-row">
              <button type="button" class="btn" id="tiCopyQuoteBtn">📋 Copiar Pedido</button>
              <button type="button" class="btn primary" id="tiWaQuoteBtn">📲 Enviar WhatsApp</button>
            </div>
          </div>
          <textarea id="tiQuoteTextarea" rows="20" class="ctv-agency-text">${esc(quoteText)}</textarea>
        </div>
      `
          : activeTab === 'agency'
            ? `
        <div class="ctv-agency-panel">
          <div class="ux-row-between ctv-agency-head">
            <small class="ctv-agency-hint">Lista nominal com Nome Completo, CC/Passaporte, Validades e Voos/Hotéis/Viaturas:</small>
            <div class="ux-btn-row">
              <button type="button" class="btn" id="tiCopyAgencyBtn">📋 Copiar para Email</button>
              <button type="button" class="btn primary" id="tiWaAgencyBtn">📲 Enviar via WhatsApp</button>
            </div>
          </div>
          <textarea id="tiAgencyTextarea" rows="20" class="ctv-agency-text">${esc(agencyText)}</textarea>
        </div>
      `
            : `
        <div class="ctv-table-scroll">
          <table class="table ctv-table">
            <thead>
              <tr>
                <th>Trabalhador</th>
                <th>Viagens / Mala</th>
                <th>Hotel & Quarto</th>
                <th>Rent-a-car</th>
                <th>Credencial</th>
                <th class="ux-right">Itinerário</th>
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
                        const myCars = cars.filter(
                          (c) =>
                            !(c.passengerIds || []).length ||
                            (c.passengerIds || []).map(String).includes(wid) ||
                            String(c.driverId || '') === wid,
                        );
                        return `
                  <tr>
                    <td><b>${esc(w.name || 'Trabalhador')}</b><br><small class="muted">${esc(t.role || w.role || '')}</small></td>
                    <td>${
                      myTravels.length
                        ? myTravels
                            .map((tr) => {
                              const bag = (tr.passengerBaggage || {})[wid];
                              return `<div><b>${esc(tr.type || 'Voo')}</b> · ${fmtDate(tr.date)} ${esc(tr.time || '')}${
                                bag ? ` <small>🧳 ${esc(bag)}</small>` : ''
                              }</div>`;
                            })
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
                    <td>${
                      myCars.length
                        ? myCars
                            .map(
                              (c) =>
                                `<div><b>${esc(c.rentalCompany || 'Carro')}</b> · ${fmtDate(c.pickupDate)} ${esc(c.pickupTime || '')}</div>`,
                            )
                            .join('')
                        : '<span class="muted">—</span>'
                    }</td>
                    <td><span class="tag ${t.badgeStatus === 'Emitido / Entregue' ? 'good' : ''}">${esc(t.badgeStatus || 'Por pedir')}</span></td>
                    <td class="ctv-send-cell">
                      <button type="button" class="btn ux-btn-mini" data-ti-preview="${esc(wid)}">👁️ Ver</button>
                      <button type="button" class="btn ux-btn-mini" data-ti-copy-worker="${esc(wid)}">📋 Copiar</button>
                      <button type="button" class="btn primary ux-btn-mini" data-ti-wa-worker="${esc(wid)}">📲 WhatsApp</button>
                    </td>
                  </tr>
                `;
                      })
                      .join('')
                  : '<tr><td colspan="6" class="empty">Sem elementos na equipa desta feira.</td></tr>'
              }
            </tbody>
          </table>
        </div>
        ${
          previewWorkerId
            ? `<div class="ctv-preview-box">
                <div class="ctv-preview-head">
                  <b>Pré-visualização · ${esc(previewWorkerName)}</b>
                  <button type="button" class="btn compact" id="tiClosePreviewBtn">Fechar pré-visualização</button>
                </div>
                <textarea rows="12" readonly class="ctv-agency-text">${esc(previewText)}</textarea>
              </div>`
            : ''
        }
      `
      }
    `;
  };

  modal(`
    <div class="modal-head">
      <div>
        <h3>✈️ Pedido de Cotação, Agência & Itinerários · ${esc(d.fair?.name || 'Feira')}</h3>
        <small>Gera o pedido unificado (voos, hotel e rent-a-car), a lista nominal para agência ou os itinerários individuais.</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>
    <div id="tiModalHost">${renderContent()}</div>
  `);

  const bindTextareaActions = (copyId, waId, textId, msg) => {
    const copyBtn = $(copyId);
    if (copyBtn) {
      copyBtn.onclick = async () => {
        const val = $(textId)?.value || '';
        try {
          await navigator.clipboard.writeText(val);
          toast(msg);
        } catch {
          toast('Copiado!');
        }
      };
    }
    const waBtn = $(waId);
    if (waBtn) {
      waBtn.onclick = () => {
        const val = $(textId)?.value || '';
        window.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(val), '_blank');
      };
    }
  };

  const bindEvents = () => {
    $$('[data-ti-tab]').forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.tiTab;
        $('#tiModalHost').innerHTML = renderContent();
        bindEvents();
      };
    });
    bindTextareaActions('#tiCopyQuoteBtn', '#tiWaQuoteBtn', '#tiQuoteTextarea', 'Pedido de cotação copiado!');
    bindTextareaActions(
      '#tiCopyAgencyBtn',
      '#tiWaAgencyBtn',
      '#tiAgencyTextarea',
      'Lista para Agência de Viagens copiada!',
    );
    $$('[data-ti-preview]').forEach((btn) => {
      btn.onclick = () => {
        previewWorkerId = btn.dataset.tiPreview;
        $('#tiModalHost').innerHTML = renderContent();
        bindEvents();
      };
    });
    if ($('#tiClosePreviewBtn')) {
      $('#tiClosePreviewBtn').onclick = () => {
        previewWorkerId = '';
        $('#tiModalHost').innerHTML = renderContent();
        bindEvents();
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
