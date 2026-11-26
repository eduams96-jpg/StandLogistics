// Bloco "Por feira" no topo dos Transportes: estado da ida e da volta, camiões sem matrícula e avisos.
import { renderAreaBlock, countCell, dayMonth } from './block.js';
import { truckLeg } from '../transport/legs.js';

const TARGETS = {
  fair: { fase: 'preparar' },
  ida: { fase: 'preparar', seccao: 'fairSecTransport' },
  volta: { fase: 'preparar', seccao: 'fairSecTransport' },
  transport: { fase: 'preparar', seccao: 'fairSecTransport' },
};

const pl = (n, s, p) => `${n} ${n === 1 ? s : p}`;

function legCell(leg = {}, perna, esc) {
  const label = perna === 'volta' ? 'recolha' : 'carga';
  const text = `${leg.texto || '—'}${leg.aplicavel && leg.data ? ` · ${label} ${dayMonth(leg.data)}` : ''}`;
  const inner = leg.aplicavel
    ? `<button type="button" class="area-overview-link" data-area-go="${perna}">${esc(text)}</button>`
    : esc(text);
  return `<td data-col="${perna}">${inner}</td>`;
}

export function warningsText(t = {}) {
  const n = Number(t.danosAbertos) || 0;
  const xs = [t.custoADobrar ? 'Custo a dobrar' : '', n ? pl(n, 'dano em aberto', 'danos em aberto') : ''];
  return xs.filter(Boolean).join(' · ');
}

function row(f, esc) {
  const t = f.transport || {};
  const avisos = warningsText(t);
  const avisosCell = avisos
    ? `<button type="button" class="area-overview-link" data-area-go="transport">${esc(avisos)}</button>`
    : '—';
  return (
    `<tr data-area-fair="${esc(f.id)}">` +
    `<td data-col="fair"><button type="button" class="area-overview-link" data-area-go="fair">${esc(f.name)}</button></td>` +
    legCell(t.ida, 'ida', esc) +
    legCell(t.volta, 'volta', esc) +
    countCell('semMatricula', t.semMatricula, 'transport') +
    `<td data-col="avisos">${avisosCell}</td></tr>`
  );
}

