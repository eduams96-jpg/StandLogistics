// Nova Deslocação (formato da folha Excel): uma linha por pessoa com Voo de Ida (verde) e Voo de Volta (rosa),
// com escala opcional, e no mesmo formulário o Hotel e o Rent-a-car da equipa.
// Cada grupo de pessoas com o mesmo voo dá um registo de viagem (Voo Ida / Voo Volta), com a mala por passageiro.
import { syncEntityAdjudicationCost } from './money/adjudication.js';
import { suggestRooms } from './rooming-grid.js';
import { groupTravelLegs } from './travel-leg-groups.js';

const LEGS = [
  { key: 'out', type: 'Voo Ida', label: 'Ida' },
  { key: 'ret', type: 'Voo Volta', label: 'Volta' },
];
const FIELDS = ['flight', 'date', 'from', 'via', 'to', 'time', 'bag'];
const HEAD = {
  flight: 'Voo',
  date: 'Data',
  from: 'De',
  via: 'Escala',
  to: 'Para',
  time: 'Horário',
  bag: 'Mala',
};

export { groupTravelLegs };

// Datas do hotel a partir dos voos: chegada no primeiro voo de ida, saída no último voo de volta.
export function hotelDatesFromLegs(rows = []) {
  const outs = rows
    .map((r) => r.out?.date)
    .filter(Boolean)
    .sort();
  const rets = rows
    .map((r) => r.ret?.date)
    .filter(Boolean)
    .sort();
  return { checkin: outs[0] || '', checkout: rets[rets.length - 1] || '' };
}

