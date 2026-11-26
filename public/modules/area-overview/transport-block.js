// Página Transportes: lista de camiões agrupada por feira; o cabeçalho de cada grupo traz ida, volta e avisos.
import { datesText } from './travel-block.js';
import { dayMonth, groupHeadHtml } from './group-head.js';
import { truckLeg } from '../transport/legs.js';

const TRANSPORT_TARGET = { fase: 'preparar', seccao: 'fairSecTransport' };

const pl = (n, s, p) => `${n} ${n === 1 ? s : p}`;

export function warningsText(t = {}) {
  const n = Number(t.danosAbertos) || 0;
  const xs = [t.custoADobrar ? 'Custo a dobrar' : '', n ? pl(n, 'dano em aberto', 'danos em aberto') : ''];
  return xs.filter(Boolean).join(' · ');
}

// Avisos do cabeçalho do grupo (linha de /api/areas/overview): sem matrícula e avisos de custo/danos.
export function fleetGroupBadges(fairOverviewRow) {
  const t = fairOverviewRow?.transport || {};
  const out = [];
  if (Number(t.semMatricula) > 0)
    out.push({ label: `${Number(t.semMatricula)} sem matrícula`, tone: 'bad', target: TRANSPORT_TARGET });
  const avisos = warningsText(t);
  if (avisos) out.push({ label: avisos, tone: 'warn', target: TRANSPORT_TARGET });
  return out;
}

// «Ida: ✓ transportadora · carga 12/03» — o texto que a antiga tabela «Por feira» mostrava.
export function legChipHtml(leg = {}, perna, fairId, esc) {
  const label = perna === 'volta' ? 'recolha' : 'carga';
  const text = `${leg.texto || '—'}${leg.aplicavel && leg.data ? ` · ${label} ${dayMonth(leg.data)}` : ''}`;
  const name = perna === 'volta' ? 'Volta' : 'Ida';
  const inner = leg.aplicavel
    ? `<button type="button" class="fleet-leg-link" data-col="${perna}"
        data-group-go="${esc(fairId)}" data-group-fase="${TRANSPORT_TARGET.fase}"
        data-group-seccao="${TRANSPORT_TARGET.seccao}">${esc(text)}</button>`
    : `<span data-col="${perna}">${esc(text)}</span>`;
  return `<span class="fleet-leg-chip"><b>${name}</b> ${inner}</span>`;
}