export function renderTransportOverview(host, ctx, { selectedFairId } = {}) {
  return renderAreaBlock(host, ctx, {
    area: 'fleet',
    selectId: 'transportFairSelect',
    selectedFairId,
    head: '<th>Feira</th><th>Ida</th><th>Volta</th><th class="num">Sem matrícula</th><th>Avisos</th>',
    row,
    targets: TARGETS,
  });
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

  const idaTotal = enriched.filter((x) => x.leg === 'ida').length;
  const voltaTotal = enriched.length - idaTotal;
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
  const fairOrder = (fid) => {
    const fx = fMap.get(fid);
    return String(fx?.buildStart || fx?.eventStart || '9999');
  };

  const renderTruckRow = ({ t, f, leg, isAdj, st, missingData, dateVal, searchTxt, money }) => {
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
      <div class="fleet-col-fair">
        <b>${esc(f.name || 'Sem feira')}</b>
        <small>${esc([f.city, f.country].filter(Boolean).join(' · '))}</small>
      </div>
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
            `<button type="button" class="btn compact" data-tr-quotes="${esc(t.fairId)}">💶 Frete</button>` +
            `<button type="button" class="btn compact" data-tr-fair="${esc(t.fairId)}">Feira →</button>`
          : ''
      }${
        canEdit
          ? `<button type="button" class="icon-btn danger" title="Eliminar camião" data-tr-del="${esc(
              t.id,
            )}">×</button>`
          : ''
      }</div></div>`;
  };

  const groupsHtml = [...groups.entries()]
    .sort((a, b) => fairOrder(a[0]).localeCompare(fairOrder(b[0])))
    .map(([fid, list]) => {
      const fx = fMap.get(fid);
      list.sort(
        (a, b) =>
          (a.leg === b.leg ? 0 : a.leg === 'ida' ? -1 : 1) ||
          String(a.dateVal || '').localeCompare(String(b.dateVal || '')),
      );
      const idaN = list.filter((x) => x.leg === 'ida').length;
      const voltaN = list.length - idaN;
      const sumEur = list.reduce((s, x) => s + (Number(x.t.costAmount) || 0), 0);
      return `<section class="fleet-fair-group" data-fleet-group="${esc(fid)}">
        <div class="fleet-fair-banner">
          <div class="fleet-fair-meta">
            ${
              fx
                ? `<button type="button" class="link-btn fleet-fair-title" data-tr-fair="${esc(fx.id)}"><b>🌍 ${esc(
                    fx.name,
                  )}</b></button><small>${esc([fx.city, fx.country, fx.venue].filter(Boolean).join(' · '))}${
                    fx.eventStart ? ` · ${fmtDate(fx.eventStart)}` : ''
                  }</small>`
                : `<b class="fleet-fair-title">Sem Feira Associada</b>`
            }
          </div>
          <div class="fleet-fair-badges">
            <span class="fleet-mini-pill ida">📤 ${idaN} Ida</span>
            <span class="fleet-mini-pill volta">📥 ${voltaN} Volta</span>
            ${sumEur > 0 ? `<span class="fleet-mini-pill eur">${euro(sumEur)}</span>` : ''}
            ${
              canEdit && fx
                ? `<button type="button" class="btn compact" data-tr-add-fair="${esc(fx.id)}">+ Camião</button>`
                : ''
            }
          </div>
        </div>
        <div class="table">
          <div class="row head">
            <span>Perna / Data</span><span>Transportadora / Carga</span><span>Matrícula / Motorista</span><span>Feira</span><span>Estado / Valor</span><span>Ações</span>
          </div>
          ${list.map(renderTruckRow).join('')}
        </div>
      </section>`;
    })
    .join('');

  return `
    <div class="page-head">
      <div>
        <h3>🚚 Central de Transportes</h3>
        <p>Planeamento cromático de camiões (Ida e Volta), matrículas, plano de carga 2D, cotações de frete e registo CMR.</p>
      </div>
      <div class="actions fleet-actions">
        ${canEdit ? '<button type="button" class="btn primary" id="newFleetTruckBtn">+ Camião</button>' : ''}
        <button type="button" class="btn" id="openFleetBtn">📅 Cronograma de Frotas</button>
      </div>
    </div>
    <div class="kpis kpis4 fairs-kpis fleet-kpis" id="fleetKpis">
      <button type="button" class="kpi fairs-kpi-btn fleet-kpi-total active" data-fleet-kpi="">
        <span>Frota registada</span>
        <b>${enriched.length}</b>
        <small>📤 ${idaTotal} Ida · 📥 ${voltaTotal} Volta</small>
      </button>
      <button type="button" class="kpi fairs-kpi-btn fleet-kpi-adj" data-fleet-kpi="Adjudicado">
        <span>Adjudicados</span>
        <b class="good">${adjList.length}</b>
        <small>${adjEur > 0 ? euro(adjEur) + ' contratados' : 'Sem valor adjudicado'}</small>
      </button>
      <button type="button" class="kpi fairs-kpi-btn fleet-kpi-pending" data-fleet-kpi="__pending__">
        <span>Em cotação / planeados</span>
        <b class="${pendingList.length ? 'warn' : ''}">${pendingList.length}</b>
        <small>${pl(quotes.length, 'proposta de frete', 'propostas de frete')}</small>
      </button>
      <button type="button" class="kpi fairs-kpi-btn fleet-kpi-missing" data-fleet-kpi="__missing__">
        <span>Sem matrícula / motorista</span>
        <b class="${missingList.length ? 'bad' : ''}">${missingList.length}</b>
        <small>${claims.length ? `${pl(claims.length, 'dano CMR', 'danos CMR')}` : 'Zero sinistros CMR abertos'}</small>
      </button>
    </div>
    <div class="card fleet-tools-strip">
      <div class="fleet-actions">
        <span class="fleet-tools-label">🎯 Contexto & Ferramentas:</span>
        <select id="transportFairSelect">
          <option value="">Todas as Feiras (${pl(activeFairs.length, 'ativa', 'ativas')})</option>
          ${activeFairs.map((f) => `<option value="${esc(f.id)}">${esc(f.name)} (${esc(f.city || '')})</option>`).join('')}
        </select>
        <button type="button" class="btn fleet-tool-btn ldm" id="openGlobalLdmBtn">📐 Plano de Carga</button>
        <button type="button" class="btn fleet-tool-btn quotes" id="openGlobalQuotesBtn">💶 Cotações de Fretes (${quotes.length})</button>
        <button type="button" class="btn fleet-tool-btn claims" id="openGlobalClaimsBtn">⚠️ Danos CMR (${claims.length})</button>
      </div>
    </div>
    <div id="areaOverviewHost"></div>
    <div class="card fleet-trucks">
      <div class="section-head fleet-trucks-head">
        <div>
          <h4>🚛 Mapa Operacional de Camiões</h4>
          <small class="muted" id="fleetVisibleCount">${pl(enriched.length, 'camião visível', 'camiões visíveis')}</small>
        </div>
        <div class="fleet-trucks-toolbar">
          <input id="fleetQ" placeholder="Pesquisar feira, transportadora, matrícula, motorista...">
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
        </div>
      </div>
      <div id="fleetTrucksBody">${
        enriched.length
          ? groupsHtml
          : `<div class="empty helpful">Ainda não existem camiões registados nas feiras. Clica em <b>+ Camião</b> no topo ou usa as Cotações de Frete para planear o transporte.</div>`
      }</div>
    </div>`;
}

export function bindFleetFilters({ $, $$, plFn }) {
  const filterFleetRows = () => {
    const q = ($('#fleetQ')?.value || '').trim().toLowerCase();
    const leg = $('#fleetLeg')?.value || '';
    const st = $('#fleetStatus')?.value || '';
    $$('#fleetKpis [data-fleet-kpi]').forEach((b) =>
      b.classList.toggle('active', (b.dataset.fleetKpi || '') === st),
    );
    let shown = 0;
    $$('.fleet-truck-row').forEach((r) => {
      const hitQ = !q || (r.dataset.fleetSearch || '').includes(q);
      const hitL = !leg || r.dataset.fleetLeg === leg;
      const hitS =
        !st ||
        (st === '__pending__'
          ? r.dataset.fleetStatus !== 'Adjudicado'
          : st === '__missing__'
            ? r.dataset.fleetMissing === '1'
            : r.dataset.fleetStatus === st);
      const ok = hitQ && hitL && hitS;
      r.classList.toggle('is-hidden', !ok);
      if (ok) shown++;
    });
    $$('.fleet-fair-group').forEach((g) => {
      const hasVisible = !!g.querySelector('.fleet-truck-row:not(.is-hidden)');
      g.classList.toggle('is-hidden', !hasVisible);
    });
    const cnt = $('#fleetVisibleCount');
    if (cnt) cnt.textContent = plFn(shown, 'camião visível', 'camiões visíveis');
  };
  if ($('#fleetQ')) $('#fleetQ').oninput = filterFleetRows;
  if ($('#fleetLeg')) $('#fleetLeg').onchange = filterFleetRows;
  if ($('#fleetStatus')) $('#fleetStatus').onchange = filterFleetRows;
  if ($('#fleetClear')) {
    $('#fleetClear').onclick = () => {
      if ($('#fleetQ')) $('#fleetQ').value = '';
      if ($('#fleetLeg')) $('#fleetLeg').value = '';
      if ($('#fleetStatus')) $('#fleetStatus').value = '';
      filterFleetRows();
    };
  }
  $$('#fleetKpis [data-fleet-kpi]').forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.fleetKpi || '';
      if ($('#fleetStatus')) $('#fleetStatus').value = $('#fleetStatus').value === k && k ? '' : k;
      filterFleetRows();
    };
  });
}