export async function openRoundTripTravelModal(fid, ctx, { onlyWorkerIds } = {}) {
  const { $, $$, esc, api, records, modal, closeModal, toast, selectOptions, openFairDetail } = ctx;
  const [workers, team, suppliers, costs] = await Promise.all([
    records('worker', { archived: 'all' }),
    records('fair_team', { fairId: fid, archived: 'all' }),
    records('supplier', { archived: 'all' }),
    records('cost', { fairId: fid, archived: 'all' }),
  ]);
  const assigned = new Set(team.filter((x) => !x.archived).map((x) => String(x.workerId)));
  const people = workers
    .filter((w) => assigned.has(String(w.id)))
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt'));
  const travelSup = suppliers.filter(
    (s) => !s.archived && (s.categories || []).some((c) => /viagen|rent|agênc|agenc/i.test(String(c))),
  );
  const hotelSup = suppliers.filter(
    (s) => !s.archived && (s.categories || []).some((c) => /hotel|aloja/i.test(String(c))),
  );
  const only = onlyWorkerIds ? new Set(onlyWorkerIds.map(String)) : null;
  const on = (w) => (!only || only.has(String(w.id)) ? ' checked' : '');
  const cell = (leg, f) => {
    const type = f === 'date' ? 'date' : f === 'time' ? 'time' : 'text';
    const ph = { flight: 'TP432', from: 'OPO', via: '—', to: 'CDG', bag: '23 kg' }[f] || '';
    return `<td class="rt-${leg} rt-f-${f}"><input type="${type}" data-rt="${leg}.${f}" placeholder="${ph}" ${f === 'via' ? 'title="Escala (opcional), ex.: LIS ou LIS TP1234"' : ''}></td>`;
  };
  const row = (w, all = false) => `<tr ${all ? 'class="rt-all"' : `data-rt-worker="${esc(w.id)}"`}>
      <td class="rt-name">${all ? '<b>Aplicar a todos ↓</b>' : `<label><input type="checkbox" data-rt-on${on(w)}> <b>${esc(w.name)}</b></label>`}</td>
      ${LEGS.map((l) => FIELDS.map((f) => cell(l.key, f)).join('')).join('')}
    </tr>`;
  const cols = 1 + LEGS.length * FIELDS.length;
  modal(`<div class="modal-head"><div><h3>Nova Deslocação · voos, hotel e rent-a-car</h3>
    <small>Uma linha por pessoa. A primeira linha copia os valores para todos. Hotel e rent-a-car são opcionais e usam as mesmas pessoas.</small>
    </div><button class="btn" data-close>Fechar</button></div>
  <form id="rtForm" class="rt-form">
    <div class="rt-top">
      <label>Agência / Fornecedor<select id="rtSupplier">${selectOptions(travelSup, '', (x) => x.name, 'Sem fornecedor')}</select></label>
      <label>Companhia aérea<input id="rtCompany" placeholder="TAP Air Portugal"></label>
      <label>Referência / Localizador<input id="rtRef"></label>
      <label>Valor dos voos (€)<input id="rtCost" type="number" step="0.01" min="0" placeholder="0.00"></label>
      <label>Estado<select id="rtStatus"><option value="Em Cotação">Em Cotação / Reserva</option><option value="Adjudicado">✓ Adjudicado (lançar em Custos)</option></select></label>
    </div>
    <h4 class="rt-h">✈️ Voos</h4>
    <div class="rt-wrap"><table class="rt-table">
      <thead>
        <tr><th rowspan="2" class="rt-name-h">Nome</th><th colspan="${FIELDS.length}" class="rt-out">Voo de ida</th><th colspan="${FIELDS.length}" class="rt-ret">Voo de volta</th></tr>
        <tr>${LEGS.map((l) => FIELDS.map((f) => `<th class="rt-${l.key}">${HEAD[f]}</th>`).join('')).join('')}</tr>
      </thead>
      <tbody>${people.length ? row(null, true) + people.map((w) => row(w)).join('') : `<tr><td colspan="${cols}" class="rt-empty">Esta Feira ainda não tem equipa atribuída.</td></tr>`}</tbody>
    </table></div>
    <div class="rt-extras">
      <fieldset class="rt-box" id="rtHotelBox">
        <legend>🏨 Hotel <small>opcional</small></legend>
        <label class="rt-span2">Hotel<input id="rtHotel" list="rtHotelList" placeholder="Nome do hotel">
          <datalist id="rtHotelList">${hotelSup
            .map(
              (s) => `<option value="${esc(s.name)}">
          </option>`,
            )
            .join('')}</datalist></label>
        <label>Check-in<input id="rtHotelIn" type="date"></label>
        <label>Check-out<input id="rtHotelOut" type="date"></label>
        <label>Valor (€)<input id="rtHotelCost" type="number" step="0.01" min="0" placeholder="0.00"></label>
        <small class="rt-span2 rt-hint">As datas seguem os voos (chegada → regresso) até as alterares. Os quartos ficam sugeridos (Twin) no quadro da ficha.</small>
      </fieldset>
      <fieldset class="rt-box" id="rtCarBox">
        <legend>🚗 Rent-a-car <small>opcional</small></legend>
        <label>Empresa<input id="rtCarCo" placeholder="Europcar, Sixt…"></label>
        <label>Viatura / categoria<input id="rtCarType" placeholder="Carrinha 9 lugares"></label>
        <label>Levantamento<input id="rtCarPickDate" type="date"></label>
        <label>Local<input id="rtCarPickLoc" placeholder="Aeroporto CDG"></label>
        <label>Entrega<input id="rtCarRetDate" type="date"></label>
        <label>Local<input id="rtCarRetLoc" placeholder="Aeroporto CDG"></label>
        <label>Referência<input id="rtCarRef"></label>
        <label>Valor (€)<input id="rtCarCost" type="number" step="0.01" min="0" placeholder="0.00"></label>
      </fieldset>
    </div>
    <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar deslocação</button></div>
  </form>`);
  $('#rtSupplier').onchange = () => {
    const s = travelSup.find((x) => String(x.id) === String($('#rtSupplier').value));
    if (s && !$('#rtCompany').value) $('#rtCompany').value = s.name;
  };
  const readRows = (onlyOn = true) =>
    $$('[data-rt-worker]')
      .filter((tr) => !onlyOn || tr.querySelector('[data-rt-on]')?.checked)
      .map((tr) => {
        const r = { workerId: tr.dataset.rtWorker, out: {}, ret: {} };
        tr.querySelectorAll('[data-rt]').forEach((i) => {
          const [leg, f] = i.dataset.rt.split('.');
          r[leg][f] = i.value;
        });
        return r;
      });
  // Datas do hotel e do rent-a-car acompanham os voos até serem alteradas à mão
  const touched = new Set();
  ['#rtHotelIn', '#rtHotelOut', '#rtCarPickDate', '#rtCarRetDate'].forEach((sel) => {
    $(sel).addEventListener('input', () => touched.add(sel));
  });
  const syncDates = () => {
    const { checkin, checkout } = hotelDatesFromLegs(readRows());
    [
      ['#rtHotelIn', checkin],
      ['#rtHotelOut', checkout],
      ['#rtCarPickDate', checkin],
      ['#rtCarRetDate', checkout],
    ].forEach(([sel, v]) => {
      if (!touched.has(sel)) $(sel).value = v;
    });
    const dest = readRows()
      .map((r) => r.out?.to)
      .find(Boolean);
    if (dest)
      ['#rtCarPickLoc', '#rtCarRetLoc'].forEach((sel) => {
        if (!$(sel).value || $(sel).dataset.auto === '1') {
          $(sel).value = dest;
          $(sel).dataset.auto = '1';
        }
      });
  };
  ['#rtCarPickLoc', '#rtCarRetLoc'].forEach((sel) =>
    $(sel).addEventListener('input', () => {
      $(sel).dataset.auto = '0';
    }),
  );
  // linha "Aplicar a todos": copia o valor para as linhas das pessoas
  $$('.rt-all [data-rt]').forEach((inp) => {
    inp.oninput = inp.onchange = () => {
      $$(`[data-rt-worker] [data-rt="${inp.dataset.rt}"]`).forEach((x) => {
        x.value = inp.value;
      });
      syncDates();
    };
  });
  $$('[data-rt-worker] [data-rt]').forEach((inp) => inp.addEventListener('change', syncDates));
  $$('[data-rt-on]').forEach((inp) => inp.addEventListener('change', syncDates));

  $('#rtForm').onsubmit = async (e) => {
    e.preventDefault();
    const rows = readRows();
    const legs = LEGS.map((l) => ({ ...l, groups: groupTravelLegs(rows, l.key) }));
    const hotel = $('#rtHotel').value.trim(),
      carCo = $('#rtCarCo').value.trim();
    if (!legs.some((l) => l.groups.length) && !hotel && !carCo)
      return toast('Indica a data de um voo, um hotel ou um rent-a-car.');
    const costAmount = Number($('#rtCost').value || 0),
      status = $('#rtStatus').value,
      company = $('#rtCompany').value.trim(),
      supplierId = $('#rtSupplier').value,
      ref = $('#rtRef').value.trim();
    const hotelCost = Number($('#rtHotelCost').value || 0),
      carCost = Number($('#rtCarCost').value || 0);
    const adj = status === 'Adjudicado';
    if (adj && legs.some((l) => l.groups.length) && !(costAmount > 0))
      return toast('Indica o valor dos voos (€) para adjudicar e lançar em Custos.');
    if (adj && hotel && !(hotelCost > 0)) return toast('Indica o valor do hotel (€) para adjudicar.');
    if (adj && carCo && !(carCost > 0)) return toast('Indica o valor do rent-a-car (€) para adjudicar.');
    if (
      hotel &&
      $('#rtHotelIn').value &&
      $('#rtHotelOut').value &&
      $('#rtHotelOut').value < $('#rtHotelIn').value
    )
      return toast('O check-out do hotel é antes do check-in.');
    const ids = rows.map((r) => String(r.workerId));
    const done = [];
    let first = null;
    for (const l of legs)
      for (const g of l.groups) {
        const passengerStatus = Object.fromEntries(
          g.workerIds.map((id) => [id, adj ? 'Emitida' : 'Por tratar']),
        );
        const res = await api('/records/travel', {
          method: 'POST',
          json: {
            fairId: fid,
            type: l.type,
            supplierId,
            company,
            ref,
            date: g.date,
            time: g.time,
            flightNumber: g.flightNumber,
            origin: g.origin,
            stopover: g.stopover,
            destination: g.destination,
            workerIds: g.workerIds,
            passengerStatus,
            passengerBaggage: g.baggage,
            status,
            costAmount: first ? 0 : costAmount,
          },
        });
        if (!first) first = res?.item || null;
      }
    // o valor total dos voos fica no primeiro registo (é esse que é lançado em Custos ao adjudicar)
    if (first?.id) {
      await syncEntityAdjudicationCost({
        fairId: fid,
        rubricKey: 'travel',
        entityType: 'travel',
        entityId: first.id,
        supplierId,
        vendor: company,
        description: `Viagens ${company || ''}`.trim(),
        amount: costAmount,
        isAdjudicated: adj,
        costs,
        api,
      });
      const n = legs.reduce((s, l) => s + l.groups.length, 0);
      done.push(n === 1 ? '1 voo' : `${n} voos`);
    }
    if (hotel) {
      const hs = hotelSup.find((s) => s.name === hotel);
      const st = (
        await api('/records/accommodation', {
          method: 'POST',
          json: {
            fairId: fid,
            supplierId: hs?.id || '',
            hotel,
            checkin: $('#rtHotelIn').value,
            checkout: $('#rtHotelOut').value,
            costAmount: hotelCost,
            status,
            workerIds: ids,
            rooms: suggestRooms(ids),
          },
        })
      ).item;
      if (st?.id)
        await syncEntityAdjudicationCost({
          fairId: fid,
          rubricKey: 'hotel',
          entityType: 'accommodation',
          entityId: st.id,
          supplierId: hs?.id || '',
          vendor: hotel,
          description: `Alojamento ${hotel}`,
          amount: hotelCost,
          isAdjudicated: adj,
          costs,
          api,
        });
      done.push('hotel');
    }
    if (carCo) {
      const car = (
        await api('/records/fair_transport_doc', {
          method: 'POST',
          json: {
            fairId: fid,
            docType: 'support_van',
            ownership: 'Aluguer (Rent-a-Car)',
            vanType: $('#rtCarType').value.trim(),
            plate: '',
            rentalCompany: carCo,
            rentalRef: $('#rtCarRef').value.trim(),
            rentalCost: carCost,
            pickupDate: $('#rtCarPickDate').value,
            pickupLocation: $('#rtCarPickLoc').value.trim(),
            returnDate: $('#rtCarRetDate').value,
            returnLocation: $('#rtCarRetLoc').value.trim(),
            passengerIds: ids,
            status,
          },
        })
      ).item;
      if (car?.id)
        await syncEntityAdjudicationCost({
          fairId: fid,
          rubricKey: 'mobility',
          entityType: 'support_van',
          entityId: car.id,
          vendor: carCo,
          description: `Rent-a-car ${carCo}`,
          amount: carCost,
          isAdjudicated: adj,
          costs,
          api,
        });
      done.push('rent-a-car');
    }
    closeModal();
    toast(`Criado: ${done.join(', ')}${adj ? ' · adjudicado em Custos' : ''}`);
    openFairDetail(fid);
  };
}
