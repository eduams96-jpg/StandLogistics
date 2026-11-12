// Stand Logistics — Comparador de Cotações de Frete & Controlo de Custos de Transporte
import { comboInputHtml, bindComboFields, rememberDynamicValue } from './fair-form-helpers.js';
import { syncEntityAdjudicationCost } from './fair-quality-impact.js';

export const FREIGHT_VEHICLE_TYPES = [
  '1 FTL (13.6 LDM)',
  'Grupagem'
];

export const FREIGHT_QUOTE_STATUSES = ['Recebida', 'Adjudicada', 'Recusada', 'Expirada'];

export function buildFreightQuotesModel({ transportDocs = [], fair = {}, budget = [] } = {}) {
  const docs = (transportDocs || []).filter(d => !d.archived && d.docType === 'freight_quote');

  const quotes = docs.map(d => {
    const exportPrice = Number(d.exportPrice || 0);
    const importPrice = Number(d.importPrice || 0);
    const rawBase = Number(d.priceBase || d.amount || 0);
    const priceBase = (exportPrice + importPrice) > 0 ? (exportPrice + importPrice) : rawBase;
    const ldm = Number(d.ldm || (String(d.vehicleType || '').includes('13.6') ? 13.6 : 0));
    const transitDays = Number(d.transitDays || d.estimatedTransitDays || 0);
    const waitingHourCost = Number(d.waitingHourCost || 0);
    const freeWaitingHours = Number(d.freeWaitingHours || 2);
    const extraStopsCost = Number(d.extraStopsCost || 0);
    const actualExtraCosts = Number(d.actualExtraCosts || 0);
    const surchargePct = Math.max(0, Number(d.surchargePct || 0));
    const surchargeValue = Math.round(priceBase * surchargePct) / 100;
    const priceTotal = Math.round((priceBase + surchargeValue) * 100) / 100;
    const totalCommitted = priceTotal + actualExtraCosts;

    return {
      id: d.id,
      carrier: d.carrier || d.supplierName || 'Transportadora',
      supplierId: d.supplierId || '',
      contactPhone: d.contactPhone || d.phone || '',
      contactEmail: d.contactEmail || d.email || '',
      vehicleType: d.vehicleType || '1 FTL (13.6 LDM)',
      ldm,
      route: d.route || `${fair.city || 'Destino'} (Exportação / Importação)`,
      exportPrice: exportPrice || (importPrice === 0 ? priceBase : 0),
      importPrice,
      priceBase,
      surchargePct,
      surchargeValue,
      priceTotal,
      tollsIncluded: d.tollsIncluded !== false,
      transitDays,
      waitingHourCost,
      freeWaitingHours,
      extraStopsCost,
      actualExtraCosts,
      totalCommitted,
      status: d.status || 'Recebida',
      validUntil: d.validUntil || '',
      notes: d.notes || '',
      truckId: d.truckId || ''
    };
  });

  const validQuotes = quotes.filter(q => q.priceTotal > 0);
  const minPrice = validQuotes.length ? Math.min(...validQuotes.map(q => q.priceTotal)) : 0;
  const minTransit = validQuotes.filter(q => q.transitDays > 0).length
    ? Math.min(...validQuotes.filter(q => q.transitDays > 0).map(q => q.transitDays))
    : 0;

  const awardedQuote = quotes.find(q => q.status === 'Adjudicada') || null;
  const transportBudget = (budget || [])
    .filter(b => !b.archived && /transp|frete|cami|tir/i.test(`${b.category || ''} ${b.description || ''}`))
    .reduce((s, b) => s + Number(b.amount || 0), 0);

  return {
    fairName: fair.name || 'Feira',
    fairCity: fair.city || '',
    fairVenue: fair.venue || '',
    quotes,
    awardedQuote,
    minPrice,
    minTransit,
    transportBudget,
    totalQuotes: quotes.length,
    awardedCost: awardedQuote ? awardedQuote.totalCommitted : 0
  };
}

