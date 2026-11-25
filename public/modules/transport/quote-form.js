// Formulários de cotação de frete: editor da cotação, desvios reais e texto de WhatsApp.
import { voltaIncluida } from './quotes.js';

export function formatFreightQuoteWhatsAppText({ fair = {}, quote = {} } = {}) {
  const lines = [];
  const isAward = quote.status === 'Adjudicada';
  lines.push(isAward ? `✅ *CONFIRMAÇÃO DE ADJUDICAÇÃO DE TRANSPORTE*` : `📋 *COTAÇÃO DE FRETE — CONSULTA*`);
  lines.push(`🎯 *Feira:* ${fair.name || 'Feira'}`);
  lines.push(`📍 *Destino:* ${[fair.venue, fair.city, fair.country].filter(Boolean).join(' · ')}`);
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  lines.push(`🚛 *Transportadora:* ${quote.carrier || '—'}`);
  lines.push(
    `📦 *Modalidade:* ${quote.vehicleType || '1 FTL (13.6 LDM)'}${quote.ldm ? ` (${quote.ldm} LDM)` : ''}`,
  );
  lines.push(`🛣️ *Itinerário / Rota:* ${quote.route || 'Ida e Volta'}`);
  if (quote.exportPrice || quote.importPrice) {
    lines.push(
      `📤 *Valor Exportação:* ${(Number(quote.exportPrice) || 0).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })}`,
    );
    lines.push(
      `📥 *Valor Importação:* ${(Number(quote.importPrice) || 0).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })}`,
    );
  }
  const eur = (v) => (Number(v) || 0).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' });
  if (Number(quote.surchargePct) > 0) {
    lines.push(`💶 *Valor Cotado:* ${eur(quote.priceBase)}`);
    lines.push(`⛽ *Sobretaxa:* ${quote.surchargePct}% (${eur(quote.surchargeValue)})`);
  }
  lines.push(`💶 *Valor Total do Frete:* *${eur(quote.priceTotal ?? quote.priceBase)}*`);
  if (quote.notes) lines.push(`📝 *Notas:* ${quote.notes}`);
  lines.push('\n_Mensagem gerada via Stand Logistics Desktop._');
  return lines.join('\n');
}

