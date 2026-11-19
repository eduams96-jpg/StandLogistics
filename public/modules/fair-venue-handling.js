const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
// Stand Logistics — Logística de Pavilhão, Time-Slots & Armazenamento de Vazios (Empties)

export const FORKLIFT_TONNAGES = [
  '2.5t (Elétrico)',
  '3.5t (Padrão)',
  '5.0t (Pesado)',
  '7.0t+ (Especial)',
  'Grua Móvel',
];

export const HANDLING_STAGES = ['Descarga / Entrada', 'Montagem (Apoio)', 'Desmontagem (Saída)', 'Retorno'];

export function buildVenueHandlingModel({ fair = {}, transportDocs = [], trucks = [] } = {}) {
  const docs = (transportDocs || []).filter((d) => !d.archived);
  const tMap = new Map((trucks || []).map((t) => [String(t.id), t]));

  // Slots de Cais / Portaria
  const timeSlots = docs
    .filter((d) => /slot|cais|portao|portaria|vpass|acesso/i.test(d.docType || '') || d.slotTime || d.gate)
    .map((d) => {
      const tr = tMap.get(String(d.truckId)) || {};
      return {
        id: d.id,
        truckId: d.truckId || '',
        plate: d.plate || tr.plate || 'Sem matrícula',
        company: tr.company || d.carrier || 'Transporte',
        gate: d.gate || d.portao || 'Portão Principal',
        dock: d.dock || d.cais || 'Cais Geral',
        date: d.date || tr.date || '',
        timeSlot: d.timeSlot || d.slotTime || tr.time || '',
        bookingRef: d.ref || d.bookingRef || '—',
        portalName: d.portalName || 'Portal do Recinto',
        notes: d.notes || '',
      };
    });

  // Serviços de Empilhador / Grua (Handling)
  const handlingServices = docs
    .filter((d) => /handling|empilhador|grua|maquinaria|forklift/i.test(d.docType || '') || d.tonnage)
    .map((d) => ({
      id: d.id,
      stage: d.stage || 'Descarga / Entrada',
      serviceType: d.serviceType || 'Empilhador de Recinto',
      tonnage: d.tonnage || '3.5t (Padrão)',
      supplierName: d.supplierName || d.vendor || 'Concessionária Oficial',
      date: d.date || '',
      startTime: d.startTime || '',
      endTime: d.endTime || '',
      orderRef: d.ref || '—',
      hall: d.hall || 'Todos',
      notes: d.notes || '',
    }));

  // Gestão de Vazios (Empties / Leergut / Emballages Vides)
  const emptiesStorage = docs
    .filter((d) => /vazio|empt|leergut|emballag/i.test(d.docType || '') || d.labelCount)
    .map((d) => ({
      id: d.id,
      labelCount: Number(d.labelCount || d.quantity || 1),
      packageType: d.packageType || 'Caixas / Paletes de Madeira',
      volumeM3: Number(d.volumeM3 || 0),
      storageCompany: d.storageCompany || 'Operador de Vazios do Recinto',
      pickupLocation: d.pickupLocation || 'No Stand',
      returnEstimatedDate: d.returnEstimatedDate || '',
      returnTime: d.returnTime || '',
      emptiesTagCode: d.ref || d.tagCode || 'TAG-000',
      isReturned: !!d.isReturned,
      notes: d.notes || '',
    }));

  return {
    fairName: fair.name || 'Feira',
    venue: fair.venue || '',
    city: fair.city || '',
    timeSlots,
    handlingServices,
    emptiesStorage,
    totalEmptiesLabels: emptiesStorage.reduce((s, e) => s + e.labelCount, 0),
    totalEmptiesVolumeM3: emptiesStorage.reduce((s, e) => s + e.volumeM3, 0),
  };
}

