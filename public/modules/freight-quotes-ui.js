// Stand Logistics — Comparador de Cotações de Frete & Controlo de Custos de Transporte
import { buildFreightQuotesModel } from './transport/quotes.js';
import { awardQuote } from './transport/award.js';
import { formatFreightQuoteWhatsAppText, openQuoteEditor, openExtraCostsEditor } from './transport/quote-form.js';

export async function openFreightQuotesModal(fid, fairDataFn, ctx) {
  const { $, $$, esc, euro, api, modal, closeModal, toast, openFairDetail } = ctx;
  const d = fid && fairDataFn ? await fairDataFn(fid) : { fair: { name: 'Geral' }, fair_transport_doc: [], suppliers: [], budget: [], cost: [] };
  const fair = d.fair || {};
  let rawDocs = d.fair_transport_doc || [];
  const allSuppliers = (d.suppliers || []).filter(s => !s.archived);
  const transportSuppliers = allSuppliers.filter(s => (s.categories || []).some(c => /transp|frete|cami|log/i.test(String(c))));
  const supplierNames = [...new Set([...transportSuppliers.map(s => s.name), ...allSuppliers.map(s => s.name)].filter(Boolean))];

  const reload = async (created) => {
    if (fid && fairDataFn) rawDocs = (await fairDataFn(fid)).fair_transport_doc || [];
    else if (created) rawDocs.push(created);
    renderModal();
  };
  const editorEnv = () => ({ ctx, fid, fair, supplierNames, onBack: () => renderModal(), onSaved: reload });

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

    $('#addQuoteBtn').onclick = () => openQuoteEditor(editorEnv());

    $$('[data-award-quote]').forEach(btn => {
      btn.onclick = async () => {
        const qid = btn.dataset.awardQuote;
        const target = model.quotes.find(q => q.id === qid);
        if (!target) return;
        // Abre o quadro de adjudicação com os valores desta cotação; a adjudicação só acontece ao confirmar lá.
        const k = 1 + (Number(target.surchargePct) || 0) / 100, r2 = v => Math.round(v * k * 100) / 100;
        const supplierEmail = target.contactEmail || allSuppliers.find(s => s.name === target.carrier)?.email || '';
        const award = async () => {
          await awardQuote({
            fairId: fid,
            fair,
            quoteId: qid,
            quotes: rawDocs,
            trucks: d.truck || [],
            costs: d.cost || [],
            api,
          });
          toast(`Transporte adjudicado a ${target.carrier} e sincronizado nos Custos!`);
          if (openFairDetail && fid) openFairDetail(fid);
        };
        const m = await import('./transport/adjudication-editor.js');
        m.openAdjudicationEmailModal(fair, d.truck || [], ctx, [], {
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
        openExtraCostsEditor({ ...editorEnv(), quote: target, raw: rawDocs.find((x) => x.id === target.id) });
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
        if (target) openQuoteEditor({ ...editorEnv(), quote: target });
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

  renderModal();
}