export function openQuoteEditor({ quote = null, ctx, fid, fair = {}, supplierNames = [], onBack, onSaved }) {
  const { $, $$, esc, euro, api, modal, toast } = ctx;
  const curVehicle = /grup/i.test(quote?.vehicleType || '') ? 'Grupagem' : '1 FTL (13.6 LDM)';
  const includesReturn = quote
    ? typeof quote.voltaIncluida === 'boolean'
      ? quote.voltaIncluida
      : voltaIncluida(quote)
    : false;
  const curLdm = quote?.ldm || (curVehicle === '1 FTL (13.6 LDM)' ? 13.6 : '');
  const carrierOptions = [
    ...new Set((supplierNames || []).map((x) => String(x || '').trim()).filter(Boolean)),
  ];

  modal(`<div class="modal-head">
    <h3>${quote ? 'Editar Cotação de Frete' : 'Nova Cotação de Frete'}</h3>
    <button class="btn" id="fqBackBtn">Voltar</button>
  </div>
  <form id="freightQuoteForm" class="form fqt-form">
    <label class="full">Transportadora / Fornecedor
      <div class="combo-field" data-fq-carrier-combo>
        <input id="fqCarrier" name="fq_carrier_noautofill" value="${esc(quote?.carrier || '')}"
          placeholder="Seleciona fornecedor registado (▾) ou escreve transportadora" required autocomplete="new-password">
        <button type="button" class="combo-arrow-btn" id="fqCarrierToggle" title="Ver fornecedores registados" tabindex="-1">▾</button>
        <div class="combo-dropdown hidden" id="fqCarrierMenu">
          ${carrierOptions.map((x) => `<button type="button" class="combo-option" data-fq-opt="${esc(x)}">${esc(x)}</button>`).join('')}
        </div>
      </div>
    </label>
    <label>Tipo de Viatura
      <select id="fqVehicle">
        <option value="1 FTL (13.6 LDM)" ${curVehicle === '1 FTL (13.6 LDM)' ? 'selected' : ''}>1 FTL (13.6 LDM)</option>
        <option value="Grupagem" ${curVehicle === 'Grupagem' ? 'selected' : ''}>Grupagem</option>
      </select>
    </label>
    <label id="fqLdmWrap"${curVehicle === 'Grupagem' ? '' : ' hidden'}>Metros de Chão (LDM)
      <input id="fqLdm" type="number" step="0.1" value="${esc(curLdm)}" placeholder="Ex: 4.8">
    </label>
    <label>Valor Exportação (€)
      <input id="fqExportPrice" type="number" step="0.01" value="${quote?.exportPrice || ''}" placeholder="Ex: 1450.00">
    </label>
    <label>Valor Importação (€)
      <input id="fqImportPrice" type="number" step="0.01" value="${quote?.importPrice || ''}" placeholder="Ex: 1450.00">
    </label>
    <label>Valor Total Cotado (€)
      <input id="fqPrice" type="number" step="0.01" value="${quote?.priceBase || ''}" placeholder="Soma automática Exp + Imp" required>
    </label>
    <label>Sobretaxa (%)
      <input id="fqSurcharge" type="number" step="0.1" min="0" value="${quote?.surchargePct || ''}" placeholder="Ex: 8 (combustível)">
    </label>
    <label>Total com Sobretaxa (€)
      <input id="fqTotalWithSurcharge" type="text" readonly tabindex="-1" value="">
    </label>
    <label>Telefone / Contacto Tráfego
      <input id="fqPhone" value="${esc(quote?.contactPhone || '')}" placeholder="Ex: +351 912 345 678">
    </label>
    <label class="full fqt-check-row">
      <input id="fqIncludesReturn" type="checkbox" class="fqt-check" ${includesReturn ? 'checked' : ''}>
      <span>Volta incluída no preço <small class="fqt-check-hint">(o valor acima já inclui ida e volta)</small></span>
    </label>
    <label class="full">Itinerário / Paragens
      <input id="fqRoute" value="${esc(quote?.route || `${fair.city || 'Destino'} (Exportação e Importação)`)}" placeholder="Ex: Portugal → Feira (Exportação) + Retorno (Importação)">
    </label>
    <label class="full">Observações / Condições Comerciais
      <textarea id="fqNotes" rows="2" placeholder="Validade da proposta, seguro de carga CMR, condições de pagamento...">${esc(quote?.notes || '')}</textarea>
    </label>
    <div class="modal-actions full">
      <button type="button" class="btn" id="fqCancelBtn">Cancelar</button>
      <button class="btn primary">Guardar Cotação</button>
    </div>
  </form>`);

  const carrierIn = $('#fqCarrier');
  const carrierToggle = $('#fqCarrierToggle');
  const carrierMenu = $('#fqCarrierMenu');
  if (carrierIn && carrierToggle && carrierMenu) {
    const paintMenu = (filter = '') => {
      const q = String(filter || '')
        .trim()
        .toLowerCase();
      const filtered = q ? carrierOptions.filter((x) => x.toLowerCase().includes(q)) : carrierOptions;
      carrierMenu.innerHTML = filtered.length
        ? filtered
            .map(
              (x) => `<button type="button" class="combo-option" data-fq-opt="${esc(x)}">${esc(x)}</button>`,
            )
            .join('')
        : '<div class="combo-empty">Sem fornecedor registado correspondente — o nome escrito será usado apenas nesta cotação</div>';
    };
    const closeMenu = () => carrierMenu.classList.add('hidden');
    carrierToggle.onmousedown = (e) => e.preventDefault();
    carrierToggle.onclick = (e) => {
      e.preventDefault();
      if (carrierMenu.classList.contains('hidden')) {
        paintMenu('');
        carrierMenu.classList.remove('hidden');
        carrierIn.focus();
      } else closeMenu();
    };
    carrierIn.onfocus = () => {
      paintMenu('');
      carrierMenu.classList.remove('hidden');
    };
    carrierIn.oninput = () => {
      paintMenu(carrierIn.value);
      carrierMenu.classList.remove('hidden');
    };
    carrierIn.onblur = () => setTimeout(() => document.activeElement !== carrierIn && closeMenu(), 150);
    carrierMenu.onmousedown = (e) => {
      const opt = e.target.closest('[data-fq-opt]');
      if (!opt) return;
      e.preventDefault();
      carrierIn.value = opt.dataset.fqOpt;
      closeMenu();
    };
  }

  const vehSel = $('#fqVehicle');
  const ldmWrap = $('#fqLdmWrap');
  const ldmInput = $('#fqLdm');
  if (vehSel && ldmWrap) {
    vehSel.onchange = () => {
      const isGrp = vehSel.value === 'Grupagem';
      ldmWrap.hidden = !isGrp;
      if (!isGrp && ldmInput) ldmInput.value = '13.6';
      else if (isGrp && ldmInput && ldmInput.value === '13.6') ldmInput.value = '';
    };
  }

  const expIn = $('#fqExportPrice');
  const impIn = $('#fqImportPrice');
  const totIn = $('#fqPrice');
  const syncTotal = () => {
    const eVal = Number(expIn?.value || 0);
    const iVal = Number(impIn?.value || 0);
    if (eVal + iVal > 0 && totIn) {
      totIn.value = (Math.round((eVal + iVal) * 100) / 100).toFixed(2);
    }
  };
  const surIn = $('#fqSurcharge'),
    withSur = $('#fqTotalWithSurcharge');
  const syncSurcharge = () => {
    const base = Number(totIn?.value || 0),
      pct = Number(surIn?.value || 0);
    if (withSur) withSur.value = base ? euro(Math.round(base * (100 + pct)) / 100) : '';
  };
  if (expIn)
    expIn.oninput = () => {
      syncTotal();
      syncSurcharge();
    };
  if (impIn)
    impIn.oninput = () => {
      syncTotal();
      syncSurcharge();
    };
  if (totIn) totIn.oninput = syncSurcharge;
  if (surIn) surIn.oninput = syncSurcharge;
  syncSurcharge();

  $('#fqBackBtn').onclick = onBack;
  $('#fqCancelBtn').onclick = onBack;

  $('#freightQuoteForm').onsubmit = async (e) => {
    e.preventDefault();
    const carrier = $('#fqCarrier').value.trim();
    const vehicleType = $('#fqVehicle').value;
    const ldm = vehicleType === 'Grupagem' ? Number($('#fqLdm')?.value || 0) : 13.6;
    const exportPrice = Number($('#fqExportPrice')?.value || 0);
    const importPrice = Number($('#fqImportPrice')?.value || 0);
    const priceBase = Number($('#fqPrice')?.value || exportPrice + importPrice || 0);

    const payload = {
      fairId: fid || '',
      docType: 'freight_quote',
      carrier,
      vehicleType,
      ldm,
      exportPrice,
      importPrice,
      priceBase,
      surchargePct: Math.max(0, Number($('#fqSurcharge')?.value || 0)),
      contactPhone: $('#fqPhone').value.trim(),
      route: $('#fqRoute').value.trim(),
      notes: $('#fqNotes').value.trim(),
      status: quote?.status || 'Recebida',
      actualExtraCosts: quote?.actualExtraCosts || 0,
      includesReturn: !!$('#fqIncludesReturn')?.checked,
    };

    let created = null;
    if (quote?.id) {
      await api('/records/fair_transport_doc/' + encodeURIComponent(quote.id), {
        method: 'PATCH',
        json: payload,
      });
      toast('Cotação atualizada');
    } else {
      const res = await api('/records/fair_transport_doc', { method: 'POST', json: payload });
      created = res?.item || null;
      toast('Cotação registada');
    }
    await onSaved(created);
  };
}