export function formatDockGuideWhatsAppText(
  { fair = {}, slot = {}, truck = {} } = {},
  fmtDate = (v) => v || '—',
) {
  const lines = [];
  lines.push(`🚚 *GUIA DE ACESSO AO CAIS / PORTARIA — ${fair.name || 'Feira'}*`);
  lines.push(`📍 *Recinto:* ${[fair.venue, fair.city, fair.country].filter(Boolean).join(' · ')}`);
  if (fair.address) lines.push(`🗺️ *Morada GPS Camiões:* ${fair.address}`);
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  lines.push(
    `🚛 *Viatura:* ${truck.plate || slot.plate || '—'} (${truck.company || slot.company || 'Transporte'})`,
  );
  if (truck.driver) lines.push(`👷 *Motorista:* ${truck.driver}`);
  lines.push(`🚪 *Portão de Entrada:* *${slot.gate || 'Portão Principal'}*`);
  if (slot.dock) lines.push(`🏗️ *Cais / Ponto de Descarga:* *${slot.dock}*`);
  lines.push(`⏱️ *Janela Horária Autorizada:* *${fmtDate(slot.date)} às ${slot.timeSlot || '—'}*`);
  lines.push(
    `🔖 *Ref. de Marcação / Slot:* \`${slot.bookingRef || '—'}\` (${slot.portalName || 'Portal Feira'})`,
  );
  if (slot.notes) lines.push(`📝 *Instruções:* ${slot.notes}`);
  lines.push('\n_Apresentar esta referência na guarita de segurança do recinto._');
  return lines.join('\n');
}

