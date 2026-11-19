// Stand Logistics — Registo de Não-Conformidades de Carga & Danos de Transporte (CMR)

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

export function formatCargoClaimOfficialSheet({ fair = {}, claim = {}, truck = {} } = {}) {
  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  return (
    `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Auto de Não-Conformidade de Carga - ${esc(fair.name || 'Feira')}</title>
  <style>
    body{font:12px/1.4 Arial,sans-serif;color:#0f172a;margin:0;padding:24px}
    .sheet{max-width:820px;margin:auto;border:1px solid #cbd5e1;padding:28px;border-radius:4px}
    .header{display:flex;justify-content:space-between;border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:16px}
    .title{font-size:20px;font-weight:800;color:#b91c1c;margin:0}
    .meta-box{display:grid;grid-template-columns:1fr 1fr;gap:12px;background:#f8fafc;padding:12px;border:1px solid #e2e8f0;margin-bottom:14px;border-radius:4px}
    .meta-item b{display:block;color:#64748b;font-size:10px;text-transform:uppercase}
    .meta-item span{font-size:13px;font-weight:600}
    .alert-box{background:#fef2f2;border:1px solid #fecaca;padding:12px;border-radius:4px;margin-bottom:14px}
    .alert-box b{color:#991b1b;display:block;font-size:13px}
    .sec-title{font-size:12px;font-weight:700;text-transform:uppercase;color:#334155;border-bottom:1px solid #cbd5e1;padding-bottom:4px;margin:16px 0 8px}
    .signatures{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:36px;padding-top:14px}
    .sig-line{border-top:1px solid #0f172a;padding-top:6px;font-size:11px}
    @media print{.no-print{display:none}@page{size:A4;margin:12mm}}
  </style>
</head>
<body>
  <div class="sheet">
    <div class="no-print" style="margin-bottom:16px;text-align:right">
      <button onclick="window.print()" style="padding:6px 14px;font-weight:600;background:#2563eb;color:#fff;border:none;border-radius:4px;cursor:pointer">🖨️ Imprimir / Guardar PDF</button>
    </div>
    <div class="header">
      <div>
        <h1 class="title">AUTO DE NÃO-CONFORMIDADE E SINISTRO DE TRANSPORTE</h1>
        <small style="color:#64748b;font-weight:700">STAND LOGISTICS · PROCESSO DE RECLAMAÇÃO CMR</small>
      </div>
      <div style="text-align:right">
        <b>Data:</b> ${esc(claim.incidentDate || new Date().toISOString().slice(0, 10))}<br>
        <small>Ref: ${esc(claim.id || 'INC-001')}</small>
      </div>
    </div>

    <div class="meta-box">
      <div class="meta-item"><b>Feira / Destino</b><span>${esc(fair.name || 'Feira')} (${esc(fair.city || '')})</span></div>
      <div class="meta-item"><b>Recinto / Cais de Descarga</b><span>${esc(fair.venue || 'Pavilhão do Recinto')}</span></div>
      <div class="meta-item"><b>Transportadora / Subcontratado</b><span>${esc(claim.carrier || truck.company || '—')}</span></div>
      <div class="meta-item"><b>Matrícula / Viatura</b><span>${esc(claim.plate || truck.plate || '—')}</span></div>
      <div class="meta-item"><b>Guia CMR / Carta de Porte</b><span>${esc(claim.cmrRef || '—')}</span></div>
      <div class="meta-item"><b>Condutor / Motorista</b><span>${esc(claim.driver || truck.driver || '—')}</span></div>
    </div>

    <div class="alert-box">
      <b>TIPO DE OCORRÊNCIA: ${esc(claim.incidentType)}</b>
      <p style="margin:4px 0 0;font-size:12px;color:#7f1d1d">
        ${
          claim.cmrReservationMade
            ? `✓ <b>RESERVA FORMAL REGISTADA NO CMR:</b> ` +
              `"${esc(claim.cmrReservationText || 'Averbadas reservas de danos na cópia da transportadora.')}"`
            : '⚠ SEM RESERVA NO CMR NO ATO DA DESCARGA (Comunicação imediata por via eletrónica).'
        }
      </p>
    </div>

    <div class="sec-title">1. Descrição Pormenorizada dos Danos & Causas Prováveis</div>
    <p
      style="font-size:12px;line-height:1.5;background:#fff;border:1px solid ` +
    `#e2e8f0;padding:10px;border-radius:4px;white-space:pre-wrap">${esc(claim.description || 'Danos observados na abertura do camião.')}</p>

    <div class="sec-title">2. Estruturas e Stands Afetados</div>
    <p style="font-size:12px">${esc(claim.affectedStands || 'Todos os stands transportados nesta viatura.')}</p>

    <div class="sec-title">3. Estimativa de Prejuízo Material / Mão de Obra de Reparação</div>
    <div style="font-size:14px;font-weight:700;color:#0f172a;background:#f8fafc;padding:10px;border:1px solid #e2e8f0">
      Valor Estimado dos Danos: €${(Number(claim.estimatedDamageEuro) || 0).toFixed(2)}
    </div>

    <p style="font-size:10px;color:#64748b;margin-top:20px">
      O presente auto destina-se a instruir o processo de sinistro ao abrigo da Convenção relativa ao Contrato de Transporte ` +
    `Internacional de Mercadorias por Estrada (CMR), para efeitos de regularização junto da seguradora da transportadora.
    </p>

    <div class="signatures">
      <div class="sig-line">
        <b>O Encarregado de Montagem / Recetor no Pavilhão:</b><br><br><br>
        Assinatura: _____________________________________
      </div>
      <div class="sig-line">
        <b>O Motorista / Representante da Transportadora:</b><br><br><br>
        Assinatura: _____________________________________
      </div>
    </div>
  </div>
</body>
</html>`
  );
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

    modal(`<div class="modal-head" style="background:#450a0a;color:#fff;border-bottom:none">
      <div>
        <h3 style="color:#fff">⚠️ Registo de Não-Conformidades & Danos de Carga</h3>
        <small style="color:#fca5a5">${esc(fair.name || 'Feira')} · Gestão de avarias, quebras no transporte e reservas no CMR</small>
      </div>
      <button class="btn" data-close style="color:#fff;border-color:#7f1d1d">Fechar</button>
    </div>
    <div style="padding:16px;max-height:78vh;overflow-y:auto">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:16px">
        <div style="background:#fef2f2;border:1px solid #fecaca;padding:10px;border-radius:6px">
          <small style="color:#991b1b;text-transform:uppercase;font-size:10px;font-weight:700">Sinistros / Ocorrências</small>
          <b style="font-size:20px;display:block;color:#b91c1c">${model.totalClaims}</b>
        </div>
        <div style="background:#fff7ed;border:1px solid #fed7aa;padding:10px;border-radius:6px">
          <small style="color:#9a3412;text-transform:uppercase;font-size:10px;font-weight:700">Processos Pendentes</small>
          <b style="font-size:20px;display:block;color:#c2410c">${model.pendingClaimsCount}</b>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:10px;border-radius:6px">
          <small style="color:#64748b;text-transform:uppercase;font-size:10px;font-weight:700">Prejuízo Material Estimado</small>
          <b style="font-size:20px;display:block;color:#0f172a">${euro(model.totalEstimatedPrejudice)}</b>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
        <h4 style="margin:0;font-size:14px;text-transform:uppercase;letter-spacing:.05em">Lista de Ocorrências e Danos</h4>
        <button class="btn primary danger" id="addClaimBtn" style="background:#b91c1c;border-color:#991b1b">+ Novo Registo de Dano / Sinistro</button>
      </div>

      <div style="display:grid;gap:10px">
        ${
          model.claims
            .map((c) => {
              return `<div style="background:#fff;border:1px solid #e2e8f0;border-left:4px solid #dc2626;border-radius:8px;padding:12px;box-shadow:0 1px 3px rgba(0,0,0,.04)">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px">
              <div>
                <b style="font-size:14px;color:#991b1b">${esc(c.incidentType)}</b>
                <span class="tag" style="background:#fee2e2;color:#991b1b;margin-left:6px">${esc(c.status)}</span>
                ${
                  c.cmrReservationMade
                    ? '<span class="tag" style="background:#dcfce7;color:#166534">✓ Reserva CMR Averbada</span>'
                    : '<span class="tag" style="background:#fef3c7;color:#92400e">⚠ Sem Reserva CMR</span>'
                }
              </div>
              <div style="display:flex;gap:4px">
                <button class="btn compact" data-claim-sheet="${esc(c.id)}" title="Gerar Auto Oficial A4 para Seguradora">🖨️ Auto A4</button>
                <button class="btn compact" data-claim-wa="${esc(c.id)}" title="Notificar Transportadora via WhatsApp">📲 WhatsApp</button>
                <button class="icon-btn" data-claim-edit="${esc(c.id)}" title="Editar">✏️</button>
                <button class="icon-btn danger" data-claim-del="${esc(c.id)}" title="Eliminar">🗑️</button>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin-top:10px;font-size:12px">
              <div>
                <span style="color:#64748b">Viatura / Matrícula:</span> <b>${esc(c.plate)}</b> (${esc(c.carrier)})
                <br><span style="color:#64748b">CMR:</span> <code>${esc(c.cmrRef)}</code> · Data: ${fmtDate(c.incidentDate)}
              </div>
              <div>
                <span style="color:#64748b">Prejuízo Estimado:</span> <b style="color:#b91c1c;font-size:13px">${euro(c.estimatedDamageEuro)}</b>
                ${c.affectedStands ? `<br><span style="color:#64748b">Stands:</span> ${esc(c.affectedStands)}` : ''}
              </div>
            </div>

            <div style="margin-top:8px;padding-top:8px;border-top:1px dashed #e2e8f0;font-size:12px;color:#334155">
              ${c.description ? `<b>Descrição:</b> ${esc(c.description)}` : ''}
              ${c.cmrReservationText ? `<div style="margin-top:4px;color:#991b1b;font-style:italic"><b>Texto da Reserva CMR:</b> "${esc(c.cmrReservationText)}"</div>` : ''}
            </div>
          </div>`;
            })
            .join('') ||
          '<div class="empty" style="padding:24px;text-align:center">Sem registos de danos ou não-conformidades de transporte.</div>'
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
    <form id="claimForm" class="form" style="padding:16px">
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

      <div class="full" style="background:#fef2f2;border:1px solid #fecaca;padding:10px;border-radius:6px">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-weight:700;color:#991b1b">
          <input type="checkbox" id="clmReservationChk" ${claim?.cmrReservationMade !== false ? 'checked' : ''}>
          <span>Foi lavrada reserva escrita no CMR antes do motorista sair?</span>
        </label>
        <label style="margin-top:6px">Texto exato escrito na Guia CMR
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
        <button class="btn primary danger" style="background:#b91c1c;border-color:#991b1b">Guardar Registo</button>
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
