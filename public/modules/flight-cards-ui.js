// Separador «Voos» do Quadro de Deslocações: um cartão por voo, com as pessoas da equipa a marcar.
// renderFlightCards(host, { cards, team, suppliers, locked, onChange, notify }) desenha e liga os cartões;
// readFlightCards(host) devolve os FlightCard[] tal como estão no ecrã (modelo em flight-cards.js).
import { esc, euro } from './core-ui.js';
import { TRAVEL_STATUSES } from './operational-runtime.js';
import { BAGGAGE_OPTIONS, BAGGAGE_SHORT, composeStopoverText } from './travel-leg-groups.js';
import {
  boardSummary,
  flightChanged,
  shownTotal,
  validDateTime,
  inverseCards,
  mergeCards,
  mergeableGroups,
} from './flight-cards.js';

export const FC_INVOICED_WARN =
  'Este voo já está faturado: não dá para mudar as pessoas nem o preço (o custo faturado não muda). ' +
  'Repõe as pessoas e o preço, ou cria um voo novo. Nada foi gravado.';
const LEG = { out: { icon: '🛫', label: 'Ida' }, ret: { icon: '🛬', label: 'Volta' } };
let seq = 0;
const newId = () => `card-new-${Date.now().toString(36)}-${(seq++).toString(36)}`;
const state = (host) => host.__fc;

function blankCard(leg, base = {}) {
  return {
    id: newId(),
    leg,
    recordId: null,
    flightNumber: '',
    date: '',
    origin: '',
    stopover: '',
    destination: '',
    time: '',
    arrivalTime: '',
    company: base.company || '',
    ref: '',
    supplierId: base.supplierId || '',
    price: 0,
    passengerPrices: {},
    baggage: {},
    workerIds: [],
    passengerStatus: {},
    adjudicated: false,
  };
}

const viaOf = (c) =>
  c.stopoverDetail?.airport ||
  String(c.stopover || '')
    .split('(')[0]
    .trim();
const opt = (value, label, sel) =>
  `<option value="${esc(value)}"${String(value) === String(sel ?? '') ? ' selected' : ''}>${esc(label)}</option>`;
// Um valor antigo que um campo de data/hora não aceita (ex.: «8:35», «2026-13-01», «25:00») fica num
// campo de texto, para não se perder.
const field = (label, key, value, attrs = '') => {
  const kind = /type="(date|time)"/.exec(attrs)?.[1];
  const v = String(value ?? '');
  const safe = kind && v && !validDateTime(kind, v) ? attrs.replace(`type="${kind}"`, 'type="text"') : attrs;
  return `<label class="fc-f fc-f-${key}">${label}<input data-fc="${key}" value="${esc(v)}" ${safe}></label>`;
};

// Um estado antigo fora da lista (ex.: «Confirmada / Emitida») continua escolhido, não passa a «Por tratar».
const statusOptions = (st) =>
  [...TRAVEL_STATUSES, ...(TRAVEL_STATUSES.includes(st) ? [] : [st])].map((x) => opt(x, x, st)).join('');

function personHtml(c, w) {
  const id = String(w.id);
  const on = c.workerIds.includes(id);
  const name = esc(w.name || 'Trabalhador');
  const st = c.passengerStatus?.[id] || 'Por tratar';
  const bag = c.baggage?.[id] || '';
  const bags = BAGGAGE_OPTIONS.includes(bag) || !bag ? BAGGAGE_OPTIONS : [...BAGGAGE_OPTIONS, bag];
  const own = c.passengerPrices && Object.hasOwn(c.passengerPrices, id) ? c.passengerPrices[id] : '';
  return (
    `<div class="fc-person${on ? ' on' : ''}" data-fc-person="${esc(id)}">` +
    `<label class="fc-person-name"><input type="checkbox" data-fc-on="${esc(id)}"${on ? ' checked' : ''}> ${name}</label>` +
    `<select data-fc-st="${esc(id)}" aria-label="Estado (${name})">${statusOptions(st)}</select>` +
    `<select data-fc-bag="${esc(id)}" aria-label="Mala (${name})">${opt('', 'Mala —', bag)}${bags
      .map((b) => opt(b, BAGGAGE_SHORT[b] || b, bag))
      .join('')}</select>` +
    `<input type="number" step="0.01" min="0" data-fc-pp="${esc(id)}" value="${esc(own)}" ` +
    `aria-label="Preço próprio (${name})" title="Preço só desta pessoa (vazio = preço do voo)">` +
    `</div>`
  );
}