export async function openVenueHandlingModal(fid, fairDataFn, ctx) {
  const { $, $$, esc, fmtDate, api, modal, closeModal, toast, openFairDetail } = ctx;
  const d = await fairDataFn(fid);
  let rawDocs = d.fair_transport_doc || [];
  const trucks = d.truck || [];

  const renderModal = () => {
    const model = buildVenueHandlingModel({
      fair: d.fair,
      transportDocs: rawDocs,
      trucks,
    });

    return `
      <div class="modal-head">
        <div>
          <h3>🏗️ Empilhadores, Time-Slots & Vazios</h3>
          <small>${esc(d.fair?.name || 'Feira')} · Gestão de empilhadores do recinto, janelas horárias e etiquetas de vazios (Empties).</small>
        </div>
        <button class="btn" data-close>Fechar</button>
      </div>

      <div style="display:flex;gap:8px;border-bottom:1px solid #cbd5e1;padding-bottom:10px;margin-bottom:14px;flex-wrap:wrap">
        <button type="button" class="btn primary" id="vhTab1Btn">🚪 1. Time-Slots & Portões (${model.timeSlots.length})</button>
        <button type="button" class="btn" id="vhTab2Btn">🚜 2. Empilhadores & Gruas (${model.handlingServices.length})</button>
        <button type="button" class="btn" id="vhTab3Btn">📦 3. Gestão de Vazios / Empties (${model.emptiesStorage.length})</button>
      </div>

      <!-- PAINEL 1: SLOTS DE CAIS -->
      <div id="vhPane1" class="vh-pane">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <span style="font-size:12px;color:#475569">Janelas horárias de entrada autorizadas pela organização da feira</span>
          <button type="button" class="btn primary" id="vhAddSlotBtn">+ Registar Time-Slot</button>
        </div>
        <div style="max-height:300px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:6px">
          <table class="table" style="width:100%;font-size:12px;margin:0">
            <thead>
              <tr style="background:#f8fafc">
                <th>Viatura</th>
                <th>Data & Horário</th>
                <th>Código / Marcação</th>
                <th style="width:110px;text-align:right">Ações</th>
              </tr>
            </thead>
            <tbody>
              ${
                model.timeSlots.length
                  ? model.timeSlots
                      .map(
                        (s) => `
                <tr>
                  <td><b>${esc(s.company)}</b><br><code class="tag">${esc(s.plate)}</code></td>
                  <td>📅 ${fmtDate(s.date)}<br>⏱️ <b>${esc(s.timeSlot)}</b></td>
                  <td><code>${esc(s.bookingRef)}</code><br><small style="color:#64748b">${esc(s.portalName)}</small></td>
                  <td style="text-align:right">
                    <button type="button" class="btn" style="padding:2px 6px;font-size:11px" data-vh-wa-slot="${esc(s.id)}" title="Enviar Guia de Cais via WhatsApp">📲</button>
                    <button type="button" class="icon-btn danger" data-vh-del-doc="${esc(s.id)}" title="Eliminar">×</button>
                  </td>
                </tr>
              `,
                      )
                      .join('')
                  : '<tr><td colspan="4" class="empty" style="text-align:center;padding:24px">Sem time-slots registados.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- PAINEL 2: EMPILHADORES & GRUAS -->
      <div id="vhPane2" class="vh-pane" style="display:none">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <span style="font-size:12px;color:#475569">Agendamento de maquinaria oficial e assistência de descarga</span>
          <button type="button" class="btn primary" id="vhAddHandlingBtn">+ Registar Empilhador / Grua</button>
        </div>
        <div style="max-height:300px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:6px">
          <table class="table" style="width:100%;font-size:12px;margin:0">
            <thead>
              <tr style="background:#f8fafc">
                <th>Fase / Serviço</th>
                <th>Capacidade / Ton.</th>
                <th>Empresa</th>
                <th>Data & Período</th>
                <th>Ref. Pedido</th>
                <th style="width:50px"></th>
              </tr>
            </thead>
            <tbody>
              ${
                model.handlingServices.length
                  ? model.handlingServices
                      .map(
                        (h) => `
                <tr>
                  <td><b>${esc(h.stage)}</b><br><small style="color:#64748b">${esc(h.serviceType)}</small></td>
                  <td><span class="tag ok">${esc(h.tonnage)}</span></td>
                  <td><b>${esc(h.supplierName)}</b></td>
                  <td>📅 ${fmtDate(h.date)}<br>⏱️ ${esc(h.startTime)} → ${esc(h.endTime || '—')}</td>
                  <td><code>${esc(h.orderRef)}</code></td>
                  <td><button type="button" class="icon-btn danger" data-vh-del-doc="${esc(h.id)}" title="Eliminar">×</button></td>
                </tr>
              `,
                      )
                      .join('')
                  : '<tr><td colspan="6" class="empty" style="text-align:center;padding:24px">Sem serviços de handling/empilhador registados.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- PAINEL 3: VAZIOS / EMPTIES -->
      <div id="vhPane3" class="vh-pane" style="display:none">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <span style="font-size:12px;color:#475569">Etiquetas e guarda de embalagens vazias no armazém da feira durante o evento</span>
          <button type="button" class="btn" id="vhAddEmptyBtn">+ Registar Guarda de Vazios</button>
        </div>
        <div style="display:flex;gap:12px;margin-bottom:10px;background:#f8fafc;padding:8px 12px;border-radius:6px;font-size:12px">
          <span>Total Etiquetas: <b>${model.totalEmptiesLabels} un</b></span>
          <span>Volume Guardado: <b>${model.totalEmptiesVolumeM3} m³</b></span>
        </div>
        <div style="max-height:280px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:6px">
          <table class="table" style="width:100%;font-size:12px;margin:0">
            <thead>
              <tr style="background:#f8fafc">
                <th>N.º Etiquetas</th>
                <th>Tipo de Embalagem</th>
                <th>N.º Tag / Código</th>
                <th>Devolução Prevista</th>
                <th>Estado</th>
                <th style="width:50px"></th>
              </tr>
            </thead>
            <tbody>
              ${
                model.emptiesStorage.length
                  ? model.emptiesStorage
                      .map(
                        (e) => `
                <tr>
                  <td><b>${__pl(e.labelCount, 'etiqueta', 'etiquetas')}</b>${e.volumeM3 ? `<br><small>${e.volumeM3} m³</small>` : ''}</td>
                  <td>${esc(e.packageType)}<br><small style="color:#64748b">${esc(e.storageCompany)}</small></td>
                  <td><b style="color:#0284c7">${esc(e.emptiesTagCode)}</b></td>
                  <td>📅 ${fmtDate(e.returnEstimatedDate)} ${esc(e.returnTime)}</td>
                  <td><span class="tag ${e.isReturned ? 'ok' : 'warn'}">${e.isReturned ? 'Devolvido ao Cais' : 'Guardado no Recinto'}</span></td>
                  <td><button type="button" class="icon-btn danger" data-vh-del-doc="${esc(e.id)}" title="Eliminar">×</button></td>
                </tr>
              `,
                      )
                      .join('')
                  : '<tr><td colspan="6" class="empty" style="text-align:center;padding:24px">Sem registos de armazenamento de vazios.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>

    `;
  };

  modal(renderModal());

  const attachEvents = () => {
    const tab1 = $('#vhTab1Btn');
    const tab2 = $('#vhTab2Btn');
    const tab3 = $('#vhTab3Btn');
    const p1 = $('#vhPane1');
    const p2 = $('#vhPane2');
    const p3 = $('#vhPane3');

    const selectTab = (idx) => {
      [tab1, tab2, tab3].forEach((b, i) => b?.classList.toggle('primary', i === idx));
      if (p1) p1.style.display = idx === 0 ? 'block' : 'none';
      if (p2) p2.style.display = idx === 1 ? 'block' : 'none';
      if (p3) p3.style.display = idx === 2 ? 'block' : 'none';
    };

    if (tab1) tab1.onclick = () => selectTab(0);
    if (tab2) tab2.onclick = () => selectTab(1);
    if (tab3) tab3.onclick = () => selectTab(2);

    // Enviar Guia de Cais ao Motorista
    $$('[data-vh-wa-slot]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.vhWaSlot;
        const model = buildVenueHandlingModel({ fair: d.fair, transportDocs: rawDocs, trucks });
        const slot = model.timeSlots.find((s) => String(s.id) === String(id));
        const tr = trucks.find((t) => String(t.id) === String(slot?.truckId)) || {};
        const txt = formatDockGuideWhatsAppText({ fair: d.fair, slot, truck: tr }, fmtDate);
        window.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(txt), '_blank');
      };
    });

    // Eliminar registo
    $$('[data-vh-del-doc]').forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm('Eliminar este registo de pavilhão?')) return;
        const id = btn.dataset.vhDelDoc;
        await api('/records/fair_transport_doc/' + encodeURIComponent(id), { method: 'DELETE' });
        rawDocs = rawDocs.filter((x) => String(x.id) !== String(id));
        $('#modalContainer').innerHTML = renderModal();
        attachEvents();
        toast('Registo eliminado');
        if (openFairDetail) openFairDetail(fid);
      };
    });

    // Adicionar Time-Slot
    const addSlotBtn = $('#vhAddSlotBtn');
    if (addSlotBtn) {
      addSlotBtn.onclick = () => {
        openAddSlotSubModal(
          fid,
          trucks,
          async (payload) => {
            const res = await api('/records/fair_transport_doc', { method: 'POST', json: payload });
            if (res?.item) rawDocs.push(res.item);
            $('#modalContainer').innerHTML = renderModal();
            attachEvents();
            selectTab(0);
            toast('Time-Slot registado!');
            if (openFairDetail) openFairDetail(fid);
          },
          () => {
            $('#modalContainer').innerHTML = renderModal();
            attachEvents();
            selectTab(0);
          },
          ctx,
        );
      };
    }

    // Adicionar Empilhador
    const addHdlBtn = $('#vhAddHandlingBtn');
    if (addHdlBtn) {
      addHdlBtn.onclick = () => {
        openAddHandlingSubModal(
          fid,
          async (payload) => {
            const res = await api('/records/fair_transport_doc', { method: 'POST', json: payload });
            if (res?.item) rawDocs.push(res.item);
            $('#modalContainer').innerHTML = renderModal();
            attachEvents();
            selectTab(1);
            toast('Serviço de empilhador/grua registado!');
            if (openFairDetail) openFairDetail(fid);
          },
          () => {
            $('#modalContainer').innerHTML = renderModal();
            attachEvents();
            selectTab(1);
          },
          ctx,
        );
      };
    }

    // Adicionar Vazios
    const addEmptyBtn = $('#vhAddEmptyBtn');
    if (addEmptyBtn) {
      addEmptyBtn.onclick = () => {
        openAddEmptiesSubModal(
          fid,
          async (payload) => {
            const res = await api('/records/fair_transport_doc', { method: 'POST', json: payload });
            if (res?.item) rawDocs.push(res.item);
            $('#modalContainer').innerHTML = renderModal();
            attachEvents();
            selectTab(2);
            toast('Registo de vazios guardado!');
            if (openFairDetail) openFairDetail(fid);
          },
          () => {
            $('#modalContainer').innerHTML = renderModal();
            attachEvents();
            selectTab(2);
          },
          ctx,
        );
      };
    }
  };

  attachEvents();
}

