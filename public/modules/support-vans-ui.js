// Stand Logistics — Gestão de Carrinhas de Apoio, Furgões de Aluguer & Rotas de Equipa

export const VAN_TYPES = [
  'Furgão 3.5t Carga L3H2 (3 Lugares)',
  'Furgão 3.5t Carga L4H3 / Maxi (3 Lugares)',
  'Carrinha Mista / 6 Lugares + Carga',
  'Minibus 9 Lugares (Transporte de Equipa)',
  'Viatura Ligeira / Carro de Apoio (5 Lugares)',
];

export const VAN_OWNERSHIP_TYPES = ['Própria da Empresa', 'Aluguer (Rent-a-Car)'];

export function buildSupportVansModel({ transportDocs = [], workers = [], team = [], fair = {} } = {}) {
  const docs = (transportDocs || []).filter((d) => !d.archived && d.docType === 'support_van');
  const wm = new Map((workers || []).map((w) => [String(w.id), w]));
  const teamSet = new Set((team || []).map((tm) => String(tm.workerId)));

  const vans = docs.map((d) => {
    const passengerIds = Array.isArray(d.passengerIds)
      ? d.passengerIds
      : d.passengerIds
        ? String(d.passengerIds).split(',')
        : [];
    const passengers = passengerIds.map((id) => wm.get(String(id))).filter(Boolean);
    const driver = wm.get(String(d.driverId)) || { name: d.driverName || 'Sem condutor' };
    const coDriver = wm.get(String(d.coDriverId)) || (d.coDriverName ? { name: d.coDriverName } : null);

    const maxSeats = Number(
      d.maxSeats ||
        (String(d.vanType).includes('9 Lugares')
          ? 9
          : String(d.vanType).includes('6 Lugares')
            ? 6
            : String(d.vanType).includes('5 Lugares')
              ? 5
              : 3),
    );
    const totalOccupants = 1 + passengers.length; // Condutor + passageiros
    const isOverCapacity = totalOccupants > maxSeats;

    return {
      id: d.id,
      plate: d.plate || 'Sem matrícula',
      vanType: d.vanType || 'Furgão 3.5t Carga L3H2 (3 Lugares)',
      ownership: d.ownership || 'Própria da Empresa',
      rentalCompany: d.rentalCompany || '',
      rentalRef: d.rentalRef || d.ref || '',
      rentalCost: Number(d.rentalCost || 0),
      pickupLocation: d.pickupLocation || 'Sede / Armazém',
      pickupDate: d.pickupDate || '',
      returnLocation: d.returnLocation || 'Sede / Armazém',
      returnDate: d.returnDate || '',
      driverId: d.driverId || '',
      driverName: driver.name,
      driverPhone: driver.phone || d.driverPhone || '',
      coDriverId: d.coDriverId || '',
      coDriverName: coDriver?.name || '',
      passengerIds,
      passengers,
      maxSeats,
      totalOccupants,
      isOverCapacity,
      route: d.route || `Portugal → ${fair.city || 'Recinto'}`,
      fuelCard: d.fuelCard || '',
      notes: d.notes || '',
    };
  });

  const totalSeats = vans.reduce((s, v) => s + v.maxSeats, 0);
  const totalTraveling = vans.reduce((s, v) => s + v.totalOccupants, 0);
  const totalRentalCosts = vans.reduce((s, v) => s + v.rentalCost, 0);

  return {
    fairName: fair.name || 'Feira',
    vans,
    totalVans: vans.length,
    totalSeats,
    totalTraveling,
    totalRentalCosts,
    teamWorkers: workers.filter((w) => teamSet.has(String(w.id))),
  };
}

