// Stand Logistics — Empilhadores: Time-Slots de Cais & Armazenamento de Vazios (Empties) / Full Goods
import { __pl } from './fair-page/pl.js';

export function buildVenueHandlingModel({ fair = {}, transportDocs = [], trucks = [] } = {}) {
  const docs = (transportDocs || []).filter((d) => !d.archived);
  const tMap = new Map((trucks || []).map((t) => [String(t.id), t]));

  // 1. Slots de Cais / Portaria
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

  // 2. Gestão de Vazios (Empties) & Full Goods
  const emptiesStorage = docs
    .filter(
      (d) =>
        /vazio|empt|leergut|emballag|full\s*goods/i.test(d.docType || '') || d.storageKind || d.labelCount,
    )
    .map((d) => ({
      id: d.id,
      storageKind:
        d.storageKind || (/full\s*goods/i.test(d.docType || '') ? 'Full Goods' : 'Empties (Vazios)'),
      volumeM3: Number(d.volumeM3 || 0),
      storageCompany: d.storageCompany || 'Operador Logístico do Recinto',
      isReturned: !!d.isReturned,
    }));

  return {
    fairName: fair.name || 'Feira',
    venue: fair.venue || '',
    city: fair.city || '',
    timeSlots,
    emptiesStorage,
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
          <h3>🏗️ Empilhadores</h3>
          <small>${esc(d.fair?.name || 'Feira')} · Time-Slots de cais e armazenamento de Vazios (Empties) &amp; Full Goods.</small>
        </div>
        <button class="btn" data-close>Fechar</button>
      </div>

      <div class="fvh-flex-gap8-bb-pb">
        <button type="button" class="btn primary" id="vhTab1Btn">🚪 1. Time-Slots &amp; Portões (${model.timeSlots.length})</button>
        <button type="button" class="btn" id="vhTab2Btn">📦 2. Vazios (Empties) &amp; Full Goods (${model.emptiesStorage.length})</button>
      </div>

      <!-- PAINEL 1: SLOTS DE CAIS -->
      <div id="vhPane1" class="vh-pane">
        <div class="ux-toolbar">
          <span class="fvh-fs12-c">Janelas horárias de entrada autorizadas pela organização da feira</span>
          <button type="button" class="btn primary" id="vhAddSlotBtn">+ Registar Time-Slot</button>
        </div>
        <div class="fvh-maxh-scroll-bd-r">
          <table class="table fvh-w100pc-fs12-m0">
            <thead>
              <tr class="fvh-bg">
                <th>Viatura</th>
                <th>Data &amp; Horário</th>
                <th>Código / Marcação</th>
                <th class="fvh-w110-right">Ações</th>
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
                  <td><code>${esc(s.bookingRef)}</code><br><small class="ux-muted">${esc(s.portalName)}</small></td>
                  <td class="ux-right">
                    <button type="button" class="btn fvh-p2-6-fs11" data-vh-wa-slot="${esc(s.id)}" title="Enviar Guia de Cais via WhatsApp">📲</button>
                    <button type="button" class="icon-btn danger" data-vh-del-doc="${esc(s.id)}" title="Eliminar">×</button>
                  </td>
                </tr>
              `,
                      )
                      .join('')
                  : '<tr><td colspan="4" class="empty fvh-center-p24">Sem time-slots registados.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- PAINEL 2: VAZIOS (EMPTIES) & FULL GOODS -->
      <div id="vhPane2" class="vh-pane fvh-none">
        <div class="ux-toolbar">
          <span class="fvh-fs12-c">Guarda de embalagens vazias (Empties) e mercadoria (Full Goods) no recinto</span>
          <button type="button" class="btn primary" id="vhAddEmptyBtn">+ Registar Vazios / Full Goods</button>
        </div>
        <div class="fvh-flex-gap12-mb10-bg">
          <span>Registos: <b>${__pl(model.emptiesStorage.length, 'volume', 'volumes')}</b></span>
          <span>Volume Total Estimado: <b>${model.totalEmptiesVolumeM3} m³</b></span>
        </div>
        <div class="fvh-maxh-scroll-bd-r2">
          <table class="table fvh-w100pc-fs12-m0">
            <thead>
              <tr class="fvh-bg">
                <th>Tipo</th>
                <th>Volume Estimado (m³)</th>
                <th>Empresa / Armazém da Feira</th>
                <th>Estado</th>
                <th class="fvh-w50"></th>
              </tr>
            </thead>
            <tbody>
              ${
                model.emptiesStorage.length
                  ? model.emptiesStorage
                      .map(
                        (e) => `
                <tr>
                  <td><b>${esc(e.storageKind)}</b></td>
                  <td><b>${e.volumeM3} m³</b></td>
                  <td>${esc(e.storageCompany)}</td>
                  <td><span class="tag ${e.isReturned ? 'ok' : 'warn'}">${e.isReturned ? 'Devolvido' : 'Guardado no Recinto'}</span></td>
                  <td><button type="button" class="icon-btn danger" data-vh-del-doc="${esc(e.id)}" title="Eliminar">×</button></td>
                </tr>
              `,
                      )
                      .join('')
                  : '<tr><td colspan="5" class="empty fvh-center-p24">Sem registos de Empties ou Full Goods.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  };

  modal(renderModal());

  let currentTab = 0;

  const selectTab = (idx) => {
    currentTab = idx;
    const tabs = [$('#vhTab1Btn'), $('#vhTab2Btn')];
    const panes = [$('#vhPane1'), $('#vhPane2')];
    tabs.forEach((b, i) => b?.classList.toggle('primary', i === idx));
    panes.forEach((p, i) => {
      if (!p) return;
      p.classList.toggle('fvh-none', i !== idx);
      p.style.display = i === idx ? 'block' : 'none';
    });
  };

  const reopenMain = (tabIdx = currentTab) => {
    closeModal?.(false);
    modal(renderModal());
    attachEvents();
    selectTab(tabIdx);
  };

  const attachEvents = () => {
    const tab1 = $('#vhTab1Btn');
    const tab2 = $('#vhTab2Btn');

    if (tab1) tab1.onclick = () => selectTab(0);
    if (tab2) tab2.onclick = () => selectTab(1);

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

    $$('[data-vh-del-doc]').forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm('Eliminar este registo?')) return;
        const id = btn.dataset.vhDelDoc;
        await api('/records/fair_transport_doc/' + encodeURIComponent(id), { method: 'DELETE' });
        rawDocs = rawDocs.filter((x) => String(x.id) !== String(id));
        reopenMain(currentTab);
        toast('Registo eliminado');
        if (openFairDetail) openFairDetail(fid);
      };
    });

    const addSlotBtn = $('#vhAddSlotBtn');
    if (addSlotBtn) {
      addSlotBtn.onclick = () => {
        openAddSlotSubModal(
          fid,
          trucks,
          async (payload) => {
            const res = await api('/records/fair_transport_doc', { method: 'POST', json: payload });
            if (res?.item) rawDocs.push(res.item);
            reopenMain(0);
            toast('Time-Slot registado!');
            if (openFairDetail) openFairDetail(fid);
          },
          () => reopenMain(0),
          ctx,
        );
      };
    }

    const addEmptyBtn = $('#vhAddEmptyBtn');
    if (addEmptyBtn) {
      addEmptyBtn.onclick = () => {
        openAddEmptiesSubModal(
          fid,
          async (payload) => {
            const res = await api('/records/fair_transport_doc', { method: 'POST', json: payload });
            if (res?.item) rawDocs.push(res.item);
            reopenMain(1);
            toast('Registo guardado!');
            if (openFairDetail) openFairDetail(fid);
          },
          () => reopenMain(1),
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

function openAddEmptiesSubModal(fid, onSave, onCancel, ctx) {
  const { $, modal } = ctx;

  modal(`
    <div class="modal-head">
      <h3>+ Registar Vazios (Empties) / Full Goods</h3>
      <button class="btn" id="subCancel">Voltar</button>
    </div>
    <form id="addEmptyForm" class="form">
      <label>
        <span>Tipo</span>
        <select id="aeKind">
          <option value="Empties (Vazios)">Empties (Vazios)</option>
          <option value="Full Goods">Full Goods</option>
        </select>
      </label>
      <label>
        <span>Volume estimado (m³)</span>
        <input type="number" step="0.5" min="0" id="aeVol" value="12.0" required>
      </label>
      <label class="full">
        <span>Empresa / Armazém de Vazios da Feira</span>
        <input id="aeCompany" value="Operador Logístico do Recinto" required>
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
    const kind = $('#aeKind').value;
    onSave({
      fairId: fid,
      docType: `Guarda de ${kind}`,
      storageKind: kind,
      volumeM3: Number($('#aeVol').value) || 0,
      storageCompany: $('#aeCompany').value.trim(),
    });
  };
}