// Valores da escala como aparecem nos campos: se ninguém lhes mexer, grava-se a escala tal como veio.
const stopValues = (via, sd = {}) =>
  JSON.stringify([via, sd.flight, sd.time, sd.arrivalTime].map((x) => String(x ?? '').trim()));

function stopHtml(c) {
  const sd = c.stopoverDetail || {};
  return (
    `<div class="fc-stop hidden" data-fc-stop-panel data-fc-stop-orig="${esc(stopValues(viaOf(c), sd))}">` +
    field('Aeroporto da escala', 'via', viaOf(c), 'placeholder="Ex: LIS / MAD"') +
    field('N.º 2.º voo', 'viaFlight', sd.flight, 'placeholder="Ex: TP434"') +
    field('Saída da ligação', 'viaTime', sd.time, 'type="time"') +
    field('Chegada ao destino', 'viaArrival', sd.arrivalTime, 'type="time"') +
    `<div class="fc-stop-actions"><button type="button" class="btn compact danger" data-fc-stop-clear>Remover escala</button>` +
    `<button type="button" class="btn compact" data-fc-stop-close>Fechar</button></div></div>`
  );
}

const LOCKED_DEL = 'Voo faturado — não pode ser eliminado aqui';

function cardHtml(c, s) {
  const leg = LEG[c.leg];
  const locked = c.recordId && s.locked.has(String(c.recordId));
  const via = viaOf(c);
  // Agência que já não está na lista (arquivada, outra categoria) continua escolhida: gravar sem mexer não a apaga.
  const known = s.suppliers.some((x) => String(x.id) === String(c.supplierId));
  const extra = c.supplierId && !known ? opt(c.supplierId, s.supplierName(c.supplierId), c.supplierId) : '';
  const sups = `${opt('', 'Sem agência', c.supplierId)}${s.suppliers.map((x) => opt(x.id, x.name, c.supplierId)).join('')}${extra}`;
  const people = s.peopleFor(c);
  return (
    `<article class="fc-card fc-${c.leg}${c.adjudicated ? ' is-adj' : ''}${locked ? ' is-locked' : ''}" ` +
    `data-fc-card="${esc(c.id)}" data-fc-leg="${c.leg}">` +
    `<div class="fc-head"><b class="fc-leg">${leg.icon} Voo de ${leg.label}</b>` +
    `<span class="fc-total" data-fc-total></span>` +
    (locked
      ? '<span class="tag ok fc-invoiced" title="O custo deste voo já tem fatura">🧾 Faturado</span>'
      : '') +
    `<span class="fc-head-actions"><button type="button" class="btn compact" data-fc-dup>Duplicar voo</button>` +
    (locked
      ? `<button type="button" class="icon-btn danger" data-fc-del disabled title="${LOCKED_DEL}" aria-label="${LOCKED_DEL}">×</button>`
      : `<button type="button" class="icon-btn danger" data-fc-del title="Eliminar este voo" aria-label="Eliminar este voo">×</button>`) +
    `</span></div>` +
    `<div class="fc-grid">` +
    field('N.º voo', 'flightNumber', c.flightNumber, 'placeholder="ex.: TP432"') +
    field('Data', 'date', c.date, 'type="date"') +
    field('De', 'origin', c.origin, 'placeholder="ex.: Porto"') +
    field('Para', 'destination', c.destination, 'placeholder="ex.: Paris Orly"') +
    field('Saída', 'time', c.time, 'type="time"') +
    field('Chegada', 'arrivalTime', c.arrivalTime, 'type="time"') +
    field(
      'Preço/pessoa (€)',
      'price',
      c.price > 0 ? c.price : '',
      'type="number" step="0.01" min="0" placeholder="0.00"',
    ) +
    field('Companhia', 'company', c.company, 'placeholder="ex.: TAP"') +
    `<label class="fc-f fc-f-supplier">Agência<select data-fc="supplierId">${sups}</select></label>` +
    field('Referência', 'ref', c.ref, 'placeholder="Localizador"') +
    `<label class="fc-f fc-f-status">Estado<select data-fc="status">${opt('', 'Em Cotação', c.adjudicated ? 'adj' : '')}` +
    `${opt('adj', 'Adjudicado', c.adjudicated ? 'adj' : '')}</select></label>` +
    `<div class="fc-f fc-f-stop"><button type="button" class="fc-stop-pill${via ? ' active' : ''}" data-fc-stop-toggle ` +
    `title="Adicionar ou editar escala">${via ? `via ${esc(via)}` : '+ Escala'}</button></div>` +
    `</div>${stopHtml(c)}` +
    `<div class="fc-people" role="group" aria-label="Pessoas neste voo">${
      people.map((w) => personHtml(c, w)).join('') ||
      '<small>Esta Feira ainda não tem equipa atribuída.</small>'
    }</div>` +
    `<p class="fc-warn" data-fc-warn role="alert" hidden></p></article>`
  );
}