export function formatSupportVanWhatsAppTrip({ fair = {}, van = {} } = {}) {
  const lines = [];
  lines.push(`🚐 *GUIA DE VIAGEM & ROTA — ${fair.name || 'Feira'}*`);
  lines.push(`🚙 *Viatura:* ${van.plate} (${van.vanType})`);
  if (van.ownership === 'Aluguer (Rent-a-Car)') {
    lines.push(
      `🏷️ *Aluguer:* ${van.rentalCompany || 'Rent-a-Car'} (Contrato / Ref: \`${van.rentalRef || '—'}\`)`,
    );
    if (van.pickupLocation) lines.push(`📍 *Levantamento:* ${van.pickupLocation} [${van.pickupDate || '—'}]`);
    if (van.returnLocation) lines.push(`🔄 *Devolução:* ${van.returnLocation} [${van.returnDate || '—'}]`);
  }
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  lines.push(`🛣️ *Itinerário / Rota:* ${van.route || 'Ida e Volta'}`);
  lines.push(
    `👮 *Condutor Principal:* *${van.driverName}* ${van.driverPhone ? `(📞 ${van.driverPhone})` : ''}`,
  );
  if (van.coDriverName) lines.push(`👥 *Segundo Condutor:* ${van.coDriverName}`);

  if (van.passengers && van.passengers.length) {
    lines.push(`👥 *Passageiros a Bordo (${van.passengers.length}):*`);
    van.passengers.forEach((p) => {
      lines.push(`  • ${p.name} ${p.phone ? `(${p.phone})` : ''}`);
    });
  } else {
    lines.push(`👥 *Passageiros:* Apenas condutor / Transporte exclusivo de carga/ferramentas.`);
  }

  if (van.fuelCard) lines.push(`💳 *Cartão Frota / Portagens:* ${van.fuelCard}`);
  if (van.notes) lines.push(`📝 *Instruções:* ${van.notes}`);

  lines.push('\n_Boa viagem a toda a equipa e condução prudente!_');
  return lines.join('\n');
}

