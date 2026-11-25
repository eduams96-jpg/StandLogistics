// Formulários de camião e de documento de transporte da ficha da feira.
// Um camião numa perna adjudicada por cotação nunca ganha um segundo custo (§8.4).
import { fairTransport } from './fair-transport.js';
import { truckLeg } from './legs.js';
import { syncEntityAdjudicationCost } from '../money/adjudication.js';

const LEG_LABEL = { ida: 'Ida', volta: 'Volta' };

export async function openTruckForm(fid, ctx, { id = '', leg = '', forceAdjudicate = false } = {}) {
  const { $, esc, api, records, modal, closeModal, toast, selectOptions, openFairDetail, fairData } = ctx;
  const [old, suppliers, costs, d] = await Promise.all([
    id ? api('/records/truck/' + encodeURIComponent(id)).then((x) => x.item) : Promise.resolve({}),
    records('supplier', { archived: 'all' }),
    records('cost', { fairId: fid, archived: 'all' }),
    fairData(fid),
  ]);
  const trans = suppliers.filter(
    (s) => !s.archived && (s.categories || []).some((c) => String(c).toLowerCase().includes('transport')),
  );
  const pernas = fairTransport(d).pernas;
  const initLeg = leg || truckLeg(old, d.fair);
  const initSt = forceAdjudicate ? 'Adjudicado' : old.status || 'Em Cotação';
  const quoteOf = (l) => {
    const a = pernas[l]?.adjudicacao;
    return a && a.via === 'cotacao' ? a : null;
  };
  const legOptions = ['ida', 'volta']
    .map((l) => `<option value="${l}" ${l === initLeg ? 'selected' : ''}>${LEG_LABEL[l]}</option>`)
    .join('');
  const title = forceAdjudicate
    ? 'Adjudicar / Editar Camião'
    : id
      ? 'Editar Camião'
      : 'Novo Camião / Transporte';
  modal(`<div class="modal-head"><h3>${title}</h3><button class="btn" data-close>Fechar</button></div>
<form id="editTruckForm" class="form">
<label>Perna<select id="etLeg">${legOptions}</select></label>
<label>Transportadora<select id="etSupplier">${selectOptions(trans, old.supplierId, (x) => x.name, 'Sem fornecedor')}</select></label>
<label>Empresa<input id="etCompany" value="${esc(old.company || '')}"></label>
<label>Matrícula<input id="etPlate" value="${esc(old.plate || '')}" placeholder="Ex: 00-AA-00"></label>
<label>Motorista<input id="etDriver" value="${esc(old.driver || '')}"></label>
<label>Data Carga / Partida<input id="etDate" type="date" value="${esc(old.loadingDate || old.date || '')}"></label>
<label>Hora Carga<input id="etTime" type="time" value="${esc(old.loadTime || old.time || '')}"></label>
<label>Local de Carga<input id="etLoadPlace" value="${esc(old.loadPlace || '')}" placeholder="Ex.: Armazém / Porto"></label>
<label>Data Descarga / Chegada<input id="etArrivalDate" type="date" value="${esc(old.arrivalDate || '')}"></label>
<label>Hora Descarga<input id="etArrivalTime" type="time" value="${esc(old.arrivalTime || '')}"></label>
<label>Local de Descarga<input id="etUnloadPlace" value="${esc(old.unloadPlace || '')}" placeholder="Ex.: Recinto / Pavilhão"></label>
<label id="etCostWrap">Valor do Transporte (€)<input id="etCost" type="number" step="0.01" min="0" value="${old.costAmount || ''}" placeholder="0.00"></label>
<label id="etStatusWrap">Estado Comercial
<select id="etStatus"><option value="Em Cotação" ${initSt !== 'Adjudicado' ? 'selected' : ''}>Em Cotação / Planeado</option>
<option value="Adjudicado" ${initSt === 'Adjudicado' ? 'selected' : ''}>✓ Adjudicado (Lançar em Custos)</option></select></label>
<p id="etQuoteNote" class="full tag ok hidden"></p>
<label class="full">Referência / Notas<input id="etRef" value="${esc(old.ref || '')}"></label>
<div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`);

  const refreshQuote = () => {
    const q = quoteOf($('#etLeg').value);
    $('#etCostWrap').style.display = $('#etStatusWrap').style.display = q ? 'none' : '';
    $('#etQuoteNote').classList.toggle('hidden', !q);
    $('#etQuoteNote').textContent = q ? `Adjudicado pela cotação ${q.transportadora}` : '';
  };
  $('#etLeg').onchange = refreshQuote;
  refreshQuote();
  $('#etSupplier').onchange = () => {
    const x = trans.find((s) => String(s.id) === String($('#etSupplier').value));
    if (x) $('#etCompany').value = x.name;
  };
  $('#editTruckForm').onsubmit = async (e) => {
    e.preventDefault();
    const legValue = $('#etLeg').value;
    const q = quoteOf(legValue);
    const company = $('#etCompany').value.trim();
    const supplierId = $('#etSupplier').value;
    const loadDateVal = $('#etDate').value;
    const loadTimeVal = $('#etTime').value;
    const loadPlaceVal = $('#etLoadPlace')?.value.trim() || '';
    const unloadPlaceVal = $('#etUnloadPlace')?.value.trim() || '';
    const fields = {
      leg: legValue,
      supplierId,
      company,
      plate: $('#etPlate').value.trim(),
      date: loadDateVal,
      loadingDate: loadDateVal,
      time: loadTimeVal,
      loadTime: loadTimeVal,
      loadPlace: loadPlaceVal,
      arrivalDate: $('#etArrivalDate')?.value || '',
      arrivalTime: $('#etArrivalTime')?.value || '',
      unloadPlace: unloadPlaceVal,
      route: [loadPlaceVal, unloadPlaceVal].filter(Boolean).join(' → ') || old.route || '',
      driver: $('#etDriver').value.trim(),
      ref: $('#etRef').value.trim(),
    };
    const save = async (body) => {
      if (id) return api('/records/truck/' + encodeURIComponent(id), { method: 'PATCH', json: body });
      return api('/records/truck', { method: 'POST', json: { fairId: fid, ...body } });
    };
    if (q) {
      await save({ ...old, ...fields, status: 'Adjudicado', quoteId: q.quoteId });
      closeModal();
      toast('Camião ligado à cotação adjudicada');
      return openFairDetail(fid);
    }
    const costAmount = Number($('#etCost').value || 0);
    const status = $('#etStatus').value;
    if (status === 'Adjudicado' && !(costAmount > 0))
      return toast('Indica o valor (€) para adjudicar e lançar em Custos.');
    const body = { ...old, ...fields, costAmount, status };
    if (old.quoteId) body.quoteId = '';
    const saved = await save(body);
    const entityId = id || saved?.item?.id;
    if (entityId)
      await syncEntityAdjudicationCost({
        fairId: fid,
        fair: d.fair,
        rubricKey: 'trucks',
        entityType: 'truck',
        entityId,
        supplierId,
        vendor: company,
        description: `Transporte Camião ${company}`,
        amount: costAmount,
        isAdjudicated: status === 'Adjudicado',
        costs,
        api,
      });
    closeModal();
    const done = id ? 'adjudicado e sincronizado em Custos' : 'criado e adjudicado em Custos';
    toast(status === 'Adjudicado' ? `Camião ${done}` : id ? 'Camião atualizado' : 'Camião criado');
    openFairDetail(fid);
  };
}