function readCard(el, s) {
  const base = s.cards.get(el.dataset.fcCard) || blankCard(el.dataset.fcLeg);
  const v = (k) => el.querySelector(`[data-fc="${k}"]`)?.value?.trim() ?? '';
  const workerIds = [...el.querySelectorAll('[data-fc-on]:checked')].map((i) => i.dataset.fcOn);
  const passengerStatus = {};
  const baggage = {};
  const passengerPrices = {};
  for (const w of workerIds) {
    const q = (a) => el.querySelector(`[${a}="${CSS.escape(w)}"]`);
    passengerStatus[w] = q('data-fc-st')?.value || 'Por tratar';
    if (q('data-fc-bag')?.value) baggage[w] = q('data-fc-bag').value;
    const pp = q('data-fc-pp')?.value ?? '';
    if (pp !== '' && Number(pp) >= 0) passengerPrices[w] = Math.round(Number(pp) * 100) / 100;
  }
  const stop = {
    via: v('via'),
    viaFlight: v('viaFlight'),
    viaTime: v('viaTime'),
    viaArrival: v('viaArrival'),
  };
  const hasDetail = Boolean(stop.viaFlight || stop.viaTime || stop.viaArrival);
  const panel = el.querySelector('[data-fc-stop-panel]');
  const untouched =
    panel?.dataset.fcStopOrig ===
    stopValues(stop.via, { flight: stop.viaFlight, time: stop.viaTime, arrivalTime: stop.viaArrival });
  const card = {
    ...base,
    flightNumber: v('flightNumber'),
    date: v('date'),
    origin: v('origin'),
    stopover: untouched ? base.stopover || '' : composeStopoverText(stop),
    destination: v('destination'),
    time: v('time'),
    arrivalTime: v('arrivalTime'),
    company: v('company'),
    ref: v('ref'),
    supplierId: v('supplierId'),
    price: Math.round((Number(v('price')) || 0) * 100) / 100,
    passengerPrices,
    baggage,
    workerIds,
    passengerStatus,
    adjudicated: v('status') === 'adj',
  };
  if (untouched) return card;
  delete card.stopoverDetail;
  if (hasDetail)
    card.stopoverDetail = {
      airport: stop.via,
      flight: stop.viaFlight,
      time: stop.viaTime,
      arrivalTime: stop.viaArrival,
    };
  return card;
}

