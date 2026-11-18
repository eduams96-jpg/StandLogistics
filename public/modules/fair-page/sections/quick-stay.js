// Ficha da Feira: janela "Novo Alojamento". `onlyWorkerIds` (opcional) deixa só essas pessoas marcadas.
import { suggestRooms } from '../../rooming-grid.js';
import { syncEntityAdjudicationCost } from '../../money/adjudication.js';

// ctx: { $, $$, esc, api, records, modal, closeModal, toast, selectOptions, validateDateRange, openFairDetail }
export async function openQuickStay(fid, ctx, { onlyWorkerIds } = {}) {
  const {
    $,
    $$,
    esc,
    api,
    records,
    modal,
    closeModal,
    toast,
    selectOptions,
    validateDateRange,
    openFairDetail,
  } = ctx;
  const [suppliers, team, workers, costs] = await Promise.all([
    records('supplier', { archived: 'all' }),
    records('fair_team', { fairId: fid, archived: 'all' }),
    records('worker', { archived: 'all' }),
    records('cost', { fairId: fid, archived: 'all' }),
  ]);
  const hotels = suppliers.filter(
    (s) => !s.archived && (s.categories || []).some((c) => String(c).toLowerCase().includes('hotel')),
  );
  const assigned = new Set(team.map((x) => String(x.workerId)));
  const people = workers.filter((w) => assigned.has(String(w.id)));
  const only = onlyWorkerIds ? new Set(onlyWorkerIds.map(String)) : null;
  const checked = (w) => (!only || only.has(String(w.id)) ? ' checked' : '');
  const person = (w) =>
    `<label><input type="checkbox" value="${esc(w.id)}"${checked(w)}> <span><b>${esc(w.name)}</b><small>${esc(w.role || '')}</small></span></label>`;
  modal(
    `<div class="modal-head"><div><h3>Novo Alojamento</h3><small>Define hotel, datas, valor e adjudicação direta. ` +
      `Depois podes distribuir quartos.</small></div><button class="btn" data-close>Fechar</button></div>` +
      `<form id="quickStay" class="form">` +
      `<label>Hotel / Fornecedor<select id="qsSupplier">${selectOptions(hotels, '', (x) => x.name, 'Sem fornecedor')}</select></label>` +
      `<label>Hotel<input id="qsHotel"></label>` +
      `<label>Check-in<input id="qsIn" type="date"></label><label>Check-out<input id="qsOut" type="date"></label>` +
      `<label>Valor Total Alojamento (€)<input id="qsCost" type="number" step="0.01" min="0" placeholder="0.00"></label>` +
      `<label>Estado Comercial<select id="qsStatus"><option value="Em Cotação">Em Cotação / Reserva</option>` +
      `<option value="Adjudicado">✓ Adjudicado (Lançar em Custos)</option></select></label>` +
      `<label class="full">Pessoas<div class="bulk-list compact">${people.map(person).join('')}</div></label>` +
      `<div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar e distribuir quartos</button></div></form>`,
  );
  $('#qsSupplier').onchange = () => {
    const s = hotels.find((x) => String(x.id) === String($('#qsSupplier').value));
    if (s) $('#qsHotel').value = s.name;
  };
  $('#quickStay').onsubmit = async (e) => {
    e.preventDefault();
    if (!validateDateRange($('#qsIn').value, $('#qsOut').value, 'Alojamento')) return;
    const ids = $$('#quickStay .bulk-list input:checked').map((x) => x.value);
    const hotel = $('#qsHotel').value.trim();
    if (!hotel) return toast('Indica o hotel/alojamento.');
    const costAmount = Number($('#qsCost').value || 0);
    const status = $('#qsStatus').value;
    const supplierId = $('#qsSupplier').value;
    if (status === 'Adjudicado' && !(costAmount > 0)) {
      return toast('Indica o valor (€) para adjudicar e lançar em Custos.');
    }
    const json = {
      fairId: fid,
      supplierId,
      hotel,
      checkin: $('#qsIn').value,
      checkout: $('#qsOut').value,
      costAmount,
      status,
      workerIds: ids,
      rooms: suggestRooms(ids.map(String)),
    };
    const saved = (await api('/records/accommodation', { method: 'POST', json })).item;
    await syncEntityAdjudicationCost({
      fairId: fid,
      rubricKey: 'hotel',
      entityType: 'accommodation',
      entityId: saved.id,
      supplierId,
      vendor: hotel,
      description: `Alojamento ${hotel}`,
      amount: costAmount,
      isAdjudicated: status === 'Adjudicado',
      costs,
      api,
    });
    closeModal();
    toast(
      status === 'Adjudicado'
        ? 'Alojamento criado e adjudicado em Custos'
        : 'Alojamento criado — quartos sugeridos no quadro',
    );
    await openFairDetail(fid);
    document.querySelector('#fairSecStay')?.scrollIntoView({ block: 'start' });
  };
}
