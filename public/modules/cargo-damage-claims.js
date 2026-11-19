// Stand Logistics — Registo de Não-Conformidades de Carga & Danos de Transporte (CMR)
import { formatCargoClaimOfficialSheet } from './cargo-damage-claim-sheet.js';

export { formatCargoClaimOfficialSheet };

export const CLAIM_INCIDENT_TYPES = [
  'Danos Físicos na Carga / Quebra',
  'Carga Tombada / Mau Acondicionamento Rodoviário',
  'Molhado / Infiltração de Água no Reboque',
  'Falta de Volumes / Extravio Parcial',
  'Atraso Crítico na Entrega (Perda de Janela de Cais)',
  'Avaria Mecânica / Acidente Rodoviário',
];

export const CLAIM_STATUSES = [
  'Pendente / Em Peritagem',
  'Reclamação Enviada à Transportadora',
  'Indemnização Aceite / Acordo',
  'Sinistro Encerrado',
  'Rejeitado pela Seguradora',
];

export function buildCargoClaimsModel({ transportDocs = [], trucks = [], fair = {} } = {}) {
  const docs = (transportDocs || []).filter((d) => !d.archived && d.docType === 'cargo_damage_claim');
  const tMap = new Map((trucks || []).map((t) => [String(t.id), t]));

  const claims = docs.map((d) => {
    const tr = tMap.get(String(d.truckId)) || {};
    const estimatedDamageEuro = Number(d.estimatedDamageEuro || d.amount || 0);

    return {
      id: d.id,
      fairId: d.fairId,
      truckId: d.truckId || '',
      carrier: d.carrier || tr.company || 'Transportadora',
      plate: d.plate || tr.plate || 'Sem matrícula',
      driver: d.driver || tr.driver || '',
      cmrRef: d.cmrRef || d.ref || '—',
      incidentType: d.incidentType || 'Danos Físicos na Carga / Quebra',
      incidentDate: d.incidentDate || d.date || '',
      cmrReservationMade: d.cmrReservationMade !== false && d.cmrReservationMade !== '0',
      cmrReservationText: d.cmrReservationText || '',
      affectedStands: d.affectedStands || '',
      description: d.description || d.notes || '',
      estimatedDamageEuro,
      status: d.status || 'Pendente / Em Peritagem',
      reportedBy: d.reportedBy || 'Encarregado no Pavilhão',
      photosRef: d.photosRef || '',
    };
  });

  const totalEstimatedPrejudice = claims.reduce((s, c) => s + c.estimatedDamageEuro, 0);
  const pendingClaims = claims.filter((c) => c.status.includes('Pendente') || c.status.includes('Enviada'));

  return {
    fairName: fair.name || 'Feira',
    fairCity: fair.city || '',
    fairVenue: fair.venue || '',
    claims,
    totalClaims: claims.length,
    pendingClaimsCount: pendingClaims.length,
    totalEstimatedPrejudice,
  };
}

export function formatCargoClaimWhatsAppText({ fair = {}, claim = {}, truck = {} } = {}) {
  const lines = [];
  lines.push(`🚨 *COMUNICAÇÃO DE SINISTRO / RESERVA DE CARGA — ${fair.name || 'Feira'}*`);
  lines.push(`📍 *Local da Descarga:* ${[fair.venue, fair.city].filter(Boolean).join(' · ')}`);
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  lines.push(`🚛 *Transportadora:* ${claim.carrier || truck.company || 'Transporte'}`);
  lines.push(`🏷️ *Viatura / Matrícula:* ${claim.plate || truck.plate || '—'}`);
  lines.push(`📄 *Guia CMR N.º:* ${claim.cmrRef || '—'}`);
  lines.push(`⚠️ *Tipo de Não-Conformidade:* *${claim.incidentType}*`);
  lines.push(`📅 *Data da Ocorrência:* ${claim.incidentDate || 'Hoje'}`);

  if (claim.cmrReservationMade) {
    lines.push(`✍️ *Reserva no CMR:* *SIM, foi lavrada reserva escrita na guia.*`);
    if (claim.cmrReservationText) lines.push(`📝 *Texto da Reserva:* _"${claim.cmrReservationText}"_`);
  } else {
    lines.push(`⚠️ *Reserva no CMR:* Não foi possível averbar no momento.`);
  }

  if (claim.affectedStands) lines.push(`🏛️ *Stands / Estruturas Afetadas:* ${claim.affectedStands}`);
  if (claim.description) lines.push(`🔎 *Detalhe dos Danos:* ${claim.description}`);
  if (claim.estimatedDamageEuro > 0)
    lines.push(`💶 *Prejuízo Estimado:* €${claim.estimatedDamageEuro.toFixed(2)}`);

  lines.push(
    '\n_Solicitamos abertura imediata de processo de peritagem junto da vossa companhia de seguros (CMR). Fotografias comprobatórias disponíveis._',
  );
  return lines.join('\n');
}