export function readFlightCards(host) {
  const s = state(host);
  if (!s) return [];
  return [...host.querySelectorAll('.fc-card')].map((el) => readCard(el, s));
}

const nameOf = (s, id) => s.names.get(String(id)) || 'Trabalhador';

// Totais no cabeçalho, aviso de voo faturado e pessoas sem ida / sem volta.
function paintStatus(host, cards) {
  const s = state(host);
  for (const c of cards) {
    const el = host.querySelector(`[data-fc-card="${CSS.escape(c.id)}"]`);
    if (!el) continue;
    const n = c.workerIds.length;
    el.querySelector('[data-fc-total]').textContent =
      `${n} ${n === 1 ? 'pessoa' : 'pessoas'} · ${euro(shownTotal(c, c.recordId ? s.originals.get(String(c.recordId)) : null))}`;
    el.classList.toggle('is-adj', c.adjudicated);
    const orig = c.recordId && s.locked.has(String(c.recordId)) ? s.originals.get(String(c.recordId)) : null;
    const warn = el.querySelector('[data-fc-warn]');
    const bad = Boolean(orig && flightChanged(orig, c));
    warn.hidden = !bad;
    warn.textContent = bad ? FC_INVOICED_WARN : '';
  }
  const sum = boardSummary(
    cards,
    s.team.map((w) => String(w.id)),
  );
  const missing = (leg, ids) =>
    ids.length
      ? `<span class="fc-miss-group"><b>Sem ${LEG[leg].label.toLowerCase()}:</b> ${ids
          .map(
            (id) =>
              `<button type="button" class="fc-miss" data-fc-mark="${leg}|${esc(id)}" ` +
              `title="Marcar no voo de ${LEG[leg].label.toLowerCase()} aberto">${esc(nameOf(s, id))}</button>`,
          )
          .join('')}</span>`
      : '';
  const box = host.querySelector('[data-fc-missing]');
  const html = missing('out', sum.withoutOut) + missing('ret', sum.withoutRet);
  box.innerHTML = html;
  box.hidden = !html;
  host.querySelector('[data-fc-merge]').hidden = !mergeableGroups(cards).length;
  host.querySelector('[data-fc-empty]').hidden = cards.length > 0;
}

function paint(host, cards) {
  const s = state(host);
  s.cards = new Map(cards.map((c) => [c.id, c]));
  host.querySelector('[data-fc-list]').innerHTML = cards.map((c) => cardHtml(c, s)).join('');
  paintStatus(host, cards);
}

function changed(host) {
  const cards = readFlightCards(host);
  paintStatus(host, cards);
  state(host).onChange(cards);
  return cards;
}

// Acrescenta um cartão (as pessoas ainda sem esse voo vêm marcadas) e põe o cursor no n.º do voo.
export function addFlightCard(host, leg, { workerIds, from } = {}) {
  const cards = readFlightCards(host);
  const last = [...cards].reverse().find((c) => c.company || c.supplierId) || {};
  const card = { ...blankCard(leg, last), ...(from || {}) };
  const sum = boardSummary(
    cards,
    state(host).team.map((w) => String(w.id)),
  );
  card.workerIds = (workerIds || (leg === 'out' ? sum.withoutOut : sum.withoutRet)).map(String);
  paint(host, [...cards, card]);
  changed(host);
  focusFlightCard(host, card.id);
  return card.id;
}

export function focusFlightCard(host, id) {
  const el = host.querySelector(`[data-fc-card="${CSS.escape(String(id))}"]`);
  if (!el) return false;
  state(host).active[el.dataset.fcLeg] = el.dataset.fcCard;
  el.scrollIntoView({ block: 'nearest' });
  el.querySelector('[data-fc="flightNumber"]')?.focus({ preventScroll: true });
  return true;
}