export function openExtraCostsEditor({ quote, raw = null, ctx, onBack, onSaved }) {
  const { $, esc, euro, api, modal, toast } = ctx;
  modal(`<div class="modal-head">
    <h3>Registo de Desvios & Custos Adicionais</h3>
    <button class="btn" id="fqaBack">Voltar</button>
  </div>
  <form id="extraCostsForm" class="form fqt-form">
    <p class="fqt-intro">
      Transportadora: <b>${esc(quote.carrier)}</b> · Frete Base: <b>${euro(quote.priceBase)}</b>
    </p>
    <label class="full">Custos Adicionais / Desvios Reais (€)
      <input id="fqaExtra" type="number" step="0.01" value="${quote.actualExtraCosts || 0}" required>
    </label>
    <label class="full">Motivo / Justificação do Custo Adicional
      <textarea id="fqaNotes" rows="3" placeholder="Ex: Horas de espera adicionais ou paragem extra">${esc(quote.notes || '')}</textarea>
    </label>
    <div class="modal-actions full">
      <button type="button" class="btn" id="fqaCancel">Cancelar</button>
      <button class="btn primary">Atualizar Custos Reais</button>
    </div>
  </form>`);

  $('#fqaBack').onclick = onBack;
  $('#fqaCancel').onclick = onBack;

  $('#extraCostsForm').onsubmit = async (e) => {
    e.preventDefault();
    const extra = Number($('#fqaExtra').value || 0);
    const notes = $('#fqaNotes').value.trim();
    await api('/records/fair_transport_doc/' + encodeURIComponent(quote.id), {
      method: 'PATCH',
      json: { ...(raw || quote), actualExtraCosts: extra, notes },
    });
    toast('Desvios atualizados');
    await onSaved();
  };
}
