import { unique, esc, fmtDate } from './core-ui.js';
import { __pl } from './fair-page/pl.js';

export function createCapacityPage(ctx) {
  const {
    $,
    $$,
    loadUiModule,
    api,
    records,
    uiFilter,
    setUiFilter,
    modal,
    closeModal,
    go,
    openFairDetail,
    editFairStaffingNeeds,
    workerProfile,
    paintOnInput,
  } = ctx;
  async function renderCapacity(scope = null) {
    const opt = scope?.signal ? { signal: scope.signal } : {},
      [
        {
          buildCapacityModel,
          filterCapacityRows,
          capacityOverviewHtml,
          capacityMonthStripHtml,
          capacityInsightsHtml,
          capacityTableRowsHtml,
          capacityMonthDetail,
          capacityMonthWorkers,
          fairOperationalBounds,
        },
        workspace,
      ] = await Promise.all([loadUiModule('capacityPlanning'), api('/ui/workspace/capacity', opt)]);
    if (scope && !scope.active()) return;
    const { fairs = [], workers = [], team = [], availability = [] } = workspace;
    const years = unique(
        fairs
          .map((f) => String(f.eventStart || f.buildStart || f.anticipationStart || '').slice(0, 4))
          .filter((x) => /^\d{4}$/.test(x)),
      ),
      year = Number(uiFilter('capacityYear', new Date().getFullYear())),
      model = buildCapacityModel({ fairs, workers, team, availability, year, today: new Date() });
    const q = uiFilter('capacityQ', ''),
      type = uiFilter('capacityType', ''),
      status = uiFilter('capacityStatus', '');
    $('#view').innerHTML = `<div class="page-head"><div><h3>Capacidade Anual</h3>
        <p>Dias em Feira por trabalhador e por mês (conta todos os dias do mês). Clica num mês ou numa célula para ver o detalhe.</p>
        </div><div class="year-stepper"><button class="btn" id="capacityPrevYear"
        title="Ano anterior">‹</button><b id="capacityYearLabel">${year}</b><button class="btn"
        id="capacityNextYear" title="Ano seguinte">›</button></div></div>
    <section class="capacity-panel" data-capacity-panel="load">${capacityOverviewHtml(model, { esc })}
      <div class="card cap-matrix-card">
        <div class="cap-matrix-head">
          <div><h4>📅 Matriz Anual de Ocupação (${year})</h4><small>Clica num mês para resumo mensal ou numa célula para o detalhe da pessoa.</small></div>
          <div class="cap-legend">
            <span><i class="free"></i> Livre</span>
            <span><i class="active"></i> Com carga</span>
            <span><i class="attention"></i> Atenção (≥75%)</span>
            <span><i class="overload"></i> Sobrecarga (&gt;100%)</span>
          </div>
        </div>
        ${capacityMonthStripHtml(model)}
        <div class="capacity-toolbar"><input id="capacityQ"
        placeholder="Pesquisar trabalhador, função, empresa..." value="${esc(q)}"><select id="capacityType">
        <option value="">Todos os vínculos</option><option
        ${type === 'Interno' ? 'selected' : ''}>Interno</option><option
        ${type === 'Externo' ? 'selected' : ''}>Externo</option></select><select id="capacityStatus"><option
        value="">Todos os níveis</option><option value="overload"
        ${status === 'overload' ? 'selected' : ''}>Com sobrecarga</option><option value="attention"
        ${status === 'attention' ? 'selected' : ''}>Em atenção</option><option value="loaded"
        ${status === 'loaded' ? 'selected' : ''}>Com carga</option><option value="free"
        ${status === 'free' ? 'selected' : ''}>Sem Feiras no ano</option></select><button class="btn"
        id="capacityClear">Limpar</button><span class="capacity-filter-count"
        id="capacityFilterCount"></span></div>
      <div class="capacity-wrap"><table class="capacity-table"><thead><tr>
        <th>Trabalhador</th>${Array.from({ length: 12 }, (_, m) => `<th>${new Date(year, m, 1).toLocaleDateString('pt-PT', { month: 'short' })}</th>`).join('')}<th>Total</th>
        </tr></thead><tbody id="capacityBody"></tbody></table></div></div>
      ${capacityInsightsHtml(model, { esc })}
    </section>`;
    const openWorkerMonth = (wid, mx) => {
      const d = capacityMonthDetail(model, wid, mx);
      if (!d) return;
      const r = d.row,
        m = d.month,
        remaining = Math.max(0, d.load.capacity - r.months[m]);
      modal(
        `<div class="modal-head"><div>
          <h3>${esc(r.w.name)} · ${new Date(year, m, 1).toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' })}</h3>
          <small>Leitura previsional do calendário operacional.</small></div><button class="btn"
          data-close>Fechar</button></div><div class="capacity-month-modal-grid"><div>
          <span>Dias em Feira</span><b>${r.months[m]}</b></div><div>
          <span>Utilização estimada</span><b>${Math.round(d.load.ratio * 100)}%</b></div><div>
          <span>Margem estimada</span><b>${__pl(remaining, 'dia', 'dias')}</b></div></div><div class="card">
          <h4>Feiras</h4>${
            d.fairs
              .map(
                (f) => `<button class="mini-row row-button"
          data-cap-detail-fair="${esc(f.id)}"><b>${esc(f.name)}</b><span>${fmtDate(fairOperationalBounds(f).start)} → ${fmtDate(fairOperationalBounds(f).end)}</span></button>`,
              )
              .join('') || '<div class="empty">Sem Feiras.</div>'
          }</div>
          <div class="card ux-stack-gap">
          <h4>Indisponibilidades</h4>${
            d.availability
              .map(
                (x) => `<div class="mini-row">
          <b>${esc(x.reason || x.kind || 'Indisponível')}</b><span>${fmtDate(x.start)} → ${fmtDate(x.end || x.start)}</span>
          </div>`,
              )
              .join('') || '<div class="empty">Sem indisponibilidades.</div>'
          }</div>`,
      );
      $$('[data-cap-detail-fair]').forEach(
        (b) =>
          (b.onclick = async () => {
            closeModal();
            await go('fairs');
            openFairDetail(b.dataset.capDetailFair);
          }),
      );
    };
    const openMonth = (m) => {
      const rows = capacityMonthWorkers(model, m),
        sum = model.months[m];
      modal(
        `<div class="modal-head"><div>
          <h3>${new Date(year, m, 1).toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' })}</h3>
          <small>${Math.round(sum.utilization * 100)}% de utilização estimada · ${__pl(sum.overloaded, 'sobrecarga', 'sobrecargas')}</small>
          </div><button class="btn" data-close>Fechar</button></div><div class="capacity-month-modal-grid">
          <div><span>Dias-equipa</span><b>${sum.scheduled}</b></div><div>
          <span>Indisponibilidade</span><b>${sum.off}</b></div><div><span>Sem Feira</span><b>${sum.free}</b>
          </div></div><div class="card"><h4>Carga por trabalhador</h4>${
            rows
              .slice(0, 30)
              .map(
                (x) =>
                  `<button class="mini-row row-button"
                  data-cap-month-worker="${esc(x.row.w.id)}"><b>${esc(x.row.w.name)}</b><span>${x.fairDays} dias ` +
                  `· ${Math.round(x.load.ratio * 100)}%${x.offDays ? ` · ${x.offDays} ind.` : ''}</span></button>`,
              )
              .join('') || '<div class="empty">Sem trabalhadores.</div>'
          }</div>`,
      );
      $$('[data-cap-month-worker]').forEach(
        (b) =>
          (b.onclick = () => {
            closeModal();
            openWorkerMonth(b.dataset.capMonthWorker, m);
          }),
      );
    };
    const openRisk = (fid) => {
      const x = model.fairRisks.find((r) => String(r.fair.id) === String(fid));
      if (!x) return;
      const plan = x.staffingPlan,
        roleGaps = plan?.needs?.filter((n) => n.gap > 0) || [];
      modal(
        `<div class="modal-head"><div><h3>${esc(x.fair.name || 'Feira')}</h3>
          <small>${fmtDate(fairOperationalBounds(x.fair).start)} → ${fmtDate(fairOperationalBounds(x.fair).end)} · ${__pl(x.days, 'dia', 'dias')}</small>
          </div><button class="btn" data-close>Fechar</button></div><div class="capacity-month-modal-grid">
          <div><span>Necessário</span><b>${plan?.hasPlan ? plan.requiredTotal : '—'}</b></div><div>
          <span>Cobertura válida</span><b>${plan?.hasPlan ? plan.availableAgainstNeeds : (plan?.availableAssignedTotal ?? x.assignedIds.length)}</b>
          </div><div><span>Em falta</span><b
          class="${plan?.gapTotal ? 'bad' : 'good'}">${plan?.hasPlan ? plan.gapTotal : '—'}</b></div>
          </div>${
            !plan?.hasPlan
              ? '<div class="health-list warn"><b>Necessidades por função ainda não ' +
                'definidas</b><span>Define o plano mínimo desta Feira para o sistema conseguir calcular faltas reais ' +
                'e sugerir reforços compatíveis.</span></div>'
              : ''
          }${
            roleGaps.length
              ? `<div class="card"><h4>Vagas por preencher</h4><div class="capacity-role-gaps">${roleGaps
                  .map(
                    (n) =>
                      `<div class="capacity-role-gap">
                      <span><b>${esc(n.role)}</b><small>${n.availableCount}/${n.required} cobertura válida ` +
                      `· ${__pl(n.candidateCount, 'candidato qualificado livre', 'candidatos qualificados livres')}</small>` +
                      `</span><strong>−${n.gap}</strong>
                      <div class="capacity-role-candidates">${
                        n.candidates
                          .slice(0, 6)
                          .map(
                            (w) =>
                              `<button data-cap-candidate="${esc(w.id)}" title="${esc(w.role || '')}">${esc(w.name || 'Trabalhador')}</button>`,
                          )
                          .join('') || '<small>Sem candidatos qualificados livres.</small>'
                      }</div></div>`,
                  )
                  .join('')}</div></div>`
              : ''
          }${
            x.impactedIds.length
              ? `<div class="card ux-stack-gap"><h4>Pessoas atribuídas em risco</h4>${x.impactedIds
                  .map((id) => {
                    const w = workers.find((v) => String(v.id) === String(id));
                    return `<button class="mini-row row-button"
                    data-cap-risk-worker="${esc(id)}"><b>${esc(w?.name || 'Trabalhador')}</b><span>${esc(x.impactReasons.get(String(id)) || 'Conflito')}</span></button>`;
                  })
                  .join('')}</div>`
              : ''
          }${
            plan?.unplannedAssignments?.length
              ? `<div class="health-list">
          <b>${__pl(plan.unplannedAssignments.length, 'pessoa', 'pessoas')} fora das funções planeadas</b><span>Estão atribuídas ` +
                `à Feira, mas a função usada na atribuição não corresponde a nenhuma necessidade do plano.</span>
          </div>`
              : ''
          }<div class="modal-actions"><button class="btn"
          data-cap-plan-fair="${esc(x.fair.id)}">${plan?.hasPlan ? 'Editar necessidades' : 'Definir necessidades'}</button><button
          class="btn primary" data-cap-open-fair="${esc(x.fair.id)}">Abrir Feira</button></div>`,
      );
      $$('[data-cap-risk-worker],[data-cap-candidate]').forEach(
        (b) =>
          (b.onclick = () => {
            const id = b.dataset.capRiskWorker || b.dataset.capCandidate;
            closeModal();
            go('workers').then(() => workerProfile(id));
          }),
      );
      $('[data-cap-plan-fair]').onclick = async () => {
        const id = $('[data-cap-plan-fair]').dataset.capPlanFair;
        closeModal();
        await go('fairs');
        editFairStaffingNeeds(id);
      };
      $('[data-cap-open-fair]').onclick = async () => {
        const id = $('[data-cap-open-fair]').dataset.capOpenFair;
        closeModal();
        await go('fairs');
        openFairDetail(id);
      };
    };
    const paint = () => {
      const filters = {
          q: $('#capacityQ').value,
          type: $('#capacityType').value,
          status: $('#capacityStatus').value,
        },
        xs = filterCapacityRows(model.rows, filters);
      setUiFilter('capacityQ', filters.q);
      setUiFilter('capacityType', filters.type);
      setUiFilter('capacityStatus', filters.status);
      $('#capacityBody').innerHTML = capacityTableRowsHtml(xs, year, { esc });
      $('#capacityFilterCount').textContent = `${xs.length} de ${model.rows.length}`;
      $$('[data-capacity-cell]').forEach(
        (c) =>
          (c.onclick = () => {
            const [wid, mx] = c.dataset.capacityCell.split('|');
            openWorkerMonth(wid, Number(mx));
          }),
      );
    };
    const goYear = (d) => {
      setUiFilter('capacityYear', year + d);
      renderCapacity();
    };
    $('#capacityPrevYear').onclick = () => goYear(-1);
    $('#capacityNextYear').onclick = () => goYear(1);
    paintOnInput($('#capacityQ'), paint);
    $('#capacityType').onchange = paint;
    $('#capacityStatus').onchange = paint;
    $('#capacityClear').onclick = () => {
      $('#capacityQ').value = '';
      $('#capacityType').value = '';
      $('#capacityStatus').value = '';
      paint();
    };
    $$('[data-capacity-month]').forEach(
      (b) => (b.onclick = () => openMonth(Number(b.dataset.capacityMonth))),
    );
    $$('[data-capacity-fair]').forEach((b) => (b.onclick = () => openRisk(b.dataset.capacityFair)));
    $$('[data-capacity-worker]').forEach(
      (b) => (b.onclick = () => go('workers').then(() => workerProfile(b.dataset.capacityWorker))),
    );
    paint();
  }
  return { renderCapacity };
}