export function fleetPageHtml({
  activeFairs,
  activeTrucks,
  quotes,
  claims,
  fMap,
  esc,
  fmtDate,
  euro,
  canEdit = true,
  overview = [],
}) {
  // Valor do camião: o seu custo ou, se foi adjudicado por cotação de frete, o valor da cotação (contado uma vez).
  const quoteById = new Map((quotes || []).map((q) => [String(q.id), q]));
  const quoteUsed = new Set();
  const truckValue = (t) => {
    if (Number(t.costAmount) > 0) return { value: Number(t.costAmount), viaQuote: false };
    const q = t.quoteId ? quoteById.get(String(t.quoteId)) : null;
    const v = Number(q?.priceTotal || q?.amount || 0);
    if (!q || !(v > 0)) return { value: 0, viaQuote: false };
    if (quoteUsed.has(String(q.id))) return { value: 0, viaQuote: true, included: true };
    quoteUsed.add(String(q.id));
    return { value: v, viaQuote: true };
  };
  const enriched = activeTrucks.map((t) => {
    const f = fMap.get(String(t.fairId)) || {};
    const leg = truckLeg(t, f) === 'volta' ? 'volta' : 'ida';
    const isAdj = t.status === 'Adjudicado';
    const st = t.status || 'Planeado';
    const missingData = !String(t.plate || '').trim() || !String(t.driver || '').trim();
    const dateVal = leg === 'volta' ? t.date || t.returnDate || t.unloadDate : t.date || t.departureDate;
    const searchTxt =
      `${f.name || ''} ${f.city || ''} ${t.company || t.name || ''} ${t.plate || ''} ${t.driver || ''} ${t.ref || ''}`.toLowerCase();
    return { t, f, leg, isAdj, st, missingData, dateVal, searchTxt, money: truckValue(t) };
  });

  const adjList = enriched.filter((x) => x.isAdj);
  const adjEur = adjList.reduce((s, x) => s + (x.money.value || 0), 0);
  const pendingList = enriched.filter((x) => !x.isAdj);
  const missingList = enriched.filter((x) => x.missingData);

  const groups = new Map();
  for (const item of enriched) {
    const k = String(item.t.fairId || '');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(item);
  }
  const ovById = new Map((overview || []).map((o) => [String(o.id), o]));
  // Toda a feira do resumo fica à vista (ida, volta, avisos), mesmo sem camiões: grupo só com cabeçalho.
  for (const id of ovById.keys()) if (!groups.has(id)) groups.set(id, []);
  const fairOrder = (fid) => {
    const fx = fMap.get(fid);
    return String(fx?.buildStart || fx?.eventStart || ovById.get(fid)?.start || '9999');
  };

  const renderTruckRow = ({ t, leg, isAdj, st, missingData, dateVal, searchTxt, money }) => {
    const plateHtml = String(t.plate || '').trim()
      ? `<span class="fleet-plate-badge">${esc(t.plate)}</span>`
      : `<span class="fleet-plate-missing">⚠️ Sem matrícula</span>`;
    const driverHtml = String(t.driver || '').trim()
      ? `<small class="fleet-driver">👤 ${esc(t.driver)}</small>`
      : `<small class="fleet-driver missing">Motorista por indicar</small>`;
    const stClass = isAdj ? 'adj' : st === 'Em Cotação' ? 'quote' : 'plan';
    return `<div class="row fleet-truck-row leg-${leg}" data-fleet-search="${esc(searchTxt)}" data-fleet-status="${esc(
      st,
    )}" data-fleet-leg="${leg}" data-fleet-missing="${missingData ? '1' : '0'}" data-fleet-fair="${esc(
      t.fairId || '',
    )}">
      <div class="fleet-col-leg">
        <span class="fleet-leg-pill ${leg}">${leg === 'volta' ? '📥 VOLTA' : '📤 IDA'}</span>
        <b>${fmtDate(dateVal)}</b>${t.time ? `<small>${esc(t.time)}</small>` : ''}
      </div>
      <div class="fleet-col-carrier">
        <b>${esc(t.company || t.name || 'Transportadora por definir')}</b>
        <small>${esc([t.cargoType || t.vehicleType || 'TIR 13.6m', t.ref].filter(Boolean).join(' · '))}</small>
      </div>
      <div class="fleet-col-plate">${plateHtml}${driverHtml}</div>
      <div class="fleet-col-cost">
        <span class="fleet-state-pill ${stClass}">${esc(st)}</span>
        ${
          money.value > 0
            ? `<b>${euro(money.value)}</b>${money.viaQuote ? '<small class="muted">cotação de frete</small>' : ''}`
            : money.included
              ? '<small class="muted">Incluído na cotação</small>'
              : '<small class="muted">Sem valor</small>'
        }
      </div>
      <div class="fleet-row-actions">${
        canEdit && t.fairId
          ? `<button type="button" class="btn compact" data-tr-edit="${esc(t.id)}" data-tr-fair-id="${esc(
              t.fairId,
            )}">✎ Editar</button>`
          : ''
      }${
        t.fairId
          ? `<button type="button" class="btn compact" data-tr-ldm="${esc(t.fairId)}" data-tr-id="${esc(
              t.id,
            )}">📐 Plano de Carga</button>` +
            `<button type="button" class="btn compact" data-tr-quotes="${esc(t.fairId)}">💶 Frete</button>`
          : ''
      }${
        canEdit
          ? `<button type="button" class="icon-btn danger" title="Eliminar camião" data-tr-del="${esc(
              t.id,
            )}">×</button>`
          : ''
      }</div></div>`;
  };

  let headShown = false;
  const groupsHtml = [...groups.entries()]
    .sort((a, b) => fairOrder(a[0]).localeCompare(fairOrder(b[0])))
    .map(([fid, list]) => {
      const fx = fMap.get(fid);
      const ov = ovById.get(fid);
      list.sort(
        (a, b) =>
          (a.leg === b.leg ? 0 : a.leg === 'ida' ? -1 : 1) ||
          String(a.dateVal || '').localeCompare(String(b.dateVal || '')),
      );
      const sumEur = list.reduce((s, x) => s + (Number(x.t.costAmount) || 0), 0);
      const idaN = list.filter((x) => x.leg === 'ida').length;
      const extra =
        (ov
          ? legChipHtml(ov.transport?.ida, 'ida', fid, esc) +
            legChipHtml(ov.transport?.volta, 'volta', fid, esc)
          : '') +
        (canEdit && fid
          ? `<button type="button" class="btn compact" data-tr-add-fair="${esc(fid)}">+ Camião</button>`
          : '');
      const fairName = fx?.name || ov?.name || '';
      const head = fairName
        ? groupHeadHtml({
            id: fid,
            name: fairName,
            dates: ov ? datesText(ov.start, ov.end) : datesText(fx?.eventStart, fx?.eventEnd),
            meta: [
              [fx?.city, fx?.country, fx?.venue].filter(Boolean).join(' · '),
              pl(list.length, 'camião', 'camiões'),
              list.length ? `📤 ${idaN} · 📥 ${list.length - idaN}` : '',
              sumEur > 0 ? euro(sumEur) : '',
            ]
              .filter(Boolean)
              .join(' · '),
            extraHtml: extra,
            badges: ov ? fleetGroupBadges(ov) : [],
            esc,
          })
        : `<div class="fair-group-head"><b class="fair-group-name">Sem Feira Associada</b><span class="fair-group-meta">${esc(
            pl(list.length, 'camião', 'camiões'),
          )}</span></div>`;
      const table = list.length
        ? `<div class="table"><div class="row head${headShown ? ' head-repeat' : ''}">
            <span>Perna / Data</span><span>Transportadora / Carga</span><span>Matrícula / Motorista</span><span>Estado / Valor</span><span>Ações</span>
          </div>${list.map(renderTruckRow).join('')}</div>`
        : '';
      if (list.length) headShown = true;
      return `<section class="fleet-fair-group" data-fleet-group="${esc(fid)}"${list.length ? '' : ' data-fleet-empty="1"'}>${head}${table}</section>`;
    })
    .join('');

  // Feiras ativas e as dos grupos (um camião pode estar numa feira já arquivada).
  const selectFairs = [...activeFairs];
  for (const k of groups.keys()) {
    const fx = fMap.get(k);
    if (fx && !selectFairs.some((f) => String(f.id) === k)) selectFairs.push(fx);
  }

  return `
    <div class="page-head travel-head">
      <div>
        <h3>🚚 Transportes</h3>
        <p class="travel-summary" id="fleetSummary">${pl(enriched.length, 'camião', 'camiões')} · <button type="button" class="travel-summary-btn" data-fleet-kpi="Adjudicado">${pl(
          adjList.length,
          'adjudicado',
          'adjudicados',
        )}${adjEur > 0 ? ` (${euro(adjEur)})` : ''}</button> · <button type="button" class="travel-summary-btn"
          data-fleet-kpi="__pending__">${pendingList.length} por adjudicar</button> · <button type="button"
          class="travel-summary-btn" data-fleet-kpi="__missing__">${missingList.length} sem matrícula / motorista</button></p>
      </div>
      <div class="actions fleet-actions">
        ${canEdit ? '<button type="button" class="btn primary" id="newFleetTruckBtn">+ Camião</button>' : ''}
        <button type="button" class="btn" id="openGlobalLdmBtn">📐 Plano de Carga</button>
        <button type="button" class="btn" id="openGlobalQuotesBtn">💶 Cotações de Fretes (${quotes.length})</button>
        <button type="button" class="btn" id="openGlobalClaimsBtn">⚠️ Danos CMR (${claims.length})</button>
        <details class="travel-more" id="fleetMore"><summary class="btn" aria-label="Mais ações"
          title="Mais ações">⋯</summary><div class="travel-more-pop fleet-more-pop"><button type="button" class="btn"
          id="openFleetBtn">📅 Cronograma de Frotas</button></div></details>
      </div>
    </div>
    <div class="toolbar travel-toolbar fleet-toolbar">
      <input id="fleetQ" placeholder="Pesquisar feira, transportadora, matrícula, motorista...">
      <select id="transportFairSelect">
        <option value="">Todas as Feiras (${pl(activeFairs.length, 'ativa', 'ativas')})</option>
        ${selectFairs.map((f) => `<option value="${esc(f.id)}">${esc(f.name)}${f.city ? ` (${esc(f.city)})` : ''}</option>`).join('')}
      </select>
      <select id="fleetLeg">
        <option value="">Ida e Volta</option>
        <option value="ida">📤 Só Ida / Carga</option>
        <option value="volta">📥 Só Volta / Recolha</option>
      </select>
      <select id="fleetStatus">
        <option value="">Todos os estados</option>
        <option value="Adjudicado">✓ Adjudicado</option>
        <option value="Em Cotação">Em Cotação</option>
        <option value="Planeado">Planeado</option>
        <option value="__pending__">Pendentes de adjudicação</option>
        <option value="__missing__">⚠️ Sem matrícula / motorista</option>
      </select>
      <button type="button" class="btn" id="fleetClear">Limpar</button>
      <small class="muted" id="fleetVisibleCount">${pl(enriched.length, 'camião visível', 'camiões visíveis')}</small>
    </div>
    <div class="fleet-trucks">
      <div id="fleetTrucksBody">${
        groupsHtml ||
        `<div class="empty helpful">Ainda não existem camiões registados nas feiras. Clica em <b>+ Camião</b> no topo ou usa as Cotações de Frete para planear o transporte.</div>`
      }</div>
    </div>`;
}

export function bindFleetFilters({ $, $$, plFn }) {
  const filterFleetRows = () => {
    const q = ($('#fleetQ')?.value || '').trim().toLowerCase();
    const fair = $('#transportFairSelect')?.value || '';
    const leg = $('#fleetLeg')?.value || '';
    const st = $('#fleetStatus')?.value || '';
    $$('#fleetSummary [data-fleet-kpi]').forEach((b) =>
      b.classList.toggle('active', !!st && (b.dataset.fleetKpi || '') === st),
    );
    let shown = 0;
    $$('.fleet-truck-row').forEach((r) => {
      const hitQ = !q || (r.dataset.fleetSearch || '').includes(q);
      const hitF = !fair || r.dataset.fleetFair === fair;
      const hitL = !leg || r.dataset.fleetLeg === leg;
      const hitS =
        !st ||
        (st === '__pending__'
          ? r.dataset.fleetStatus !== 'Adjudicado'
          : st === '__missing__'
            ? r.dataset.fleetMissing === '1'
            : r.dataset.fleetStatus === st);
      const ok = hitQ && hitF && hitL && hitS;
      r.classList.toggle('is-hidden', !ok);
      if (ok) shown++;
    });
    // Grupos só com cabeçalho (avisos, sem camiões) ficam à vista sem pesquisa/perna/estado e respeitam a feira.
    const noRowFilter = !q && !leg && !st;
    let headSeen = false;
    $$('.fleet-fair-group').forEach((g) => {
      const visible = g.dataset.fleetEmpty
        ? noRowFilter && (!fair || g.dataset.fleetGroup === fair)
        : !!g.querySelector('.fleet-truck-row:not(.is-hidden)');
      g.classList.toggle('is-hidden', !visible);
      // Só o primeiro grupo visível com linhas mostra o cabeçalho de colunas.
      const colHead = g.querySelector('.row.head');
      if (colHead) {
        colHead.classList.toggle('head-repeat', visible && headSeen);
        if (visible) headSeen = true;
      }
    });
    const cnt = $('#fleetVisibleCount');
    if (cnt) cnt.textContent = plFn(shown, 'camião visível', 'camiões visíveis');
  };
  if ($('#fleetQ')) $('#fleetQ').oninput = filterFleetRows;
  if ($('#transportFairSelect')) $('#transportFairSelect').onchange = filterFleetRows;
  if ($('#fleetLeg')) $('#fleetLeg').onchange = filterFleetRows;
  if ($('#fleetStatus')) $('#fleetStatus').onchange = filterFleetRows;
  if ($('#fleetClear')) {
    $('#fleetClear').onclick = () => {
      for (const id of ['#fleetQ', '#transportFairSelect', '#fleetLeg', '#fleetStatus'])
        if ($(id)) $(id).value = '';
      filterFleetRows();
    };
  }
  $$('#fleetSummary [data-fleet-kpi]').forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.fleetKpi || '';
      if ($('#fleetStatus')) $('#fleetStatus').value = $('#fleetStatus').value === k && k ? '' : k;
      filterFleetRows();
    };
  });
}