export async function openCargoDamageClaimsModal(fid, initialTruckId = '', fairDataFn, ctx) {
  const { $, $$, esc, euro, fmtDate, api, modal, closeModal, toast, openFairDetail } = ctx;
  const d = await fairDataFn(fid);
  const fair = d.fair || {};
  let rawDocs = d.fair_transport_doc || [];
  const trucks = d.truck || [];

  const renderModal = () => {
    const model = buildCargoClaimsModel({
      transportDocs: rawDocs,
      trucks,
      fair,
    });

    modal(`<div class="modal-head cdc-head">
      <div>
        <h3 class="cdc-head-title">⚠️ Registo de Não-Conformidades & Danos de Carga</h3>
        <small class="cdc-head-sub">${esc(fair.name || 'Feira')} · Gestão de avarias, quebras no transporte e reservas no CMR</small>
      </div>
      <button class="btn cdc-head-close" data-close>Fechar</button>
    </div>
    <div class="cdc-body">
      <div class="cdc-kpis">
        <div class="cdc-box-red">
          <small class="cdc-kpi-label-red">Sinistros / Ocorrências</small>
          <b class="cdc-kpi-val-red">${model.totalClaims}</b>
        </div>
        <div class="cdc-kpi-orange">
          <small class="cdc-kpi-label-orange">Processos Pendentes</small>
          <b class="cdc-kpi-val-orange">${model.pendingClaimsCount}</b>
        </div>
        <div class="cdc-kpi-gray">
          <small class="cdc-kpi-label-gray">Prejuízo Material Estimado</small>
          <b class="cdc-kpi-val-gray">${euro(model.totalEstimatedPrejudice)}</b>
        </div>
      </div>

      <div class="cdc-toolbar">
        <h4 class="cdc-list-title">Lista de Ocorrências e Danos</h4>
        <button class="btn primary danger cdc-btn-danger" id="addClaimBtn">+ Novo Registo de Dano / Sinistro</button>
      </div>

      <div class="cdc-list">
        ${
          model.claims
            .map((c) => {
              return `<div class="cdc-card">
            <div class="cdc-card-head">
              <div>
                <b class="cdc-type">${esc(c.incidentType)}</b>
                <span class="tag cdc-tag-status">${esc(c.status)}</span>
                ${
                  c.cmrReservationMade
                    ? '<span class="tag cdc-tag-ok">✓ Reserva CMR Averbada</span>'
                    : '<span class="tag cdc-tag-warn">⚠ Sem Reserva CMR</span>'
                }
              </div>
              <div class="cdc-actions">
                <button class="btn compact" data-claim-sheet="${esc(c.id)}" title="Gerar Auto Oficial A4 para Seguradora">🖨️ Auto A4</button>
                <button class="btn compact" data-claim-wa="${esc(c.id)}" title="Notificar Transportadora via WhatsApp">📲 WhatsApp</button>
                <button class="icon-btn" data-claim-edit="${esc(c.id)}" title="Editar">✏️</button>
                <button class="icon-btn danger" data-claim-del="${esc(c.id)}" title="Eliminar">🗑️</button>
              </div>
            </div>

            <div class="cdc-details">
              <div>
                <span class="cdc-muted">Viatura / Matrícula:</span> <b>${esc(c.plate)}</b> (${esc(c.carrier)})
                <br><span class="cdc-muted">CMR:</span> <code>${esc(c.cmrRef)}</code> · Data: ${fmtDate(c.incidentDate)}
              </div>
              <div>
                <span class="cdc-muted">Prejuízo Estimado:</span> <b class="cdc-amount">${euro(c.estimatedDamageEuro)}</b>
                ${c.affectedStands ? `<br><span class="cdc-muted">Stands:</span> ${esc(c.affectedStands)}` : ''}
              </div>
            </div>

            <div class="cdc-desc">
              ${c.description ? `<b>Descrição:</b> ${esc(c.description)}` : ''}
              ${c.cmrReservationText ? `<div class="cdc-reservation"><b>Texto da Reserva CMR:</b> "${esc(c.cmrReservationText)}"</div>` : ''}
            </div>
          </div>`;
            })
            .join('') ||
          '<div class="empty cdc-empty">Sem registos de danos ou não-conformidades de transporte.</div>'
        }
      </div>
    </div>`);

    $('#addClaimBtn').onclick = () => openClaimEditor(null, initialTruckId);

    $$('[data-claim-sheet]').forEach((btn) => {
      btn.onclick = () => {
        const cid = btn.dataset.claimSheet;
        const target = model.claims.find((c) => c.id === cid);
        if (!target) return;
        const tr = trucks.find((t) => String(t.id) === String(target.truckId)) || {};
        const html = formatCargoClaimOfficialSheet({ fair, claim: target, truck: tr });
        const w = window.open('about:blank', '_blank');
        if (!w) return toast('Janela bloqueada pelo navegador');
        w.document.open();
        w.document.write(html);
        w.document.close();
        const pb = w.document.querySelector('.no-print button');
        if (pb) pb.onclick = () => w.print();
      };
    });

    $$('[data-claim-wa]').forEach((btn) => {
      btn.onclick = () => {
        const cid = btn.dataset.claimWa;
        const target = model.claims.find((c) => c.id === cid);
        if (!target) return;
        const tr = trucks.find((t) => String(t.id) === String(target.truckId)) || {};
        const text = formatCargoClaimWhatsAppText({ fair, claim: target, truck: tr });
        window.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(text), '_blank');
      };
    });

    $$('[data-claim-edit]').forEach((btn) => {
      btn.onclick = () => {
        const cid = btn.dataset.claimEdit;
        const target = model.claims.find((c) => c.id === cid);
        if (target) openClaimEditor(target);
      };
    });

    $$('[data-claim-del]').forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm('Eliminar este registo de dano / sinistro?')) return;
        await api('/records/fair_transport_doc/' + encodeURIComponent(btn.dataset.claimDel), {
          method: 'DELETE',
        });
        toast('Registo eliminado');
        const updated = await fairDataFn(fid);
        rawDocs = updated.fair_transport_doc || [];
        renderModal();
      };
    });
  };

  const openClaimEditor = (claim = null, presetTruckId = '') => {
    const selTruckId = claim?.truckId || presetTruckId || '';
    const today = new Date().toISOString().slice(0, 10);

    modal(`<div class="modal-head">
      <h3>${claim ? 'Editar Ocorrência de Dano de Carga' : 'Novo Registo de Dano / Sinistro de Transporte'}</h3>
      <button class="btn" data-close>Fechar</button>
    </div>
    <form id="claimForm" class="form cdc-form">
      <label>Camião / Viatura Envolvida
        <select id="clmTruck">
          <option value="">(Transporte Geral / Sem viatura específica)</option>
          ${trucks
            .map(
              (t) => `<option value="${esc(t.id)}"
            ${String(t.id) === String(selTruckId) ? 'selected' : ''}>${esc(t.company || t.type || 'Viatura')} (${esc(t.plate || 'Sem matrícula')})</option>`,
            )
            .join('')}
        </select>
      </label>
      <label>Tipo de Não-Conformidade
        <select id="clmType">
          ${CLAIM_INCIDENT_TYPES.map((it) => `<option ${it === (claim?.incidentType || '') ? 'selected' : ''}>${it}</option>`).join('')}
        </select>
      </label>
      <label>Data da Ocorrência
        <input id="clmDate" type="date" value="${claim?.incidentDate || today}" required>
      </label>
      <label>N.º de Guia CMR / Carta de Porte
        <input id="clmCmr" value="${esc(claim?.cmrRef || '')}" placeholder="Ex: CMR 45892 / Guia 102/2026">
      </label>
      <label>Prejuízo Estimado (€)
        <input id="clmAmount" type="number" step="0.01" value="${claim?.estimatedDamageEuro || ''}" placeholder="Ex: 850.00">
      </label>
      <label>Estado do Processo
        <select id="clmStatus">
          ${CLAIM_STATUSES.map((st) => `<option ${st === (claim?.status || '') ? 'selected' : ''}>${st}</option>`).join('')}
        </select>
      </label>

      <div class="full cdc-box-red">
        <label class="cdc-chk-label">
          <input type="checkbox" id="clmReservationChk" ${claim?.cmrReservationMade !== false ? 'checked' : ''}>
          <span>Foi lavrada reserva escrita no CMR antes do motorista sair?</span>
        </label>
        <label class="cdc-label-gap">Texto exato escrito na Guia CMR
          <input id="clmReservationText" value="${esc(claim?.cmrReservationText || '')}" placeholder="Ex: Reservas: 2 paletes tombadas, painéis riscados e cantos esmagados.">
        </label>
      </div>

      <label class="full">Stands / Projetos Afetados
        <input id="clmStands" value="${esc(claim?.affectedStands || '')}" placeholder="Ex: Stand Hall 4 / B12 (Revigrés) - Painéis lacados">
      </label>
      <label class="full">Descrição dos Danos & Circunstâncias
        <textarea id="clmDesc" rows="3"
          placeholder="Descrever como foi encontrada a carga ao abrir o camião, embalagens partidas, água no piso, etc."
          required>${esc(claim?.description || '')}</textarea>
      </label>

      <div class="modal-actions full">
        <button type="button" class="btn" data-close>Cancelar</button>
        <button class="btn primary danger cdc-btn-danger">Guardar Registo</button>
      </div>
    </form>`);

    $('#claimForm').onsubmit = async (e) => {
      e.preventDefault();
      const trId = $('#clmTruck').value;
      const matchedTruck = trucks.find((t) => String(t.id) === String(trId)) || {};

      const payload = {
        fairId: fid,
        docType: 'cargo_damage_claim',
        truckId: trId,
        carrier: matchedTruck.company || '',
        plate: matchedTruck.plate || '',
        driver: matchedTruck.driver || '',
        incidentType: $('#clmType').value,
        incidentDate: $('#clmDate').value,
        cmrRef: $('#clmCmr').value.trim(),
        estimatedDamageEuro: Number($('#clmAmount').value || 0),
        status: $('#clmStatus').value,
        cmrReservationMade: $('#clmReservationChk').checked,
        cmrReservationText: $('#clmReservationText').value.trim(),
        affectedStands: $('#clmStands').value.trim(),
        description: $('#clmDesc').value.trim(),
      };

      if (claim?.id) {
        await api('/records/fair_transport_doc/' + encodeURIComponent(claim.id), {
          method: 'PATCH',
          json: payload,
        });
        toast('Registo de dano atualizado');
      } else {
        await api('/records/fair_transport_doc', { method: 'POST', json: payload });
        toast('Registo de dano gravado');
      }
      closeModal();
      const updated = await fairDataFn(fid);
      rawDocs = updated.fair_transport_doc || [];
      renderModal();
    };
  };

  renderModal();
}