function openAddSlotSubModal(fid, trucks, onSave, onCancel, ctx) {
  const { $, modal, esc } = ctx;

  modal(`
    <div class="modal-head">
      <h3>+ Registar Time-Slot</h3>
      <button class="btn" id="subCancel">Voltar</button>
    </div>
    <form id="addSlotForm" class="form">
      <label class="full">
        <span>Viatura / Camião</span>
        <select id="asTruck">
          <option value="">Sem camião específico</option>
          ${trucks.map((t) => `<option value="${esc(t.id)}">${esc(t.company || 'Camião')} (${esc(t.plate || 'Sem matrícula')})</option>`).join('')}
        </select>
      </label>
      <label>
        <span>Data Reservada</span>
        <input type="date" id="asDate" required>
      </label>
      <label>
        <span>Janela Horária Autorizada</span>
        <input id="asTimeSlot" placeholder="Ex: 08:00 - 10:00" required>
      </label>
      <label>
        <span>Código de Acesso / N.º Reserva</span>
        <input id="asRef" placeholder="Ex: VP-98421">
      </label>
      <label>
        <span>Portal da Feira / Empresa</span>
        <input id="asPortal" placeholder="Ex: Transporeon, VPass, FiraPass">
      </label>
      <label class="full">
        <span>Instruções / Notas para o Motorista</span>
        <textarea id="asNotes" rows="2" placeholder="Ex: Obrigatório colete e calçado; apresentar QR code na portaria"></textarea>
      </label>
      <div class="modal-actions full">
        <button type="button" class="btn" id="subCancel2">Cancelar</button>
        <button class="btn primary">Guardar Time-Slot</button>
      </div>
    </form>
  `);

  $('#subCancel').onclick = onCancel;
  $('#subCancel2').onclick = onCancel;

  $('#addSlotForm').onsubmit = (e) => {
    e.preventDefault();
    const tid = $('#asTruck').value;
    const tr = trucks.find((t) => String(t.id) === String(tid));
    onSave({
      fairId: fid,
      truckId: tid,
      plate: tr?.plate || '',
      docType: 'Time-Slot Cais',
      gate: 'Portão Principal',
      dock: '',
      date: $('#asDate').value,
      timeSlot: $('#asTimeSlot').value.trim(),
      ref: $('#asRef').value.trim(),
      portalName: $('#asPortal').value.trim(),
      notes: $('#asNotes').value.trim(),
    });
  };
}