export async function openSupportVansModal(fid, fairDataFn, ctx) {
  const { $, $$, esc, euro, fmtDate, api, modal, closeModal, toast, openFairDetail } = ctx;
  const d = await fairDataFn(fid);
  const fair = d.fair || {};
  let rawDocs = d.fair_transport_doc || [];
  const workers = d.workers || [];
  const team = d.fair_team || [];
  let vanTab = 'own';
  const isRent = (v) => String(v.ownership || '').includes('Aluguer');

  const renderModal = () => {
    const model = buildSupportVansModel({
      transportDocs: rawDocs,
      workers,
      team,
      fair,
    });

    modal(`<div class="modal-head">
      <div>
        <h3>🚐 Gestão de Carrinhas de Apoio & Rotas de Equipa</h3>
        <small>${esc(fair.name || 'Feira')} · Furgões próprios, viaturas de aluguer e passageiros atribuídos</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>
    <div style="padding:16px;max-height:78vh;overflow-y:auto">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:16px">
        <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:10px;border-radius:6px">
          <small style="color:#64748b;text-transform:uppercase;font-size:10px;font-weight:700">Viaturas de Apoio</small>
          <b style="font-size:20px;display:block">${model.totalVans}</b>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:10px;border-radius:6px">
          <small style="color:#64748b;text-transform:uppercase;font-size:10px;font-weight:700">Lotação / Pessoas em Rota</small>
          <b style="font-size:20px;display:block;color:#2563eb">${model.totalTraveling} / ${model.totalSeats} lugares</b>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:10px;border-radius:6px">
          <small style="color:#64748b;text-transform:uppercase;font-size:10px;font-weight:700">Custos de Rent-a-Car</small>
          <b style="font-size:18px;display:block;color:#0f172a">${euro(model.totalRentalCosts)}</b>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
        <div class="van-tabs"><button type="button" class="${vanTab === 'own' ? 'active' : ''}"
          data-van-tab="own">🚐 Carrinhas próprias (${model.vans.filter((v) => !isRent(v)).length})</button><button
          type="button" class="${vanTab === 'rent' ? 'active' : ''}"
          data-van-tab="rent">🔑 Rent-a-Car (${model.vans.filter(isRent).length})</button></div>
        <button class="btn primary" id="addVanBtn">${vanTab === 'rent' ? '+ Novo aluguer Rent-a-Car' : '+ Nova carrinha própria'}</button>
      </div>

      <div style="display:grid;gap:10px">
        ${
          model.vans
            .filter((v) => (vanTab === 'rent') === isRent(v))
            .map((v) => {
              return `<div style="background:#fff;border:1px solid ${v.isOverCapacity ? '#f87171' : '#e2e8f0'};border-radius:8px;padding:12px;box-shadow:0 1px 3px rgba(0,0,0,.04)">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px">
              <div>
                <b style="font-size:15px;color:#0f172a">${esc(v.plate)}</b>
                <span class="tag" style="background:#f1f5f9;margin-left:6px">${esc(v.vanType)}</span>
                <span class="tag"
                  style="background:${v.ownership.includes('Aluguer') ? '#fef3c7' : '#e0e7ff'};color:${v.ownership.includes('Aluguer') ? '#92400e' : '#3730a3'}">${esc(v.ownership)}</span>
                ${v.isOverCapacity ? '<span class="tag danger">⚠ Lotação Excedida</span>' : ''}
              </div>
              <div style="display:flex;gap:4px">
                <button class="btn compact" data-wa-van="${esc(v.id)}" title="Enviar Roteiro por WhatsApp">📲 Rota WhatsApp</button>
                <button class="icon-btn" data-edit-van="${esc(v.id)}" title="Editar">✏️</button>
                <button class="icon-btn danger" data-del-van="${esc(v.id)}" title="Eliminar">🗑️</button>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-top:10px;font-size:12px">
              <div>
                <span style="color:#64748b">Condutor:</span> <b>${esc(v.driverName)}</b>
                ${v.driverPhone ? `<br><a href="tel:${esc(v.driverPhone)}" style="color:#2563eb;text-decoration:none">📞 ${esc(v.driverPhone)}</a>` : ''}
                ${v.coDriverName ? `<br><span style="color:#64748b">2º Condutor:</span> ${esc(v.coDriverName)}` : ''}
              </div>
              <div>
                <span style="color:#64748b">Itinerário / Rota:</span>
                <b>${esc(v.route)}</b>
                ${v.fuelCard ? `<br><small style="color:#64748b">💳 ${esc(v.fuelCard)}</small>` : ''}
              </div>
              ${
                v.ownership.includes('Aluguer')
                  ? `
              <div>
                <span style="color:#64748b">Rent-a-Car:</span> <b>${esc(v.rentalCompany || '—')}</b> (${euro(v.rentalCost)})
                <br><small>Lev.: ${esc(v.pickupLocation)} (${fmtDate(v.pickupDate)})</small>
                <br><small>Dev.: ${esc(v.returnLocation)} (${fmtDate(v.returnDate)})</small>
              </div>`
                  : ''
              }
            </div>

            <div style="margin-top:10px;padding-top:8px;border-top:1px dashed #e2e8f0;font-size:12px">
              <span style="color:#64748b">Passageiros Atribuídos (${v.passengers.length}):</span>
              <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px">
                ${
                  v.passengers
                    .map(
                      (p) => `
                  <span style="background:#f1f5f9;border:1px solid #cbd5e1;padding:2px 8px;border-radius:12px;font-size:11px">
                    👤 <b>${esc(p.name)}</b> <small style="color:#64748b">${esc(p.role || '')}</small>
                  </span>
                `,
                    )
                    .join('') ||
                  '<span style="color:#94a3b8;font-style:italic">Nenhum passageiro adicional (apenas condutor).</span>'
                }
              </div>
            </div>

            ${v.notes ? `<div style="margin-top:8px;font-size:11px;color:#64748b;background:#f8fafc;padding:6px;border-radius:4px">📝 ${esc(v.notes)}</div>` : ''}
          </div>`;
            })
            .join('') ||
          `<div class="empty"
            style="padding:24px;text-align:center">${vanTab === 'rent' ? 'Nenhum aluguer Rent-a-Car registado nesta Feira.' : 'Nenhuma carrinha própria registada nesta Feira.'}</div>`
        }
      </div>
    </div>`);

    $('#addVanBtn').onclick = () =>
      openVanEditor(null, vanTab === 'rent' ? 'Aluguer (Rent-a-Car)' : 'Própria da Empresa');
    $$('[data-van-tab]').forEach((b) => {
      b.onclick = () => {
        vanTab = b.dataset.vanTab;
        renderModal();
      };
    });

    $$('[data-wa-van]').forEach((btn) => {
      btn.onclick = () => {
        const vid = btn.dataset.waVan;
        const target = model.vans.find((v) => v.id === vid);
        if (!target) return;
        const text = formatSupportVanWhatsAppTrip({ fair, van: target });
        window.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(text), '_blank');
      };
    });

    $$('[data-edit-van]').forEach((btn) => {
      btn.onclick = () => {
        const vid = btn.dataset.editVan;
        const target = model.vans.find((v) => v.id === vid);
        if (target) openVanEditor(target);
      };
    });

    $$('[data-del-van]').forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm('Eliminar esta carrinha de apoio?')) return;
        await api('/records/fair_transport_doc/' + encodeURIComponent(btn.dataset.delVan), {
          method: 'DELETE',
        });
        toast('Carrinha eliminada');
        const updated = await fairDataFn(fid);
        rawDocs = updated.fair_transport_doc || [];
        renderModal();
      };
    });
  };

  const openVanEditor = (van = null, presetOwnership = '') => {
    const selectedPassengerSet = new Set(van?.passengerIds || []);

    modal(`<div class="modal-head">
      <h3>${van ? 'Editar Carrinha de Apoio' : 'Nova Carrinha de Apoio / Furgão'}</h3>
      <button class="btn" data-close>Fechar</button>
    </div>
    <form id="vanForm" class="form" style="padding:16px">
      <label>Matrícula / Identificação
        <input id="vanPlate" value="${esc(van?.plate || '')}" placeholder="Ex: 45-XP-89" required>
      </label>
      <label>Tipo de Viatura
        <select id="vanType">
          ${VAN_TYPES.map((vt) => `<option ${vt === (van?.vanType || '') ? 'selected' : ''}>${vt}</option>`).join('')}
        </select>
      </label>
      <label>Regime / Propriedade
        <select id="vanOwnership">
          ${VAN_OWNERSHIP_TYPES.map((ot) => `<option ${ot === (van?.ownership || presetOwnership) ? 'selected' : ''}>${ot}</option>`).join('')}
        </select>
      </label>
      <label>Condutor Principal
        <select id="vanDriver">
          <option value="">(Selecionar da equipa)</option>
          ${workers.map((w) => `<option value="${esc(w.id)}" ${String(w.id) === String(van?.driverId) ? 'selected' : ''}>${esc(w.name)} (${esc(w.role || 'Trabalhador')})</option>`).join('')}
        </select>
      </label>
      <label>Segundo Condutor (Opcional)
        <select id="vanCoDriver">
          <option value="">(Nenhum)</option>
          ${workers.map((w) => `<option value="${esc(w.id)}" ${String(w.id) === String(van?.coDriverId) ? 'selected' : ''}>${esc(w.name)} (${esc(w.role || 'Trabalhador')})</option>`).join('')}
        </select>
      </label>
      <label>Itinerário / Rota Prevista
        <input id="vanRoute" value="${esc(van?.route || `Portugal → ${fair.city || 'Recinto'}`)}" placeholder="Ex: Lisboa → Madrid → Paris">
      </label>

      <!-- Campos de Rent-a-Car -->
      <div id="rentalFields" class="full"
        style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;background:#f8fafc;border:1px solid #e2e8f0;padding:10px;border-radius:6px">
        <label>Empresa de Rent-a-Car
          <input id="vanRentalCo" value="${esc(van?.rentalCompany || '')}" placeholder="Ex: Sixt, Europcar, Hertz">
        </label>
        <label>Ref. Contrato / Voucher
          <input id="vanRentalRef" value="${esc(van?.rentalRef || '')}" placeholder="Ex: VOUCHER-9981">
        </label>
        <label>Custo do Aluguer (€)
          <input id="vanRentalCost" type="number" step="0.01" value="${van?.rentalCost || ''}" placeholder="Ex: 480.00">
        </label>
        <label>Levantamento (Local / Data)
          <input id="vanPickupLoc" value="${esc(van?.pickupLocation || '')}" placeholder="Ex: Aeroporto Lisboa">
          <input id="vanPickupDate" type="date" value="${van?.pickupDate || ''}" style="margin-top:4px">
        </label>
        <label>Devolução (Local / Data)
          <input id="vanReturnLoc" value="${esc(van?.returnLocation || '')}" placeholder="Ex: Aeroporto Lisboa">
          <input id="vanReturnDate" type="date" value="${van?.returnDate || ''}" style="margin-top:4px">
        </label>
      </div>

      <label class="full">Passageiros Atribuídos a esta Carrinha
        <div class="bulk-list compact" style="max-height:160px;overflow-y:auto;border:1px solid #cbd5e1;padding:8px;border-radius:6px">
          ${workers
            .map(
              (w) => `
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
              <input type="checkbox" class="van-passenger-chk" value="${esc(w.id)}" ${selectedPassengerSet.has(String(w.id)) ? 'checked' : ''}>
              <span><b>${esc(w.name)}</b> <small style="color:#64748b">${esc(w.role || '')}</small></span>
            </label>
          `,
            )
            .join('')}
        </div>
      </label>

      <label class="full">Cartão Combustível / Via Verde / Notas
        <textarea id="vanNotes" rows="2" placeholder="Ex: Cartão Galp Frota n.º 1234, dispositivo Via Verde europeu...">${esc(van?.notes || '')}</textarea>
      </label>

      <div class="modal-actions full">
        <button type="button" class="btn" data-close>Cancelar</button>
        <button class="btn primary">Guardar Carrinha</button>
      </div>
    </form>`);

    const toggleRental = () => {
      const isRental = $('#vanOwnership').value.includes('Aluguer');
      $('#rentalFields').style.display = isRental ? 'grid' : 'none';
    };
    $('#vanOwnership').onchange = toggleRental;
    toggleRental();

    $('#vanForm').onsubmit = async (e) => {
      e.preventDefault();
      const passengerIds = $$('.van-passenger-chk:checked').map((chk) => chk.value);
      const isRental = $('#vanOwnership').value.includes('Aluguer');

      const payload = {
        fairId: fid,
        docType: 'support_van',
        plate: $('#vanPlate').value.trim(),
        vanType: $('#vanType').value,
        ownership: $('#vanOwnership').value,
        driverId: $('#vanDriver').value,
        coDriverId: $('#vanCoDriver').value,
        route: $('#vanRoute').value.trim(),
        rentalCompany: isRental ? $('#vanRentalCo').value.trim() : '',
        rentalRef: isRental ? $('#vanRentalRef').value.trim() : '',
        rentalCost: isRental ? Number($('#vanRentalCost').value || 0) : 0,
        pickupLocation: isRental ? $('#vanPickupLoc').value.trim() : '',
        pickupDate: isRental ? $('#vanPickupDate').value : '',
        returnLocation: isRental ? $('#vanReturnLoc').value.trim() : '',
        returnDate: isRental ? $('#vanReturnDate').value : '',
        passengerIds,
        notes: $('#vanNotes').value.trim(),
      };

      if (van?.id) {
        await api('/records/fair_transport_doc/' + encodeURIComponent(van.id), {
          method: 'PATCH',
          json: payload,
        });
        toast('Carrinha atualizada');
      } else {
        await api('/records/fair_transport_doc', { method: 'POST', json: payload });
        toast('Carrinha adicionada');
      }
      closeModal();
      const updated = await fairDataFn(fid);
      rawDocs = updated.fair_transport_doc || [];
      renderModal();
    };
  };

  renderModal();
}