export function formatFreightQuoteWhatsAppText({ fair = {}, quote = {} } = {}) {
  const lines = [];
  const isAward = quote.status === 'Adjudicada';
  lines.push(isAward ? `✅ *CONFIRMAÇÃO DE ADJUDICAÇÃO DE TRANSPORTE*` : `📋 *COTAÇÃO DE FRETE — CONSULTA*`);
  lines.push(`🎯 *Feira:* ${fair.name || 'Feira'}`);
  lines.push(`📍 *Destino:* ${[fair.venue, fair.city, fair.country].filter(Boolean).join(' · ')}`);
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  lines.push(`🚛 *Transportadora:* ${quote.carrier || '—'}`);
  lines.push(`📦 *Modalidade:* ${quote.vehicleType || '1 FTL (13.6 LDM)'}${quote.ldm ? ` (${quote.ldm} LDM)` : ''}`);
  lines.push(`🛣️ *Itinerário / Rota:* ${quote.route || 'Ida e Volta'}`);
  if (quote.exportPrice || quote.importPrice) {
    lines.push(`📤 *Valor Exportação:* ${(Number(quote.exportPrice) || 0).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })}`);
    lines.push(`📥 *Valor Importação:* ${(Number(quote.importPrice) || 0).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })}`);
  }
  const eur = v => (Number(v) || 0).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' });
  if (Number(quote.surchargePct) > 0) {
    lines.push(`💶 *Valor Cotado:* ${eur(quote.priceBase)}`);
    lines.push(`⛽ *Sobretaxa:* ${quote.surchargePct}% (${eur(quote.surchargeValue)})`);
  }
  lines.push(`💶 *Valor Total do Frete:* *${eur(quote.priceTotal ?? quote.priceBase)}*`);
  if (quote.notes) lines.push(`📝 *Notas:* ${quote.notes}`);
  lines.push('\n_Mensagem gerada via Stand Logistics Desktop._');
  return lines.join('\n');
}