function openAddHandlingSubModal(fid, onSave, onCancel, ctx) {
  const { $, modal } = ctx;

  modal(`
    <div class="modal-head">
      <h3>+ Registar Serviço de Empilhador / Grua</h3>
      <button class="btn" id="subCancel">Voltar</button>
    </div>
    <form id="addHdlForm" class="form">
      <label>
        <span>Fase Operacional</span>
        <select id="ahStage">
          ${['Montagem', 'Desmontagem'].map((s) => `<option value="${s}">${s}</option>`).join('')}
        </select>
      </label>
      <label>
        <span>Capacidade / Tonelagem</span>
        <input id="ahTonnage" value="2.5T" placeholder="Ex.: 2.5T, 5T, Grua" title="2.5T por omissão; escreve outro valor se for um caso específico">
      </label>
      <label class="full">
        <span>Empresa</span>
        <input id="ahSupplier" placeholder="Ex: DB Schenker Logistics / DHL Trade Fairs" required>
      </label>
      <label>
        <span>Data</span>
        <input type="date" id="ahDate" required>
      </label>
      <label>
        <span>Horário (Início → Fim)</span>
        <input id="ahHours" placeholder="Ex: 09:00 - 12:00" required>
      </label>
      <label class="full">
        <span>N.º de Encomenda / Referência Oficial</span>
        <input id="ahRef" placeholder="Ex: FL-2026-8812">
      </label>
      <div class="modal-actions full">
        <button type="button" class="btn" id="subCancel2">Cancelar</button>
        <button class="btn primary">Guardar Serviço</button>
      </div>
    </form>
  `);

  $('#subCancel').onclick = onCancel;
  $('#subCancel2').onclick = onCancel;

  $('#addHdlForm').onsubmit = (e) => {
    e.preventDefault();
    onSave({
      fairId: fid,
      docType: 'Empilhador / Grua Recinto',
      stage: $('#ahStage').value,
      tonnage: $('#ahTonnage').value,
      supplierName: $('#ahSupplier').value.trim(),
      date: $('#ahDate').value,
      startTime: $('#ahHours').value.trim(),
      ref: $('#ahRef').value.trim(),
    });
  };
}

