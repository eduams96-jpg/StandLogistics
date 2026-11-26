// Ligações interativas do separador "✓ Adjudicações" (#fairSecAdjudications).
import { syncEntityAdjudicationCost } from '../../money/adjudication.js';
import { syncTransportRemoval } from '../../capa-tasks.js';
import { uploadBinaryAttachment } from '../../attachment-upload.js';
import { __pl } from '../pl.js';
import { asksDocKind, docKindFieldsHtml, docKindPeople } from '../../doc-kind-fields.js';

const ATTACH_DEFAULT_CAT = {
  freight_quote: 'Adjudicação · Transporte',
  truck: 'Adjudicação · Transporte',
  travel: 'Reserva / Viagem',
  accommodation: 'Alojamento',
  support_van: 'Reserva / Viagem',
  cost: 'Fatura / Comprovativo',
};
const ATTACH_CATS = [
  'Adjudicação · Transporte',
  'Reserva / Viagem',
  'Alojamento',
  'Fatura / Comprovativo',
  'Proposta / Orçamento',
  'Contrato',
  'Credencial / Acesso',
  'Documento',
  'Outro',
];

export function bindAdjudicationsSection(fid, ctx = {}, d = {}, reopen = () => {}) {
  const sec = document.getElementById('fairSecAdjudications');
  if (!sec) return;
  const { api, records, toast, fairData, goScoped, openQuickTravel } = ctx;
  const full = { ...ctx, openFairDetail: reopen };
  const same = (a, b) => String(a) === String(b);

  const persistTripItem = async (kind, id, amount, isAdj, costs) => {
    const status = isAdj ? 'Adjudicado' : 'Em Cotação';
    if (kind === 'travel') {
      const rec = (d.travel || []).find((x) => same(x.id, id));
      if (!rec) return;
      const passengerStatus = { ...(rec.passengerStatus || {}) };
      if (isAdj) {
        for (const w of rec.workerIds || []) {
          if (!passengerStatus[w] || passengerStatus[w] === 'Por tratar') passengerStatus[w] = 'Emitida';
        }
      }
      await api('/records/travel/' + encodeURIComponent(id), {
        method: 'PATCH',
        json: { ...rec, costAmount: amount, status, passengerStatus },
      });
      await syncEntityAdjudicationCost({
        fairId: fid,
        rubricKey: 'travel',
        entityType: 'travel',
        entityId: id,
        supplierId: rec.supplierId || '',
        vendor: rec.company || '',
        description: `Viagens ${rec.company || ''}`.trim(),
        amount,
        isAdjudicated: isAdj,
        costs,
        api,
      });
    } else if (kind === 'accommodation') {
      const rec = (d.accommodation || []).find((x) => same(x.id, id));
      if (!rec) return;
      const rms = Array.isArray(rec.rooms) ? rec.rooms.map((r) => ({ ...r, adjudicated: isAdj })) : rec.rooms;
      await api('/records/accommodation/' + encodeURIComponent(id), {
        method: 'PATCH',
        json: { ...rec, rooms: rms, costAmount: amount, adjudicatedAmount: isAdj ? amount : 0, status },
      });
      await syncEntityAdjudicationCost({
        fairId: fid,
        rubricKey: 'hotel',
        entityType: 'accommodation',
        entityId: id,
        supplierId: rec.supplierId || '',
        vendor: rec.hotel || '',
        description: `Alojamento ${rec.hotel || ''}`.trim(),
        amount,
        isAdjudicated: isAdj,
        costs,
        api,
      });
    } else if (kind === 'car') {
      const rec = (d.fair_transport_doc || []).find((x) => same(x.id, id));
      if (!rec) return;
      await api('/records/fair_transport_doc/' + encodeURIComponent(id), {
        method: 'PATCH',
        json: { ...rec, rentalCost: amount, status },
      });
      await syncEntityAdjudicationCost({
        fairId: fid,
        rubricKey: 'mobility',
        entityType: 'support_van',
        entityId: id,
        vendor: rec.rentalCompany || '',
        description: `Rent-a-car ${rec.rentalCompany || ''}`.trim(),
        amount,
        isAdjudicated: isAdj,
        costs,
        api,
      });
    }
  };

  sec.addEventListener('change', async (e) => {
    const el = e.target;
    const toggle = el.closest('[data-adj-toggle]');
    const price = el.closest('[data-adj-price]');
    const target = toggle || price;
    if (!target || !sec.contains(target)) return;
    const spec = (toggle?.dataset.adjToggle || price?.dataset.adjPrice || '').split('|');
    const [kind, id] = spec;
    const row = target.closest('tr');
    const priceIn = row?.querySelector('[data-adj-price]');
    const chkIn = row?.querySelector('[data-adj-toggle]');
    const amount = Number(priceIn?.value || 0);
    const isAdj = !!chkIn?.checked;
    if (isAdj && !(amount > 0)) {
      if (toggle) chkIn.checked = false;
      return toast('Indica o valor (€) antes de adjudicar.');
    }
    const costs = await records('cost', { fairId: fid, archived: 'all' });
    await persistTripItem(kind, id, amount, isAdj, costs);
    toast(isAdj ? 'Adjudicado e lançado em Custos' : 'Valor e estado atualizados');
    await reopen(fid);
  });

  sec.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || !sec.contains(b)) return;
    const ds = b.dataset;
    if (b.id === 'adjTripMapBtn') return document.getElementById('fairTripAdjMap')?.click();
    if (ds.adjAttach) {
      const [entityType, entityId] = ds.adjAttach.split('|');
      const label = ds.adjAttachLabel || 'Adjudicação';
      const defCat = ATTACH_DEFAULT_CAT[entityType] || 'Documento';
      const { $, esc, modal, closeModal } = ctx;
      const catOpts = ATTACH_CATS.map(
        (c) => `<option value="${esc(c)}"${c === defCat ? ' selected' : ''}>${esc(c)}</option>`,
      ).join('');
      // Voo/hotel: «Tipo» (parte do pacote por pessoa) e «Pessoa» (vazio = todos neste voo/hotel).
      const packKind = asksDocKind(entityType) && entityType !== 'fair';
      const record = packKind
        ? (d[entityType] || []).find((r) => String(r.id) === String(entityId)) || {}
        : null;
      const catField = packKind
        ? docKindFieldsHtml(esc, {
            entityType,
            people: docKindPeople(entityType, { record, workers: d.workers || [] }),
            kindId: 'adjAttachKind',
            workerId: 'adjAttachWorker',
          })
        : `<label class="full">Categoria<select id="adjAttachCat">${catOpts}</select></label>`;
      modal?.(
        `<div class="modal-head"><div><h3>📎 Anexar documento</h3>` +
          `<small>${esc(label)} · Fica visível aqui e na Central de Documentos</small></div>` +
          `<button class="btn" data-close>Fechar</button></div>` +
          `<form id="adjAttachForm" class="form">` +
          `<label class="full">Ficheiro(s)<input id="adjAttachFiles" type="file" multiple required>` +
          `<small>Máximo 25 MB por ficheiro</small></label>` +
          catField +
          `<div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button>` +
          `<button class="btn primary">Guardar anexo</button></div></form>`,
      );
      const form = $('#adjAttachForm');
      if (form) {
        form.onsubmit = async (ev) => {
          ev.preventDefault();
          const files = [...($('#adjAttachFiles')?.files || [])];
          if (!files.length) return;
          const category = (packKind ? $('#adjAttachKind') : $('#adjAttachCat'))?.value || defCat;
          const workerId = packKind ? $('#adjAttachWorker')?.value || '' : '';
          let done = 0;
          for (const f of files) {
            if (f.size > 25 * 1024 * 1024) {
              toast?.(`${f.name}: máximo 25 MB`);
              continue;
            }
            await uploadBinaryAttachment(
              f,
              { entityType, entityId, fairId: fid, category, ...(workerId ? { workerId } : {}) },
              { token: ctx.getToken?.() },
            );
            done++;
          }
          closeModal?.();
          if (done) {
            toast?.(`${__pl(done, 'anexo guardado e sincronizado', 'anexos guardados e sincronizados')}`);
            await reopen(fid);
          }
        };
      }
      return;
    }
    if (b.id === 'adjAgencyBtn') {
      const m = await import('../../fair-credentials-travel.js');
      return m.openTravelAgencyAndItinerariesModal(fid, fairData, full);
    }
    if (b.id === 'adjOpenFinanceBtn') return goScoped('finance', fid);
    if (ds.adjOpenRt !== undefined) return openQuickTravel?.(fid);
    if (ds.adjOpenTransportEmail !== undefined) {
      const m = await import('../../transport/panel.js');
      return m.openTransportPanel(fid, full, {
        passo: 'adjudicacao',
        quoteId: ds.adjOpenTransportEmail || '',
      });
    }
    if (ds.adjOpenTransportPanel !== undefined) {
      const m = await import('../../transport/panel.js');
      return m.openTransportPanel(fid, full, { passo: 'cotacoes' });
    }
    if (ds.adjUnadjudicateQuote) {
      const qid = ds.adjUnadjudicateQuote;
      if (!confirm('Remover a adjudicação desta cotação de transporte?')) return;
      const qDoc = (d.fair_transport_doc || []).find((x) => same(x.id, qid));
      if (qDoc) {
        await api('/records/fair_transport_doc/' + encodeURIComponent(qid), {
          method: 'PATCH',
          json: { ...qDoc, status: 'Recebida' },
        });
      }
      for (const t of (d.truck || []).filter((x) => x.quoteId != null && same(x.quoteId, qid))) {
        await api('/records/truck/' + encodeURIComponent(t.id), {
          method: 'PATCH',
          json: { ...t, quoteId: '', status: 'Em Cotação' },
        });
      }
      const costs = await records('cost', { fairId: fid, archived: 'all' });
      await syncEntityAdjudicationCost({
        fairId: fid,
        rubricKey: 'trucks',
        entityType: 'freight_quote',
        entityId: qid,
        amount: 0,
        isAdjudicated: false,
        costs,
        api,
      });
      await syncTransportRemoval({ fairId: fid, api }).catch(() => {});
      toast('Adjudicação de transporte removida');
      return reopen(fid);
    }
    if (ds.adjUnadjudicateTruck) {
      const tid = ds.adjUnadjudicateTruck;
      if (!confirm('Remover a adjudicação deste camião?')) return;
      const truck = (d.truck || []).find((x) => same(x.id, tid));
      if (truck) {
        await api('/records/truck/' + encodeURIComponent(tid), {
          method: 'PATCH',
          json: { ...truck, status: 'Em Cotação' },
        });
      }
      const costs = await records('cost', { fairId: fid, archived: 'all' });
      await syncEntityAdjudicationCost({
        fairId: fid,
        rubricKey: 'trucks',
        entityType: 'truck',
        entityId: tid,
        amount: 0,
        isAdjudicated: false,
        costs,
        api,
      });
      await syncTransportRemoval({ fairId: fid, api }).catch(() => {});
      toast('Adjudicação do camião removida');
      return reopen(fid);
    }
    if (b.id === 'adjAwardAllTripsBtn') {
      const pending = [];
      for (const tr of sec.querySelectorAll('input[data-adj-toggle]')) {
        if (tr.checked) continue;
        const [kind, id] = tr.dataset.adjToggle.split('|');
        const amount = Number(tr.closest('tr')?.querySelector('[data-adj-price]')?.value || 0);
        pending.push({ kind, id, amount });
      }
      if (!pending.length) return toast('Não há deslocações pendentes.');
      const hasFlightCost =
        (d.travel || []).some((t) => Number(t.costAmount) > 0) ||
        pending.some((x) => x.kind === 'travel' && x.amount > 0);
      const blocked = pending.filter((x) => !(x.amount > 0) && !(x.kind === 'travel' && hasFlightCost));
      if (blocked.length) {
        return toast('Preenche o valor (€) nas deslocações pendentes antes de adjudicar.');
      }
      const costs = await records('cost', { fairId: fid, archived: 'all' });
      for (const item of pending) await persistTripItem(item.kind, item.id, item.amount, true, costs);
      toast(`${__pl(pending.length, 'deslocação adjudicada', 'deslocações adjudicadas')} em Custos`);
      return reopen(fid);
    }
  });
}