function onClick(host, e) {
  const s = state(host);
  const t = e.target.closest('button');
  if (!t || !host.contains(t)) return;
  const el = t.closest('.fc-card');
  const ds = t.dataset;
  if (ds.fcAdd) return addFlightCard(host, ds.fcAdd);
  if (ds.fcInverse !== undefined) {
    const cards = readFlightCards(host);
    const hasRet = new Set(cards.filter((c) => c.leg === 'ret').flatMap((c) => c.workerIds));
    const outs = cards.filter((c) => c.leg === 'out' && c.workerIds.some((w) => !hasRet.has(w)));
    const add = inverseCards(outs).map((c) => ({
      ...c,
      workerIds: c.workerIds.filter((w) => !hasRet.has(w)),
    }));
    if (!add.length) return s.notify('Nada a inverter: todas as pessoas com ida já têm volta.');
    paint(host, [...cards, ...add]);
    changed(host);
    focusFlightCard(host, add[0].id);
    return s.notify(
      `${add.length === 1 ? '1 voo de volta criado' : `${add.length} voos de volta criados`} — confirma datas e horas.`,
    );
  }
  if (ds.fcMerge !== undefined) {
    let cards = readFlightCards(host);
    const groups = mergeableGroups(cards);
    for (const ids of groups) cards = mergeCards(cards, ids);
    paint(host, cards);
    changed(host);
    return s.notify(
      `${groups.length === 1 ? '1 voo junto' : `${groups.length} voos juntos`} — confirma as pessoas e os preços.`,
    );
  }
  if (ds.fcMark) {
    const [leg, wid] = ds.fcMark.split('|');
    const pick = [
      s.active[leg],
      ...readFlightCards(host)
        .filter((c) => c.leg === leg)
        .map((c) => c.id),
    ]
      .map((id) => id && host.querySelector(`[data-fc-card="${CSS.escape(id)}"]`))
      .find((x) => x && !x.classList.contains('is-locked'));
    if (!pick) return addFlightCard(host, leg, { workerIds: [wid] });
    const box = pick.querySelector(`[data-fc-on="${CSS.escape(wid)}"]`);
    if (box) box.checked = true;
    box?.closest('.fc-person')?.classList.add('on');
    changed(host);
    return focusFlightCard(host, pick.dataset.fcCard);
  }
  if (!el) return;
  if (ds.fcDup !== undefined) {
    const cards = readFlightCards(host);
    const src = cards.find((c) => c.id === el.dataset.fcCard);
    const copy = {
      ...src,
      id: newId(),
      recordId: null,
      adjudicated: false,
      workerIds: [],
      passengerStatus: {},
    };
    copy.passengerPrices = {};
    copy.baggage = {};
    cards.splice(cards.indexOf(src) + 1, 0, copy);
    paint(host, cards);
    changed(host);
    return focusFlightCard(host, copy.id);
  }
  if (ds.fcDel !== undefined) {
    // O voo faturado não se elimina daqui (o botão está desativado); o já gravado pede confirmação.
    if (t.disabled || el.classList.contains('is-locked')) return s.notify(LOCKED_DEL);
    const all = readFlightCards(host);
    const me = all.find((c) => c.id === el.dataset.fcCard);
    if (me?.recordId && !confirm('Eliminar este voo?')) return;
    const cards = all.filter((c) => c.id !== el.dataset.fcCard);
    paint(host, cards);
    return changed(host);
  }
  const panel = el.querySelector('[data-fc-stop-panel]');
  if (ds.fcStopToggle !== undefined) {
    panel.classList.toggle('hidden');
    if (!panel.classList.contains('hidden')) panel.querySelector('[data-fc="via"]')?.focus();
    return;
  }
  if (ds.fcStopClear !== undefined) panel.querySelectorAll('[data-fc]').forEach((i) => (i.value = ''));
  if (ds.fcStopClear !== undefined || ds.fcStopClose !== undefined) {
    panel.classList.add('hidden');
    const via = panel.querySelector('[data-fc="via"]').value.trim();
    const pill = el.querySelector('[data-fc-stop-toggle]');
    pill.textContent = via ? `via ${via}` : '+ Escala';
    pill.classList.toggle('active', Boolean(via));
    pill.focus({ preventScroll: true });
    if (ds.fcStopClear !== undefined) changed(host);
  }
}