function openAddEmptiesSubModal(fid, onSave, onCancel, ctx) {
  const { $, modal } = ctx;

  modal(`
    <div class="modal-head">
      <h3>+ Registar Guarda de Vazios (Empties)</h3>
      <button class="btn" id="subCancel">Voltar</button>
    </div>
    <form id="addEmptyForm" class="form">
      <label>
        <span>N.º de Etiquetas (Tags)</span>
        <input type="number" id="aeCount" value="6" min="1" required>
      </label>
      <label>
        <span>Volume Estimado (m³)</span>
        <input type="number" step="0.5" id="aeVol" value="12.0">
      </label>
      <label class="full">
        <span>Tipo de Embalagens / Volumes</span>
        <input id="aeType" value="Caixas de madeira e paletes com grades" required>
      </label>
      <label class="full">
        <span>Empresa / Armazém de Vazios da Feira</span>
        <input id="aeCompany" value="Operador Logístico do Recinto">
      </label>
      <label>
        <span>N.º de Referência / Código da Etiqueta</span>
        <input id="aeRef" placeholder="Ex: EMPTY-HALL14-99">
      </label>
      <label>
        <span>Devolução Prevista no Cais</span>
        <input type="date" id="aeReturnDate">
      </label>
      <div class="modal-actions full">
        <button type="button" class="btn" id="subCancel2">Cancelar</button>
        <button class="btn primary">Guardar Registo</button>
      </div>
    </form>
  `);

  $('#subCancel').onclick = onCancel;
  $('#subCancel2').onclick = onCancel;

  $('#addEmptyForm').onsubmit = (e) => {
    e.preventDefault();
    onSave({
      fairId: fid,
      docType: 'Guarda de Vazios (Empties)',
      labelCount: Number($('#aeCount').value) || 1,
      volumeM3: Number($('#aeVol').value) || 0,
      packageType: $('#aeType').value.trim(),
      storageCompany: $('#aeCompany').value.trim(),
      ref: $('#aeRef').value.trim(),
      returnEstimatedDate: $('#aeReturnDate').value,
    });
  };
}
