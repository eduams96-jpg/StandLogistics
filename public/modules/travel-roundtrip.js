// Quadro Único de Deslocações da Equipa: voos (com múltiplas linhas e adjudicação individual),
// hotel em formato Excel (adjudicação por quarto) e multi rent-a-car com horários e adjudicação por carro.
import { BAGGAGE_OPTIONS, BAGGAGE_SHORT, groupTravelLegs } from './travel-leg-groups.js';
import { buildHotelDraftController } from './travel-hotel-draft.js';
import { setupHotelRates } from './hotel-rates-ui.js';
import { buildCarDraftController } from './travel-car-draft.js';
import {
  fillFlightRowFromRecords,
  prefillRoundTripBoard,
  persistRoundTripBoard,
} from './travel-roundtrip-sync.js';

const LEGS = [
  { key: 'out', type: 'Voo Ida', label: 'Ida' },
  { key: 'ret', type: 'Voo Volta', label: 'Volta' },
];
const FIELDS = ['flight', 'date', 'from', 'to', 'times', 'bag'];
const HEAD = {
  flight: 'Voo',
  date: 'Data',
  from: 'De',
  to: 'Para',
  times: 'Saída / Chegada',
  bag: 'Mala',
};

export { groupTravelLegs };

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
  const { $, $$, esc, api, records, modal, closeModal, toast, selectOptions, openFairDetail, euro } = ctx;
  const [workers, team, suppliers, costs, existingTravels, existingStays, existingDocs] = await Promise.all([
    records('worker', { archived: 'all' }),
    records('fair_team', { fairId: fid, archived: 'all' }),
    records('supplier', { archived: 'all' }),
    records('cost', { fairId: fid, archived: 'all' }),
    records('travel', { fairId: fid, archived: 'all' }),
    records('accommodation', { fairId: fid, archived: 'all' }),
    records('fair_transport_doc', { fairId: fid, archived: 'all' }),
  ]);

  const activeTravels = (existingTravels || []).filter((x) => !x.archived);
  const activeStays = (existingStays || []).filter((x) => !x.archived);
  const activeCars = (existingDocs || []).filter(
    (x) => !x.archived && x.docType === 'support_van' && /aluguer/i.test(String(x.ownership || '')),
  );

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
  const existingPaxIds = new Set(
    activeTravels.flatMap((t) => (t.workerIds || [t.workerId]).filter(Boolean).map(String)),
  );
  const isChecked = (w) => {
    const id = String(w.id);
    if (only && only.has(id)) return true;
    if (activeTravels.length) return existingPaxIds.has(id);
    return !only;
  };
  const on = (w) => (isChecked(w) ? ' checked' : '');
  const bagOpts =
    `<option value="">—</option>` +
    BAGGAGE_OPTIONS.map((b) => `<option value="${esc(b)}">${esc(BAGGAGE_SHORT[b] || b)}</option>`).join('');

  const priceCell = (kind) =>
    `<td class="rt-price rt-p-${kind}"><input type="number" step="0.01" min="0" data-rt-price="${kind}" ` +
    `placeholder="0.00" aria-label="${
      kind === 'total' ? 'Total voos' : kind === 'out' ? 'Voo Ida' : 'Voo Volta'
    }"></td>`;

  const cell = (leg, f, rowKey) => {
    if (f === 'bag') {
      return `<td class="rt-${leg} rt-f-bag"><select data-rt="${leg}.bag" aria-label="Mala">${bagOpts}</select></td>`;
    }
    if (f === 'times') {
      return (
        `<td class="rt-${leg} rt-f-times"><div class="rt-times">` +
        `<input type="time" data-rt="${leg}.time" aria-label="Hora de saída (${leg})" title="Hora de saída">` +
        `<span>–</span>` +
        `<input type="time" data-rt="${leg}.arrivalTime" aria-label="Hora de chegada (${leg})" title="Hora de chegada">` +
        `</div></td>`
      );
    }
    if (f === 'to') {
      return (
        `<td class="rt-${leg} rt-f-to"><div class="rt-to-wrap">` +
        `<input type="text" data-rt="${leg}.to" placeholder="CDG" aria-label="Destino (${leg})">` +
        `<button type="button" class="rt-stop-pill" data-rt-stop-toggle="${esc(rowKey)}|${leg}" ` +
        `title="Adicionar ou editar escala neste voo">+ Escala</button></div></td>`
      );
    }
    const type = f === 'date' ? 'date' : 'text';
    const ph = { flight: 'TP432', from: 'OPO' }[f] || '';
    return `<td class="rt-${leg} rt-f-${f}"><input type="${type}" data-rt="${leg}.${f}" placeholder="${ph}"></td>`;
  };

  const cols = 1 + 3 + LEGS.length * FIELDS.length + 1;

  const stopoverSubRow = (rowKey, isAll = false) => {
    const legStopBox = (l) =>
      `<div class="rt-stop-panel hidden rt-stop-${l.key}" data-rt-stop-leg="${l.key}">` +
      `<div class="rt-stop-head"><b>⇄ Escala · Voo de ${l.label}</b>` +
      `<div class="rt-stop-actions">` +
      `<button type="button" class="btn compact danger" data-rt-stop-clear="${l.key}">Remover escala</button>` +
      `<button type="button" class="btn compact" data-rt-stop-close>Fechar</button></div></div>` +
      `<div class="rt-stop-steps">` +
      `<div class="rt-stop-step"><span class="rt-leg-tag">1.º Voo</span>` +
      `<span class="rt-leg-route"><b data-rt-stop-orig="${l.key}">—</b> →</span>` +
      `<label>Aeroporto da escala<input type="text" data-rt-sub="${l.key}.via" placeholder="Ex: LIS / MAD"></label>` +
      `<label>Chegada à escala<input type="time" data-rt-sub-leg1-arr="${l.key}"></label></div>` +
      `<div class="rt-stop-step"><span class="rt-leg-tag">2.º Voo (Ligação)</span>` +
      `<span class="rt-leg-route"><b data-rt-stop-via="${l.key}">Escala</b> → <b data-rt-stop-dest="${l.key}">—</b></span>` +
      `<label>N.º 2.º Voo<input type="text" data-rt-sub="${l.key}.viaFlight" placeholder="Ex: TP434"></label>` +
      `<label>Saída ligação<input type="time" data-rt-sub="${l.key}.viaTime"></label>` +
      `<label>Chegada destino<input type="time" data-rt-sub="${l.key}.viaArrival"></label></div>` +
      `</div></div>`;
    return `<tr class="rt-stop-row hidden" data-rt-stop-row="${esc(rowKey)}" data-open-leg="" ${
      isAll ? 'data-rt-stop-all="1"' : ''
    }><td colspan="${cols}">${LEGS.map(legStopBox).join('')}</td></tr>`;
  };

  const row = (w, all = false) => {
    const key = all ? 'all' : String(w.id);
    const adjCell = all
      ? `<td class="rt-adj-cell"><input type="checkbox" data-rt-adj-all title="Marcar ✓ para adjudicar ou desmarcar todos"></td>`
      : `<td class="rt-adj-cell"><input type="checkbox" data-rt-adj aria-label="Adjudicar linha"></td>`;
    return (
      `<tr ${all ? 'class="rt-all"' : `data-rt-worker="${esc(w.id)}"`}>` +
      `<td class="rt-name">${
        all
          ? '<b>Aplicar a todos ↓</b>'
          : `<label><input type="checkbox" data-rt-on${on(w)}> <b>${esc(w.name)}</b></label>`
      }</td>` +
      `${priceCell('total')}${priceCell('out')}${priceCell('ret')}` +
      `${LEGS.map((l) => FIELDS.map((f) => cell(l.key, f, key)).join('')).join('')}${adjCell}</tr>` +
      stopoverSubRow(key, all)
    );
  };

  const defaultSupId = activeTravels.find((t) => t.supplierId)?.supplierId || '';
  modal(`<div class="modal-head"><div><h3>✈️ Deslocações da Equipa</h3>
    <small>Quadro único da feira (voos, quartos e rent-a-car). Acrescenta novas linhas ou marca ✓ Adj. em cada voo, quarto ou carro.</small>
    </div><button class="btn" data-close>Fechar</button></div>
  <form id="rtForm" class="rt-form">
    <div class="rt-top">
      <label>Agência / Fornecedor<select id="rtSupplier">${selectOptions(travelSup, defaultSupId, (x) => x.name, 'Sem fornecedor')}</select></label>
      <label>Companhia aérea<input id="rtCompany" placeholder="TAP Air Portugal"></label>
      <label>Referência / Localizador<input id="rtRef"></label>
      <label>Valor Total Voos (€)<input id="rtCost" type="number" step="0.01" min="0" placeholder="0.00"></label>
    </div>
    <div class="rt-sec-head"><h4 class="rt-h">✈️ Voos</h4>
      <div class="rt-leg-switch" role="group" aria-label="Mostrar voos">
        <button type="button" data-rt-legview="out">🛫 Ida</button><button type="button" data-rt-legview="ret">🛬 Volta</button><button
          type="button" data-rt-legview="all">Ida + Volta</button>
      </div>
      <button type="button" class="btn compact" id="rtMirrorReturn" title="Preenche De/Para da volta com o inverso da ida (só onde estiver vazio)">⇄ Volta = inverso da ida</button>
      <button type="button" class="btn compact" id="rtAddFlightRow" title="Adicionar linha extra (ex.: novo voo ou regresso antecipado)">+ Adicionar voo extra</button>
    </div>
    <div class="rt-wrap"><table class="rt-table" id="rtFlightsTable">
      <thead>
        <tr><th rowspan="2" class="rt-name-h">Nome</th><th colspan="3" class="rt-prices-h">Valores (€)</th>
          <th colspan="${FIELDS.length}" class="rt-out">Voo de ida</th>
          <th colspan="${FIELDS.length}" class="rt-ret">Voo de volta</th>
          <th rowspan="2" class="rt-adj-h" title="Marcar ✓ para adjudicar esta linha e lançar em Custos">Adj.</th></tr>
        <tr><th class="rt-price-h">Total Voos</th><th class="rt-price-h">Voo Ida</th>
          <th class="rt-price-h">Voo Volta</th>${LEGS.map((l) =>
            FIELDS.map((f) => `<th class="rt-${l.key}">${HEAD[f]}</th>`).join(''),
          ).join('')}</tr>
      </thead>
      <tbody id="rtFlightsBody">${
        people.length
          ? row(null, true) + people.map((w) => row(w)).join('')
          : `<tr><td colspan="${cols}" class="rt-empty">Esta Feira ainda não tem equipa atribuída.</td></tr>`
      }</tbody>
    </table></div>
    <div class="rt-extras-stack">
      <fieldset class="rt-box rt-hotel-box" id="rtHotelBox">
        <legend>🏨 Hotel <small>formato Excel · adjudicação por quarto</small></legend>
        <div class="rth-top">
          <label class="rth-wide">Hotel padrão<input id="rtHotel" list="rtHotelList" placeholder="Nome do hotel">
            <datalist id="rtHotelList">${hotelSup.map((s) => `<option value="${esc(s.name)}"></option>`).join('')}</datalist></label>
          <label>Check-in padrão<input id="rtHotelIn" type="date"></label>
          <label>Check-out padrão<input id="rtHotelOut" type="date"></label>
          <label>Total Hotel (€)<input id="rtHotelCost" type="number" step="0.01" min="0" placeholder="0.00"></label>
          <div class="rth-btns">
            <button type="button" class="btn compact" id="rtApplyHotelAll" title="Copiar hotel padrão para todos os quartos">Aplicar hotel a todos</button>
            <button type="button" class="btn compact" id="rtAddTwin">+ TWIN</button>
            <button type="button" class="btn compact" id="rtAddSingle">+ SINGLE</button>
            <button type="button" class="btn compact" id="rtAddTriple">+ TRIPLE</button>
            <button type="button" class="btn compact" id="rtSuggestRooms">Sugerir quartos</button>
          </div>
        </div>
        <div class="rth-rates">
          <div class="rth-rates-title"><b>💶 Tarifa por noite</b><small>contrato direto com o hotel · guarda-se nesta feira e passa para a próxima edição</small></div>
          <label>SINGLE €/noite<input id="rtRateSINGLE" type="number" step="0.01" min="0" placeholder="65.00"></label>
          <label>TWIN €/noite<input id="rtRateTWIN" type="number" step="0.01" min="0" placeholder="130.00"></label>
          <label>TRIPLE €/noite<input id="rtRateTRIPLE" type="number" step="0.01" min="0" placeholder="0.00"></label>
          <label>Taxa turística €/pessoa/noite<input id="rtRateTax" type="number" step="0.01" min="0" placeholder="0.00"></label>
          <label>Máx. noites com taxa<input id="rtRateTaxMax" type="number" step="1" min="0" placeholder="todas" title="Vazio = todas as noites; senão só as primeiras N noites de cada pessoa"></label>
          <div class="rth-btns">
            <button type="button" class="btn compact primary" id="rtApplyRates" title="Preço de cada quarto = noites × tarifa + taxa turística">Calcular preços dos quartos</button>
            <button type="button" class="btn compact" id="rtShowNights">📅 Noite a noite</button>
          </div>
          <small class="rth-rates-note" id="rtRatesStale" role="status"></small>
          <small class="rth-rates-note" id="rtRatesNote"></small>
        </div>
        <div id="rtNightsHost" class="rth-nights hidden"></div>
        <div id="rtHotelTableHost" class="rth-host"></div>
      </fieldset>
      <fieldset class="rt-box rt-car-box" id="rtCarBox">
        <legend>🚗 Rent-a-car <small>opcional · múltiplas viaturas com adjudicação individual</small></legend>
        <div class="rtc-toolbar"><button type="button" class="btn compact" id="rtAddCarBtn">+ Adicionar carro</button></div>
        <div id="rtCarListHost" class="rtc-list"></div>
      </fieldset>
    </div>
    <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar deslocação</button></div>
  </form>`);

  $('#rtSupplier').onchange = () => {
    const s = travelSup.find((x) => String(x.id) === String($('#rtSupplier').value));
    if (s && !$('#rtCompany').value) $('#rtCompany').value = s.name;
  };

  const flightsBody = $('#rtFlightsBody');
  const readRows = (onlyOn = true) =>
    $$('[data-rt-worker], [data-rt-extra]')
      .filter((tr) => !onlyOn || tr.querySelector('[data-rt-on]')?.checked)
      .map((tr) => {
        const wid = tr.dataset.rtWorker || tr.querySelector('[data-rt-worker-select]')?.value || '';
        const rowKey = tr.dataset.rtWorker || tr.dataset.rtExtra || '';
        const stopTr = rowKey ? $(`[data-rt-stop-row="${CSS.escape(rowKey)}"]`) : null;
        const r = {
          workerId: wid,
          out: {},
          ret: {},
          prices: {},
          adjudicated: Boolean(tr.querySelector('[data-rt-adj]')?.checked),
        };
        tr.querySelectorAll('[data-rt]').forEach((i) => {
          const [leg, f] = i.dataset.rt.split('.');
          r[leg][f] = i.value;
        });
        stopTr?.querySelectorAll('[data-rt-sub]').forEach((i) => {
          const [leg, f] = i.dataset.rtSub.split('.');
          r[leg][f] = i.value;
        });
        r.prices = {
          total: Number(tr.querySelector('[data-rt-price="total"]')?.value || 0),
          out: Number(tr.querySelector('[data-rt-price="out"]')?.value || 0),
          ret: Number(tr.querySelector('[data-rt-price="ret"]')?.value || 0),
        };
        return r;
      });

  const syncRowPriceTotal = (tr) => {
    const outIn = tr.querySelector('[data-rt-price="out"]');
    const retIn = tr.querySelector('[data-rt-price="ret"]');
    const totIn = tr.querySelector('[data-rt-price="total"]');
    if (!totIn || totIn.dataset.manual === '1') return;
    const sum = (Number(outIn?.value) || 0) + (Number(retIn?.value) || 0);
    totIn.value = sum > 0 ? sum.toFixed(2) : '';
  };

  const syncTopCost = () => {
    const costEl = $('#rtCost');
    if (!costEl || costEl.dataset.manual === '1') return;
    const total = $$('[data-rt-worker], [data-rt-extra]')
      .filter((tr) => tr.querySelector('[data-rt-on]')?.checked)
      .reduce((n, tr) => n + (Number(tr.querySelector('[data-rt-price="total"]')?.value) || 0), 0);
    if (total > 0) costEl.value = total.toFixed(2);
    else if ($$('[data-rt-price="total"]').some((x) => x.dataset.touched === '1')) costEl.value = '';
  };

  const mainTrForKey = (key) =>
    key === 'all'
      ? $('tr.rt-all')
      : $(`tr[data-rt-worker="${CSS.escape(key)}"], tr[data-rt-extra="${CSS.escape(key)}"]`);

  const syncStopBadge = (stopTr) => {
    const key = stopTr?.dataset.rtStopRow;
    if (!key) return;
    const mainTr = mainTrForKey(key);
    for (const leg of ['out', 'ret']) {
      const via = stopTr.querySelector(`[data-rt-sub="${leg}.via"]`)?.value?.trim() || '';
      const hasSub = Boolean(
        via ||
        stopTr.querySelector(`[data-rt-sub="${leg}.viaFlight"]`)?.value?.trim() ||
        stopTr.querySelector(`[data-rt-sub="${leg}.viaTime"]`)?.value ||
        stopTr.querySelector(`[data-rt-sub="${leg}.viaArrival"]`)?.value,
      );
      const pill = mainTr?.querySelector(`[data-rt-stop-toggle="${CSS.escape(key)}|${leg}"]`);
      if (pill) {
        pill.textContent = via ? `via ${via}` : hasSub ? 'Escala' : '+ Escala';
        const isOpen = !stopTr.classList.contains('hidden') && stopTr.dataset.openLeg === leg;
        pill.classList.toggle('active', hasSub || isOpen);
      }
      const origEl = stopTr.querySelector(`[data-rt-stop-orig="${leg}"]`);
      const viaEl = stopTr.querySelector(`[data-rt-stop-via="${leg}"]`);
      const destEl = stopTr.querySelector(`[data-rt-stop-dest="${leg}"]`);
      const arrIn = stopTr.querySelector(`[data-rt-sub-leg1-arr="${leg}"]`);
      if (origEl) origEl.textContent = mainTr?.querySelector(`[data-rt="${leg}.from"]`)?.value?.trim() || '—';
      if (viaEl) viaEl.textContent = via || 'Escala';
      if (destEl) destEl.textContent = mainTr?.querySelector(`[data-rt="${leg}.to"]`)?.value?.trim() || '—';
      if (arrIn && document.activeElement !== arrIn) {
        arrIn.value = mainTr?.querySelector(`[data-rt="${leg}.arrivalTime"]`)?.value || '';
      }
    }
  };

  let extraSeq = 0;
  const addExtraFlightRow = ({ workerId = '', outRec = null, retRec = null } = {}) => {
    if (!people.length || !flightsBody) return;
    const emptyTr = flightsBody.querySelector('.rt-empty')?.closest('tr');
    if (emptyTr) emptyTr.remove();
    const key = `extra_${++extraSeq}`;
    const opts =
      `<option value="">— Pessoa —</option>` +
      people
        .map(
          (w) =>
            `<option value="${esc(w.id)}" ${String(w.id) === String(workerId) ? 'selected' : ''}>${esc(
              w.name,
            )}</option>`,
        )
        .join('');
    const html =
      `<tr class="rt-extra-row" data-rt-extra="${key}">` +
      `<td class="rt-name rt-extra-name"><input type="checkbox" data-rt-on checked aria-label="Incluir">` +
      `<select data-rt-worker-select aria-label="Pessoa">${opts}</select>` +
      `<button type="button" class="icon-btn danger rt-extra-del" data-rt-extra-del="${key}" ` +
      `title="Remover voo extra">×</button></td>` +
      `${priceCell('total')}${priceCell('out')}${priceCell('ret')}` +
      `${LEGS.map((l) => FIELDS.map((f) => cell(l.key, f, key)).join('')).join('')}` +
      `<td class="rt-adj-cell"><input type="checkbox" data-rt-adj aria-label="Adjudicar linha"></td></tr>` +
      stopoverSubRow(key, false);
    flightsBody.insertAdjacentHTML('beforeend', html);
    const tr = flightsBody.querySelector(`tr[data-rt-extra="${key}"]`);
    const stopTr = flightsBody.querySelector(`tr[data-rt-stop-row="${key}"]`);
    if (tr && (outRec || retRec)) {
      fillFlightRowFromRecords({ tr, stopTr, wid: String(workerId), outRec, retRec, syncStopBadge });
    }
  };

  $('#rtAddFlightRow').onclick = () => addExtraFlightRow();
  // Ver só a ida, só a volta ou as duas (tabela sem deslocar para o lado); a escolha fica guardada.
  const setLegView = (view) => {
    const table = $('#rtFlightsTable');
    if (!table) return;
    for (const v of ['out', 'ret', 'all']) table.classList.toggle(`rt-view-${v}`, v === view);
    $$('[data-rt-legview]').forEach((b) => b.classList.toggle('active', b.dataset.rtLegview === view));
    try {
      localStorage.setItem('slRtLegView', view);
    } catch {}
  };
  $$('[data-rt-legview]').forEach((b) => (b.onclick = () => setLegView(b.dataset.rtLegview)));
  let savedView = 'out';
  try {
    savedView = localStorage.getItem('slRtLegView') || 'out';
  } catch {}
  setLegView(['out', 'ret', 'all'].includes(savedView) ? savedView : 'out');
  // Volta = inverso da ida: De/Para da volta vazios recebem Para/De da ida, em todas as linhas.
  $('#rtMirrorReturn').onclick = () => {
    let n = 0;
    $$('#rtFlightsTable tbody tr').forEach((tr) => {
      const get = (k) => tr.querySelector(`[data-rt="${k}"]`);
      for (const [dst, src] of [
        ['ret.from', 'out.to'],
        ['ret.to', 'out.from'],
      ]) {
        const d = get(dst),
          s = get(src);
        if (d && s && !d.value.trim() && s.value.trim()) {
          d.value = s.value.trim();
          d.dispatchEvent(new Event('input', { bubbles: true }));
          n++;
        }
      }
    });
    setLegView('ret');
    toast(
      n
        ? 'Volta preenchida com o inverso da ida — confirma datas e horas.'
        : 'Nada a preencher: a volta já tem De/Para.',
    );
  };

  const hotelRates = setupHotelRates({ $, api, records, esc, toast, fid, euro });
  const hotelDraft = buildHotelDraftController({
    host: $('#rtHotelTableHost'),
    people,
    defaultHotelInput: $('#rtHotel'),
    defaultInInput: $('#rtHotelIn'),
    defaultOutInput: $('#rtHotelOut'),
    totalCostInput: $('#rtHotelCost'),
    readFlightRows: readRows,
    esc,
    euro,
    getRates: () => hotelRates.readRates(),
    onRoomsChanged: () => hotelRates.paintNights(),
  });
  hotelRates.attach(hotelDraft);
  const carDraft = buildCarDraftController({ host: $('#rtCarListHost'), esc });

  $('#rtApplyHotelAll').onclick = () => {
    const val = $('#rtHotel').value.trim();
    if (!val) return toast('Escreve primeiro o nome no campo "Hotel padrão".');
    if (!hotelDraft.applyHotelToAll(val)) return toast('Adiciona pelo menos um quarto à tabela primeiro.');
    toast(`Hotel "${val}" aplicado a todos os quartos`);
  };
  $('#rtAddTwin').onclick = () => hotelDraft.addRoom('TWIN');
  $('#rtAddSingle').onclick = () => hotelDraft.addRoom('SINGLE');
  $('#rtAddTriple').onclick = () => hotelDraft.addRoom('TRIPLE');
  $('#rtSuggestRooms').onclick = () => hotelDraft.suggestFromChecked();
  $('#rtHotelCost').addEventListener('input', () => {
    $('#rtHotelCost').dataset.manual = $('#rtHotelCost').value === '' ? '0' : '1';
    hotelDraft.syncCostTotal();
  });

  $('#rtAddCarBtn').onclick = () => {
    const activeRows = readRows();
    const { checkin, checkout } = hotelDatesFromLegs(activeRows);
    const outTime = activeRows.map((r) => r.out?.time).find(Boolean) || '';
    const retTime = activeRows.map((r) => r.ret?.time).find(Boolean) || '';
    const dest = activeRows.map((r) => r.out?.to).find(Boolean) || '';
    carDraft.addCar({ checkin, checkout, outTime, retTime, dest });
  };

  $('#rtCost').addEventListener('input', () => {
    $('#rtCost').dataset.manual = $('#rtCost').value === '' ? '0' : '1';
  });

  prefillRoundTripBoard({
    $,
    $$,
    activeTravels,
    activeStays,
    activeCars,
    hotelDraft,
    carDraft,
    syncStopBadge,
    addExtraFlightRow,
  });

  const touchedHotel = new Set();
  if (activeStays.length > 0) {
    touchedHotel.add('#rtHotelIn');
    touchedHotel.add('#rtHotelOut');
  }
  ['#rtHotelIn', '#rtHotelOut'].forEach((sel) =>
    $(sel).addEventListener('input', () => touchedHotel.add(sel)),
  );

  const syncDates = () => {
    const activeRows = readRows();
    const { checkin, checkout } = hotelDatesFromLegs(activeRows);
    const outTime = activeRows.map((r) => r.out?.time).find(Boolean) || '';
    const retTime = activeRows.map((r) => r.ret?.time).find(Boolean) || '';
    if (!touchedHotel.has('#rtHotelIn')) $('#rtHotelIn').value = checkin;
    if (!touchedHotel.has('#rtHotelOut')) $('#rtHotelOut').value = checkout;
    const dest = activeRows.map((r) => r.out?.to).find(Boolean) || '';
    carDraft.syncDatesFromFlights({ checkin, checkout, outTime, retTime, dest });
  };

  const modalBoxHost = document.getElementById('modalContainer');
  if (modalBoxHost) delete modalBoxHost.dataset.dirty;

  flightsBody?.addEventListener('click', (e) => {
    const tgl = e.target.closest('[data-rt-stop-toggle]');
    if (tgl) {
      const [key, leg] = String(tgl.dataset.rtStopToggle || '').split('|');
      const stopTr = key ? $(`[data-rt-stop-row="${CSS.escape(key)}"]`) : null;
      if (stopTr && leg) {
        const sameOpen = !stopTr.classList.contains('hidden') && stopTr.dataset.openLeg === leg;
        if (sameOpen) {
          stopTr.classList.add('hidden');
          stopTr.dataset.openLeg = '';
        } else {
          stopTr.dataset.openLeg = leg;
          stopTr.classList.remove('hidden');
          stopTr.querySelectorAll('[data-rt-stop-leg]').forEach((p) => {
            p.classList.toggle('hidden', p.dataset.rtStopLeg !== leg);
          });
        }
        syncStopBadge(stopTr);
      }
      return;
    }
    const closeStop = e.target.closest('[data-rt-stop-close]');
    if (closeStop) {
      const stopTr = closeStop.closest('.rt-stop-row');
      if (stopTr) {
        stopTr.classList.add('hidden');
        stopTr.dataset.openLeg = '';
        syncStopBadge(stopTr);
      }
      return;
    }
    const clr = e.target.closest('[data-rt-stop-clear]');
    if (clr) {
      const stopTr = clr.closest('.rt-stop-row');
      const leg = clr.dataset.rtStopClear;
      stopTr.querySelectorAll(`[data-rt-sub^="${leg}."]`).forEach((x) => (x.value = ''));
      const key = stopTr.dataset.rtStopRow;
      if (key === 'all') {
        $$('[data-rt-worker], [data-rt-extra]').forEach((wTr) => {
          const k = wTr.dataset.rtWorker || wTr.dataset.rtExtra;
          const wStop = k ? $(`[data-rt-stop-row="${CSS.escape(k)}"]`) : null;
          wStop?.querySelectorAll(`[data-rt-sub^="${leg}."]`).forEach((x) => (x.value = ''));
          if (wStop) syncStopBadge(wStop);
        });
      }
      stopTr.classList.add('hidden');
      stopTr.dataset.openLeg = '';
      syncStopBadge(stopTr);
      return;
    }
    const delExtra = e.target.closest('[data-rt-extra-del]');
    if (delExtra) {
      const key = delExtra.dataset.rtExtraDel;
      flightsBody.querySelector(`tr[data-rt-extra="${CSS.escape(key)}"]`)?.remove();
      flightsBody.querySelector(`tr[data-rt-stop-row="${CSS.escape(key)}"]`)?.remove();
      syncTopCost();
      syncDates();
    }
  });

  flightsBody?.addEventListener('input', (e) => {
    const inp = e.target;
    const tr = inp.closest('tr');
    if (!tr) return;
    if (inp.matches('[data-rt-price]')) {
      const kind = inp.dataset.rtPrice;
      const isAll = tr.classList.contains('rt-all');
      if (kind === 'total') {
        inp.dataset.manual = inp.value === '' ? '0' : '1';
        inp.dataset.touched = '1';
      } else syncRowPriceTotal(tr);
      if (isAll) {
        $$('[data-rt-worker], [data-rt-extra]').forEach((wTr) => {
          const target = wTr.querySelector(`[data-rt-price="${kind}"]`);
          if (target) {
            target.value = inp.value;
            if (kind === 'total') {
              target.dataset.manual = inp.dataset.manual;
              target.dataset.touched = '1';
            } else syncRowPriceTotal(wTr);
          }
        });
      }
      syncTopCost();
      return;
    }
    if (inp.matches('.rt-all [data-rt]')) {
      const spec = inp.dataset.rt;
      $$(`[data-rt-worker] [data-rt="${spec}"], [data-rt-extra] [data-rt="${spec}"]`).forEach(
        (x) => (x.value = inp.value),
      );
      $$('[data-rt-stop-row]').forEach(syncStopBadge);
      syncDates();
      return;
    }
    if (inp.matches('[data-rt-worker] [data-rt], [data-rt-extra] [data-rt]')) {
      const key = tr.dataset.rtWorker || tr.dataset.rtExtra;
      if (key) syncStopBadge($(`[data-rt-stop-row="${CSS.escape(key)}"]`));
      return;
    }
    if (inp.matches('[data-rt-sub-leg1-arr]')) {
      const stopTr = inp.closest('.rt-stop-row');
      const key = stopTr?.dataset.rtStopRow;
      const leg = inp.dataset.rtSubLeg1Arr;
      const mIn = key ? mainTrForKey(key)?.querySelector(`[data-rt="${leg}.arrivalTime"]`) : null;
      if (mIn) mIn.value = inp.value;
      if (key === 'all') {
        $$(`[data-rt="${leg}.arrivalTime"]`).forEach((x) => (x.value = inp.value));
        $$(`[data-rt-sub-leg1-arr="${leg}"]`).forEach((x) => {
          if (x !== inp) x.value = inp.value;
        });
      }
      return;
    }
    if (inp.matches('[data-rt-sub]')) {
      const stopTr = inp.closest('.rt-stop-row');
      const key = stopTr.dataset.rtStopRow;
      const subSpec = inp.dataset.rtSub;
      if (key === 'all') {
        $$(`[data-rt-stop-row]:not([data-rt-stop-all]) [data-rt-sub="${subSpec}"]`).forEach(
          (x) => (x.value = inp.value),
        );
        $$('[data-rt-stop-row]').forEach(syncStopBadge);
      } else syncStopBadge(stopTr);
    }
  });

  flightsBody?.addEventListener('change', (e) => {
    const inp = e.target;
    if (inp.matches('[data-rt-adj]')) {
      inp.closest('tr')?.classList.toggle('rt-row-adj', inp.checked);
      return;
    }
    if (inp.matches('[data-rt-adj-all]')) {
      $$('[data-rt-worker], [data-rt-extra]').forEach((tr) => {
        if (tr.querySelector('[data-rt-on]')?.checked) {
          const chk = tr.querySelector('[data-rt-adj]');
          if (chk) {
            chk.checked = inp.checked;
            tr.classList.toggle('rt-row-adj', chk.checked);
          }
        }
      });
      return;
    }
    if (inp.matches('[data-rt-on]')) {
      syncDates();
      syncTopCost();
      return;
    }
    if (inp.matches('[data-rt-worker] [data-rt], [data-rt-extra] [data-rt]')) {
      const key = inp.closest('tr')?.dataset.rtWorker || inp.closest('tr')?.dataset.rtExtra;
      if (key) syncStopBadge($(`[data-rt-stop-row="${CSS.escape(key)}"]`));
      syncDates();
    }
  });

  $('#rtForm').onsubmit = async (e) => {
    e.preventDefault();
    const rawRows = readRows();
    const normalizedRows = rawRows.map((r) => {
      let pOut = Number(r.prices?.out || 0);
      let pRet = Number(r.prices?.ret || 0);
      const pTot = Number(r.prices?.total || 0);
      if (pTot > 0 && pOut === 0 && pRet === 0) {
        if (r.out?.date && r.ret?.date) {
          pOut = Math.round((pTot / 2) * 100) / 100;
          pRet = Math.round((pTot - pOut) * 100) / 100;
        } else if (r.out?.date) pOut = pTot;
        else if (r.ret?.date) pRet = pTot;
      }
      return { ...r, prices: { total: pTot, out: pOut, ret: pRet } };
    });

    const legs = LEGS.map((l) => ({ ...l, groups: groupTravelLegs(normalizedRows, l.key) }));
    const hotel = $('#rtHotel').value.trim();
    const desiredCars = carDraft.readCars();
    const hasCar = desiredCars.some((c) => c.company || c.vanType || c.cost > 0);
    const hasHotel = Boolean(hotel || hotelDraft.hasRooms());
    if (
      !legs.some((l) => l.groups.length) &&
      !hasHotel &&
      !hasCar &&
      !activeTravels.length &&
      !activeStays.length &&
      !activeCars.length
    ) {
      return toast('Indica a data de um voo, um hotel ou um rent-a-car.');
    }

    const topFlightCost = Number($('#rtCost').value || 0);
    const allGroups = legs.flatMap((l) => l.groups);
    const anyFlightHasPrice = topFlightCost > 0 || allGroups.some((g) => g.legTotal > 0);
    if (allGroups.some((g) => g.adjudicated) && !anyFlightHasPrice) {
      return toast('Indica o valor dos voos (€) para adjudicar.');
    }

    const hotelIn = $('#rtHotelIn').value;
    const hotelOut = $('#rtHotelOut').value;
    const hotelCost = Number($('#rtHotelCost').value || 0);
    const hotelPayloads = hotelDraft.buildPayloads(hotel, hotelIn, hotelOut);
    if (hotelDraft.hasRooms() && !hotelPayloads.length) {
      return toast('Indica o nome do Hotel no topo ou na tabela de quartos.');
    }
    if (hotelPayloads.length === 1 && !(hotelPayloads[0].costAmount > 0) && hotelCost > 0) {
      hotelPayloads[0].costAmount = hotelCost;
      if (hotelPayloads[0].hasAdjudicated) hotelPayloads[0].adjudicatedCost = hotelCost;
    }
    if (
      hotelPayloads.some(
        (hp) => hp.hasAdjudicated && !(hp.adjudicatedCost > 0) && !(hp.allAdjudicated && hp.costAmount > 0),
      )
    ) {
      return toast('Indica o valor (€) nos quartos marcados como adjudicados.');
    }
    if (hotel && hotelIn && hotelOut && hotelOut < hotelIn) {
      return toast('O check-out do hotel é antes do check-in.');
    }
    if (desiredCars.some((c) => c.adjudicated && !(c.cost > 0))) {
      return toast('Indica o valor (€) do rent-a-car para adjudicar.');
    }

    const done = await persistRoundTripBoard({
      fid,
      api,
      costs,
      legs,
      rawRows,
      activeTravels,
      activeStays,
      activeCars,
      hotelSup,
      hotelPayloads,
      desiredCars,
      fields: {
        costAmount: topFlightCost,
        company: $('#rtCompany').value.trim(),
        supplierId: $('#rtSupplier').value,
        ref: $('#rtRef').value.trim(),
        hotel,
        hotelIn,
        hotelOut,
        hotelCost,
      },
    });
    if (modalBoxHost) delete modalBoxHost.dataset.dirty;
    closeModal();
    toast(done.length ? `Guardado: ${done.join(', ')}` : 'Deslocações atualizadas');
    openFairDetail(fid);
  };
}