const DOC_TYPES = [
  'CMR / Guia Internacional',
  'Guia de Transporte Nacional',
  'Passe / Autorização de Pavilhão',
  'Declaração de Deslocação / A1',
  'Seguro de Carga / Viatura',
  'Licença Especial de Trânsito',
  'Outro',
];

export async function openTransportDocForm(fid, ctx, { truckId = '', id = '' } = {}) {
  const { $, esc, api, modal, closeModal, toast, openFairDetail, fairData } = ctx;
  const d = await fairData(fid);
  const old = id ? (await api('/records/fair_transport_doc/' + encodeURIComponent(id))).item : null;
  const trucks = d.truck || [];
  const selectedTruck = old?.truckId || truckId || '';
  const truckOptions = trucks
    .map(
      (t) =>
        `<option value="${esc(t.id)}" ${String(t.id) === String(selectedTruck) ? 'selected' : ''}>${esc(t.company || t.type || 'Viatura')} ${t.plate ? `(${esc(t.plate)})` : ''}</option>`,
    )
    .join('');
  const typeOptions = DOC_TYPES.map(
    (t) => `<option ${t === (old?.docType || '') ? 'selected' : ''}>${t}</option>`,
  ).join('');
  modal(`<div class="modal-head"><h3>${id ? 'Editar' : 'Novo'} Documento de Transporte / Acesso</h3><button class="btn" data-close>Fechar</button></div>
<form id="transDocForm" class="form">
<label>Camião / Viatura<select id="tdTruck"><option value="">(Geral / Não atribuído a camião)</option>${truckOptions}</select></label>
<label>Tipo de Documento<select id="tdDocType" required>${typeOptions}</select></label>
<label>Referência / N.º Documento<input id="tdRef" value="${esc(old?.ref || '')}" placeholder="Ex: CMR 45892 / Guia 2027/12" required></label>
<label>Matrícula / Viatura<input id="tdPlate" value="${esc(old?.plate || '')}" placeholder="Ex: 12-AB-34"></label>
<label>Condutor / Responsável<input id="tdDriver" value="${esc(old?.driver || '')}" placeholder="Ex: João Silva"></label>
<label>Válido De<input id="tdValidFrom" type="date" value="${esc(old?.validFrom || '')}"></label>
<label>Válido Até<input id="tdValidUntil" type="date" value="${esc(old?.validUntil || '')}"></label>
<label class="full">Observações / Notas<textarea id="tdNotes" rows="2" placeholder="Instruções de portaria, código de barras, etc.">${esc(old?.notes || '')}</textarea></label>
<div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar Documento</button></div></form>`);
  $('#transDocForm').onsubmit = async (e) => {
    e.preventDefault();
    const data = {
      fairId: fid,
      truckId: $('#tdTruck').value || '',
      docType: $('#tdDocType').value,
      ref: $('#tdRef').value.trim(),
      plate: $('#tdPlate').value.trim(),
      driver: $('#tdDriver').value.trim(),
      validFrom: $('#tdValidFrom').value,
      validUntil: $('#tdValidUntil').value,
      notes: $('#tdNotes').value.trim(),
    };
    if (id)
      await api('/records/fair_transport_doc/' + encodeURIComponent(id), { method: 'PATCH', json: data });
    else await api('/records/fair_transport_doc', { method: 'POST', json: data });
    closeModal();
    toast('Documento de transporte guardado');
    openFairDetail(fid);
  };
}
