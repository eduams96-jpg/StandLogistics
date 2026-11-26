// Quadro de Deslocações › Hotel: tarifa por noite (fair.hotelRates), tabela noite a noite e gravação na feira.
// Sem tarifa nesta feira usa a da edição anterior com o mesmo nome.
import { hasPricing, hasRates, normalizeRates, rateFor } from './hotel-rates.js';
import { formatMoney } from './money/currency.js';

export function setupHotelRates({ $, api, records, esc, toast, fid, euro }) {
  const RATE_INPUTS = {
    SINGLE: '#rtRateSINGLE',
    TWIN: '#rtRateTWIN',
    TRIPLE: '#rtRateTRIPLE',
    tax: '#rtRateTax',
    taxMaxNights: '#rtRateTaxMax',
  };
  // Preços editados noite a noite: { 'AAAA-MM-DD': { TIPO: número } } (só desta feira, nunca vêm de outra edição).
  let overrides = {};
  // Carrega em segundo plano (não atrasa o preenchimento do quadro); só preenche campos ainda vazios.
  const loadInitial = async () => {
    // Tarifa por noite do hotel (fair.hotelRates). Sem tarifa nesta feira: usa a da edição anterior (mesmo nome).
    const fairRec = (await api('/records/fair/' + encodeURIComponent(fid)).catch(() => null))?.item || {};
    // Mesmo nome sem acentos nem ano: «Exporiva 2027» = «Exporiva 2028».
    const nameKey = (x) =>
      String(x || '')
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replace(/\b(19|20)\d{2}\b/g, '')
        .trim()
        .toLowerCase();
    const sameName = (a, b) => nameKey(a) === nameKey(b);
    overrides = normalizeRates(fairRec.hotelRates).overrides;
    let rateSource = '';
    let initialRates = hasRates(fairRec.hotelRates) ? normalizeRates(fairRec.hotelRates) : null;
    if (!initialRates) {
      const prev = ((await records('fair', { archived: 'all' }).catch(() => [])) || [])
        .filter(
          (f) => String(f.id) !== String(fid) && sameName(f.name, fairRec.name) && hasRates(f.hotelRates),
        )
        .sort((a, b) => String(b.eventStart || '').localeCompare(String(a.eventStart || '')))[0];
      if (prev) {
        initialRates = normalizeRates(prev.hotelRates);
        rateSource = `Tarifas da edição anterior (${prev.eventStart ? String(prev.eventStart).slice(0, 4) : prev.name}) — confirma os valores.`;
      }
    }
    for (const [k, sel] of Object.entries(RATE_INPUTS))
      if (initialRates?.[k] && $(sel) && !$(sel).value) $(sel).value = initialRates[k];
    nightsRef.draft && paintNights();
    if (rateSource) $('#rtRatesNote').textContent = rateSource;
  };
  loadInitial().catch(() => {});
  const readRates = () =>
    normalizeRates({
      ...Object.fromEntries(Object.entries(RATE_INPUTS).map(([k, sel]) => [k, $(sel)?.value])),
      overrides,
    });
  const nightsRef = { draft: null };
  const fmtNight = (iso) => {
    const d = new Date(`${iso}T12:00:00Z`);
    return d
      .toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', timeZone: 'UTC' })
      .replace('.', '');
  };
  const money = (n) => (euro ? euro(n) : formatMoney(n));
  // Célula editável: vazio = tarifa base (mostrada como sugestão); valor editado fica destacado.
  const nightCell = (row, t, rates) => {
    const base = rateFor(t, rates);
    const ov = overrides[row.night]?.[t];
    if (!row.byType[t] && !ov) return '<td class="num">—</td>';
    const cls = `rth-night-input${ov ? ' is-changed' : ''}`;
    const attrs = `data-rth-night="${esc(row.night)}" data-rth-type="${t}"`;
    const label = `${t} ${esc(fmtNight(row.night))}`;
    return `<td class="num"><input type="number" step="0.01" min="0" class="${cls}" ${attrs} value="${ov || ''}" placeholder="${base || ''}" aria-label="${label}"></td>`;
  };
  const paintNights = () => {
    const host = $('#rtNightsHost');
    if (!host || host.classList.contains('hidden') || !nightsRef.draft) return;
    const b = nightsRef.draft.breakdown();
    if (!b.rows.length) {
      host.innerHTML = '<div class="empty">Sem noites: adiciona quartos com check-in e check-out.</div>';
      return;
    }
    const rates = readRates();
    const tax = rates.tax > 0;
    host.innerHTML =
      `<table class="rth-nights-table"><thead><tr><th>Noite</th>${b.types.map((t) => `<th class="num">${t}</th>`).join('')}` +
      `${tax ? '<th class="num">Taxa turística</th>' : ''}<th class="num">Total</th><th></th></tr></thead><tbody>` +
      b.rows
        .map(
          (r) =>
            `<tr><td>${esc(fmtNight(r.night))}</td>${b.types.map((t) => nightCell(r, t, rates)).join('')}` +
            `${tax ? `<td class="num">${money(r.tax)}</td>` : ''}<td class="num"><b>${money(r.total)}</b></td>` +
            `<td>${overrides[r.night] ? `<button type="button" class="btn compact" data-rth-reset="${esc(r.night)}" title="Voltar à tarifa base nesta noite">Repor</button>` : ''}</td></tr>`,
        )
        .join('') +
      `</tbody><tfoot><tr><th>${b.rows.length} ${b.rows.length === 1 ? 'noite' : 'noites'}</th>${b.types
        .map((t) => `<th class="num">${money(b.totals.byType[t])}</th>`)
        .join(
          '',
        )}${tax ? `<th class="num">${money(b.totals.tax)}</th>` : ''}<th class="num">${money(b.totals.total)}</th><th></th></tr></tfoot></table>`;
  };
  // Aviso junto ao botão «Calcular»: os preços por noite mudaram mas os quartos ainda não foram recalculados.
  const markStale = () => {
    const el = $('#rtRatesStale');
    if (el)
      el.textContent =
        'Preços por noite alterados — carrega em Calcular preços dos quartos para atualizar os quartos.';
  };
  const bindNights = () => {
    const host = $('#rtNightsHost');
    if (!host || host.dataset.bound) return;
    host.dataset.bound = '1';
    host.addEventListener('change', (e) => {
      const el = e.target.closest?.('[data-rth-night]');
      if (!el) return;
      const { rthNight: night, rthType: type } = el.dataset;
      const v = Number(String(el.value).replace(',', '.'));
      const row = { ...(overrides[night] || {}) };
      if (Number.isFinite(v) && v > 0 && v !== rateFor(type, { ...readRates(), overrides: {} }))
        row[type] = v;
      else delete row[type];
      if (Object.keys(row).length) overrides[night] = row;
      else delete overrides[night];
      saveRates();
      markStale();
      paintNights();
    });
    host.addEventListener('click', (e) => {
      const b = e.target.closest?.('[data-rth-reset]');
      if (!b) return;
      delete overrides[b.dataset.rthReset];
      saveRates();
      markStale();
      paintNights();
    });
  };
  let rateSaveTimer = null;
  const saveRates = () => {
    clearTimeout(rateSaveTimer);
    rateSaveTimer = setTimeout(async () => {
      try {
        const cur = (await api('/records/fair/' + encodeURIComponent(fid)))?.item;
        if (cur)
          await api('/records/fair/' + encodeURIComponent(fid), {
            method: 'PATCH',
            json: { ...cur, hotelRates: readRates() },
          });
        $('#rtRatesNote').textContent = 'Tarifas guardadas nesta feira.';
      } catch {}
    }, 700);
  };

  const attach = (hotelDraft) => {
    nightsRef.draft = hotelDraft;
    bindNights();
    Object.values(RATE_INPUTS).forEach((sel) =>
      $(sel)?.addEventListener('input', () => {
        saveRates();
        paintNights();
      }),
    );
    $('#rtApplyRates').onclick = () => {
      if (!hasPricing(readRates())) return toast('Indica a tarifa por noite (SINGLE, TWIN ou TRIPLE).');
      const n = hotelDraft.applyRates({ force: true });
      if ($('#rtRatesStale')) $('#rtRatesStale').textContent = '';
      saveRates();
      toast(
        n
          ? `Preço calculado em ${n} ${n === 1 ? 'quarto' : 'quartos'}.`
          : 'Sem quartos com datas para calcular.',
      );
    };
    $('#rtShowNights').onclick = () => {
      $('#rtNightsHost').classList.toggle('hidden');
      paintNights();
    };
  };
  return { readRates, paintNights, attach };
}