export async function openFreightQuotesModal(fid, fairDataFn, ctx) {
  const { $, $$, esc, euro, api, modal, closeModal, toast, openFairDetail } = ctx;
  const d = fid && fairDataFn ? await fairDataFn(fid) : { fair: { name: 'Geral' }, fair_transport_doc: [], suppliers: [], budget: [], cost: [] };
  const fair = d.fair || {};
  let rawDocs = d.fair_transport_doc || [];
  const allSuppliers = (d.suppliers || []).filter(s => !s.archived);
  const transportSuppliers = allSuppliers.filter(s => (s.categories || []).some(c => /transp|frete|cami|log/i.test(String(c))));
  const supplierNames = [...new Set([...transportSuppliers.map(s => s.name), ...allSuppliers.map(s => s.name)].filter(Boolean))];

  const renderModal = () => {
    const model = buildFreightQuotesModel({
      transportDocs: rawDocs,
      fair,
      budget: d.budget || []
    });

    modal(`<div class="modal-head">
      <div>
        <h3>💶 Comparador de Cotações de Frete (Exportação / Importação)</h3>
        <small>${esc(fair.name || 'Feira')} · Gestão de propostas 1 FTL / Grupagem e adjudicação direta</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>
    <div style="padding:16px;max-height:78vh;overflow-y:auto">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:16px">
        <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:10px;border-radius:6px">
          <small style="color:#64748b;text-transform:uppercase;font-size:10px;font-weight:700">Propostas Recebidas</small>
          <b style="font-size:20px;display:block">${model.totalQuotes}</b>
        </div>
        <div style="background:#ecfdf5;border:1px solid #a7f3d0;padding:10px;border-radius:6px">
          <small style="color:#065f46;text-transform:uppercase;font-size:10px;font-weight:700">Transporte Adjudicado</small>
          <b style="font-size:18px;display:block;color:#047857">${model.awardedQuote ? euro(model.awardedCost) : 'Por adjudicar'}</b>
          <span style="font-size:11px;color:#065f46">${model.awardedQuote ? esc(model.awardedQuote.carrier) : 'Nenhuma proposta selecionada'}</span>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:10px;border-radius:6px">
          <small style="color:#64748b;text-transform:uppercase;font-size:10px;font-weight:700">Melhor Preço Cotado</small>
          <b style="font-size:18px;display:block;color:#2563eb">${model.minPrice > 0 ? euro(model.minPrice) : '—'}</b>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:10px;border-radius:6px">
          <small style="color:#64748b;text-transform:uppercase;font-size:10px;font-weight:700">Orçamento Previsto Feira</small>
          <b style="font-size:18px;display:block">${euro(model.transportBudget)}</b>
          <span style="font-size:11px;color:${model.awardedCost > model.transportBudget && model.transportBudget > 0 ? '#b91c1c' : '#16a34a'}">
            ${model.transportBudget > 0 && model.awardedCost > 0 ? (model.awardedCost <= model.transportBudget ? `✓ Dentro do teto (+${euro(model.transportBudget - model.awardedCost)})` : `⚠ Desvio (+${euro(model.awardedCost - model.transportBudget)})`) : 'Sem teto fixado'}
          </span>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
        <h4 style="margin:0;font-size:14px;text-transform:uppercase;letter-spacing:.05em">Tabela Comparativa de Transportadoras</h4>
        <button class="btn primary" id="addQuoteBtn">+ Nova Cotação de Frete</button>
      </div>

      <div class="table" style="font-size:12px">
        <div class="row head" style="grid-template-columns:minmax(150px,1.4fr) minmax(120px,1fr) 95px 95px minmax(120px,1fr) 95px minmax(210px,auto);font-weight:700">
          <span>Transportadora</span>
          <span>Modalidade / LDM</span>
          <span>Exportação</span>
          <span>Importação</span>
          <span>Total</span>
          <span>Estado</span>
          <span style="text-align:right">Ações</span>
        </div>
        ${model.quotes.map(q => {
          const isMin = q.priceTotal === model.minPrice && model.minPrice > 0;
          const isAwarded = q.status === 'Adjudicada';
          const isGroupage = /grup/i.test(q.vehicleType || '');
          return `<div class="row" style="grid-template-columns:minmax(150px,1.4fr) minmax(120px,1fr) 95px 95px minmax(120px,1fr) 95px minmax(210px,auto);align-items:center;background:${isAwarded ? '#f0fdf4' : 'transparent'};border-left:${isAwarded ? '4px solid #16a34a' : '1px solid #e2e8f0'}">
            <div>
              <b>${esc(q.carrier)}</b>
              ${q.contactPhone ? `<br><small><a href="tel:${esc(q.contactPhone)}" style="color:#2563eb;text-decoration:none">📞 ${esc(q.contactPhone)}</a></small>` : ''}
            </div>
            <div>
              <span>${esc(q.vehicleType)}</span>
              ${isGroupage && q.ldm ? `<br><small style="color:#0284c7;font-weight:700">📐 ${q.ldm} LDM</small>` : ''}
            </div>
            <div>${q.exportPrice ? euro(q.exportPrice) : '—'}</div>
            <div>${q.importPrice ? euro(q.importPrice) : '—'}</div>
            <div>
              <b style="font-size:13px;color:${isMin ? '#047857' : '#0f172a'}">${euro(q.priceTotal)}</b>${q.surchargePct ? `<br><small style="color:#b45309">${euro(q.priceBase)} + ${q.surchargePct}% sobretaxa</small>` : ''}
              ${isMin ? ' <span style="background:#dcfce7;color:#15803d;font-size:10px;padding:1px 4px;border-radius:3px">Melhor</span>' : ''}
              ${q.actualExtraCosts > 0 ? `<br><small style="color:#dc2626">+${euro(q.actualExtraCosts)} extra</small>` : ''}
            </div>
            <div>
              <span class="tag" style="background:${isAwarded ? '#16a34a' : q.status === 'Recusada' ? '#94a3b8' : '#e2e8f0'};color:${isAwarded ? '#fff' : '#0f172a'}">${esc(q.status)}</span>
            </div>
            <div style="display:flex;gap:4px;justify-content:flex-end">
              ${!isAwarded ? `<button class="btn compact primary" data-award-quote="${esc(q.id)}" title="Adjudicar esta transportadora">✓ Adjudicar</button>` : `<button class="btn compact" data-extra-costs="${esc(q.id)}" title="Registar desvios reais">€ Desvios</button>`}
              <button class="btn compact" data-wa-quote="${esc(q.id)}" title="Partilhar WhatsApp">📲</button>
              <button class="icon-btn" data-edit-quote="${esc(q.id)}" title="Editar">✏️</button>
              <button class="icon-btn danger" data-del-quote="${esc(q.id)}" title="Eliminar">🗑️</button>
            </div>
          </div>`;
        }).join('') || '<div class="empty" style="padding:24px;text-align:center">Nenhuma cotação registada. Clica em "+ Nova Cotação de Frete" para comparar propostas.</div>'}
      </div>
    </div>`);

    $('#addQuoteBtn').onclick = () => openQuoteEditor();

    $$('[data-award-quote]').forEach(btn => {
      btn.onclick = async () => {
        const qid = btn.dataset.awardQuote;
        const target = model.quotes.find(q => q.id === qid);
        if (!target) return;
        // Abre o quadro de adjudicação com os valores desta cotação; a adjudicação só acontece ao confirmar lá.
        const k = 1 + (Number(target.surchargePct) || 0) / 100, r2 = v => Math.round(v * k * 100) / 100;
        const supplierEmail = target.contactEmail || allSuppliers.find(s => s.name === target.carrier)?.email || '';
        const award = async () => {
          for (const q of model.quotes) {
            const newStatus = q.id === qid ? 'Adjudicada' : (q.status === 'Adjudicada' ? 'Recusada' : q.status);
            await api('/records/fair_transport_doc/' + encodeURIComponent(q.id), {
              method: 'PATCH',
              json: { ...q, docType: 'freight_quote', status: newStatus }
            });
          }
          if (fid) {
            await syncEntityAdjudicationCost({
              fairId: fid,
              rubricKey: 'trucks',
              entityType: 'freight_quote',
              entityId: target.id,
              vendor: target.carrier,
              description: `Frete ${target.carrier} (${target.vehicleType}${target.ldm ? ` - ${target.ldm} LDM` : ''})`,
              amount: target.priceTotal,
              isAdjudicated: true,
              costs: d.cost || [],
              api
            });
          }
          toast(`Transporte adjudicado a ${target.carrier} e sincronizado nos Custos!`);
          if (openFairDetail && fid) openFairDetail(fid);
        };
        const { openAdjudicationEmailModal } = await import('./fair-quality-impact.js');
        openAdjudicationEmailModal(fair, d.truck || [], ctx, [], {
          quote: { ...target, exportPrice: r2(target.exportPrice), importPrice: r2(target.importPrice) },
          to: supplierEmail,
          onConfirm: award
        });
      };
    });

    $$('[data-extra-costs]').forEach(btn => {
      btn.onclick = () => {
        const qid = btn.dataset.extraCosts;
        const target = model.quotes.find(q => q.id === qid);
        if (!target) return;
        openExtraCostsEditor(target);
      };
    });

    $$('[data-wa-quote]').forEach(btn => {
      btn.onclick = () => {
        const qid = btn.dataset.waQuote;
        const target = model.quotes.find(q => q.id === qid);
        if (!target) return;
        const text = formatFreightQuoteWhatsAppText({ fair, quote: target });
        window.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(text), '_blank');
      };
    });

    $$('[data-edit-quote]').forEach(btn => {
      btn.onclick = () => {
        const qid = btn.dataset.editQuote;
        const target = model.quotes.find(q => q.id === qid);
        if (target) openQuoteEditor(target);
      };
    });

    $$('[data-del-quote]').forEach(btn => {
      btn.onclick = async () => {
        if (!confirm('Eliminar esta cotação?')) return;
        await api('/records/fair_transport_doc/' + encodeURIComponent(btn.dataset.delQuote), { method: 'DELETE' });
        toast('Cotação eliminada');
        if (fid && fairDataFn) {
          const updated = await fairDataFn(fid);
          rawDocs = updated.fair_transport_doc || [];
        } else {
          rawDocs = rawDocs.filter(x => String(x.id) !== String(btn.dataset.delQuote));
        }
        renderModal();
      };
    });
  };

  const openQuoteEditor = (quote = null) => {
    const curVehicle = /grup/i.test(quote?.vehicleType || '') ? 'Grupagem' : '1 FTL (13.6 LDM)';
    const curLdm = quote?.ldm || (curVehicle === '1 FTL (13.6 LDM)' ? 13.6 : '');

    modal(`<div class="modal-head">
      <h3>${quote ? 'Editar Cotação de Frete' : 'Nova Cotação de Frete'}</h3>
      <button class="btn" id="fqBackBtn">Voltar</button>
    </div>
    <form id="freightQuoteForm" class="form" style="padding:16px">
      <label class="full">Transportadora / Fornecedor
        ${comboInputHtml({
          id: 'fqCarrier',
          value: quote?.carrier || '',
          options: supplierNames,
          placeholder: 'Seleciona da lista (▾) ou escreve nova transportadora',
          esc,
          attrs: 'required'
        })}
      </label>
      <label>Tipo de Viatura
        <select id="fqVehicle">
          <option value="1 FTL (13.6 LDM)" ${curVehicle === '1 FTL (13.6 LDM)' ? 'selected' : ''}>1 FTL (13.6 LDM)</option>
          <option value="Grupagem" ${curVehicle === 'Grupagem' ? 'selected' : ''}>Grupagem</option>
        </select>
      </label>
      <label id="fqLdmWrap" style="${curVehicle === 'Grupagem' ? '' : 'display:none'}">Metros de Chão (LDM)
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

    bindComboFields($('#freightQuoteForm'), $$);

    const vehSel = $('#fqVehicle');
    const ldmWrap = $('#fqLdmWrap');
    const ldmInput = $('#fqLdm');
    if (vehSel && ldmWrap) {
      vehSel.onchange = () => {
        const isGrp = vehSel.value === 'Grupagem';
        ldmWrap.style.display = isGrp ? '' : 'none';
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
      if ((eVal + iVal) > 0 && totIn) {
        totIn.value = (Math.round((eVal + iVal) * 100) / 100).toFixed(2);
      }
    };
    const surIn = $('#fqSurcharge'), withSur = $('#fqTotalWithSurcharge');
    const syncSurcharge = () => { const base = Number(totIn?.value || 0), pct = Number(surIn?.value || 0); if (withSur) withSur.value = base ? euro(Math.round(base * (100 + pct)) / 100) : ''; };
    if (expIn) expIn.oninput = () => { syncTotal(); syncSurcharge(); };
    if (impIn) impIn.oninput = () => { syncTotal(); syncSurcharge(); };
    if (totIn) totIn.oninput = syncSurcharge;
    if (surIn) surIn.oninput = syncSurcharge;
    syncSurcharge();

    $('#fqBackBtn').onclick = () => renderModal();
    $('#fqCancelBtn').onclick = () => renderModal();

    $('#freightQuoteForm').onsubmit = async e => {
      e.preventDefault();
      const carrier = $('#fqCarrier').value.trim();
      rememberDynamicValue('truckCompany', carrier);
      const vehicleType = $('#fqVehicle').value;
      const ldm = vehicleType === 'Grupagem' ? Number($('#fqLdm')?.value || 0) : 13.6;
      const exportPrice = Number($('#fqExportPrice')?.value || 0);
      const importPrice = Number($('#fqImportPrice')?.value || 0);
      const priceBase = Number($('#fqPrice')?.value || (exportPrice + importPrice) || 0);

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
        actualExtraCosts: quote?.actualExtraCosts || 0
      };

      if (quote?.id) {
        await api('/records/fair_transport_doc/' + encodeURIComponent(quote.id), { method: 'PATCH', json: payload });
        toast('Cotação atualizada');
      } else {
        const res = await api('/records/fair_transport_doc', { method: 'POST', json: payload });
        if (!fid && res?.item) rawDocs.push(res.item);
        toast('Cotação registada');
      }
      if (fid && fairDataFn) {
        const updated = await fairDataFn(fid);
        rawDocs = updated.fair_transport_doc || [];
      }
      renderModal();
    };
  };

  const openExtraCostsEditor = (quote) => {
    modal(`<div class="modal-head">
      <h3>Registo de Desvios & Custos Adicionais</h3>
      <button class="btn" id="fqaBack">Voltar</button>
    </div>
    <form id="extraCostsForm" class="form" style="padding:16px">
      <p style="font-size:12px;color:#64748b;margin-top:0">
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

    $('#fqaBack').onclick = () => renderModal();
    $('#fqaCancel').onclick = () => renderModal();

    $('#extraCostsForm').onsubmit = async e => {
      e.preventDefault();
      const extra = Number($('#fqaExtra').value || 0);
      const notes = $('#fqaNotes').value.trim();
      await api('/records/fair_transport_doc/' + encodeURIComponent(quote.id), {
        method: 'PATCH',
        json: { ...quote, actualExtraCosts: extra, notes }
      });
      toast('Desvios atualizados');
      if (fid && fairDataFn) {
        const updated = await fairDataFn(fid);
        rawDocs = updated.fair_transport_doc || [];
      }
      renderModal();
    };
  };

  renderModal();
}