export function renderFlightCards(
  host,
  {
    cards = [],
    team = [],
    workers = [],
    suppliers = [],
    allSuppliers = suppliers,
    locked = new Set(),
    onChange = () => {},
    notify = () => {},
    getPlaces = null,
  } = {},
) {
  const names = new Map([...workers, ...team].map((w) => [String(w.id), w.name]));
  const teamIds = new Set(team.map((w) => String(w.id)));
  host.__fc = {
    team,
    names,
    suppliers,
    supplierName: (id) => {
      const sup = allSuppliers.find((x) => String(x.id) === String(id));
      return sup ? `${sup.name}${sup.archived ? ' (arquivada)' : ''}` : 'Agência fora da lista';
    },
    locked,
    originals: new Map(cards.filter((c) => c.recordId).map((c) => [String(c.recordId), c])),
    onChange,
    notify,
    getPlaces,
    active: {},
    cards: new Map(),
    // Equipa da feira e, no fim, quem está no voo sem estar na equipa (para não desaparecer ao gravar).
    peopleFor: (c) => [
      ...team,
      ...c.workerIds
        .filter((w) => !teamIds.has(String(w)))
        .map((w) => ({ id: w, name: `${nameOf(host.__fc, w)} (fora da equipa)` })),
    ],
  };
  host.innerHTML =
    `<div class="fc-toolbar">` +
    `<button type="button" class="btn compact primary" data-fc-add="out">+ Voo de ida</button>` +
    `<button type="button" class="btn compact primary" data-fc-add="ret">+ Voo de volta</button>` +
    `<button type="button" class="btn compact" data-fc-inverse title="Cria os voos de volta com De/Para trocados e as mesmas pessoas">` +
    `⇄ Volta = inverso da ida</button>` +
    `<button type="button" class="btn compact" data-fc-merge hidden title="Junta voos com o mesmo tipo, data, n.º e rota (não adjudicados)">` +
    `Juntar voos iguais</button></div>` +
    `<div class="fc-missing" data-fc-missing hidden></div>` +
    `<div class="fc-empty empty helpful" data-fc-empty>Sem voos. Usa «+ Voo de ida» e «+ Voo de volta»: ` +
    `um cartão por voo, com as pessoas que vão nele.</div>` +
    `<div class="fc-list" data-fc-list></div>`;
  paint(host, cards);
  if (host.__fcBound) return;
  host.__fcBound = true;
  host.addEventListener('click', (e) => onClick(host, e));
  host.addEventListener('focusin', (e) => {
    // Sugestões de «De»/«Para»: carregadas só quando alguém entra num destes campos.
    const place = e.target.closest?.('[data-fc="origin"], [data-fc="destination"], [data-fc="via"]');
    if (place && state(host).getPlaces && !place.__placeSuggest)
      import('./place-suggest.js').then((m) => m.attachPlaceSuggest(place, state(host).getPlaces));
    const el = e.target.closest('.fc-card');
    if (el) state(host).active[el.dataset.fcLeg] = el.dataset.fcCard;
  });
  host.addEventListener('change', (e) => {
    if (e.target.matches('[data-fc-on]'))
      e.target.closest('.fc-person')?.classList.toggle('on', e.target.checked);
    if (e.target.closest('.fc-card')) changed(host);
  });
  host.addEventListener('input', (e) => {
    if (
      e.target.matches(
        '[data-fc="price"], [data-fc-pp], [data-fc="date"], [data-fc="destination"], [data-fc="origin"]',
      )
    )
      changed(host);
  });
}
