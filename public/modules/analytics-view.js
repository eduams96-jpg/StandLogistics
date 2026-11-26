import { __pl } from './fair-page/pl.js';

const safe = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

const deltaTxt = (v) => (v == null ? 'Sem base anterior' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`);

function renderMonthlyChartSvg(monthly = [], euro) {
  const maxVal = Math.max(
    1,
    ...monthly.map((m) =>
      Math.max(Number(m.budget) || 0, (Number(m.spent) || 0) + (Number(m.adjudicated) || 0)),
    ),
  );
  const chartH = 128;
  const colW = 56;
  const svgW = monthly.length * colW + 16;

  const cols = monthly
    .map((m, idx) => {
      const xBase = 12 + idx * colW;
      const bud = Number(m.budget) || 0;
      const comm = (Number(m.spent) || 0) + (Number(m.adjudicated) || 0);
      const hBud = bud > 0 ? Math.max(4, Math.round((bud / maxVal) * 92)) : 2;
      const hComm = comm > 0 ? Math.max(4, Math.round((comm / maxVal) * 92)) : 2;
      const yBud = 102 - hBud;
      const yComm = 102 - hComm;
      const mShort = new Date(2000, m.month - 1, 1)
        .toLocaleDateString('pt-PT', { month: 'short' })
        .replace('.', '');
      const isOver = bud > 0 && comm > bud;
      return (
        `<g>` +
        `<title>${mShort.toUpperCase()}: Orçamento ${euro(bud)} · Comprometido ${euro(comm)} (${__pl(
          m.fairs,
          'feira',
          'feiras',
        )})</title>` +
        `<rect x="${xBase + 4}" y="${yBud}" width="16" height="${hBud}" rx="4" fill="#bfdbfe" />` +
        `<rect x="${xBase + 23}" y="${yComm}" width="16" height="${hComm}" rx="4" fill="${
          isOver ? '#e11d48' : '#2563eb'
        }" />` +
        `<text x="${xBase + 21}" y="118" text-anchor="middle" class="an-svg-lbl">${mShort}</text>` +
        (m.fairs > 0
          ? `<text x="${xBase + 21}" y="${Math.min(yBud, yComm) - 4}" text-anchor="middle" class="an-svg-cnt">${
              comm > 0 ? `${Math.round((comm / (bud || comm)) * 100)}%` : `${m.fairs}f`
            }</text>`
          : '') +
        `</g>`
      );
    })
    .join('');

  return (
    `<div class="an-chart-wrap">` +
    `<svg viewBox="0 0 ${svgW} ${chartH}" class="an-monthly-svg" role="img" aria-label="Evolução mensal de orçamento e custos">` +
    `<line x1="8" y1="102" x2="${svgW - 8}" y2="102" stroke="#cbd5e1" stroke-width="1" />` +
    `${cols}</svg>` +
    `</div>`
  );
}

export function renderAnalyticsDashboardHtml(current, { esc = safe, euro, fmtDate }) {
  const t = current.totals || {};
  const inv = current.invoicing || { invoiced: 0, paid: 0, pending: 0, overdue: 0, count: 0 };
  const log = current.logistics || { trucks: 0, travels: 0, workers: 0 };
  const execPct = t.budget > 0 ? Math.round(((t.committed || 0) / t.budget) * 100) : 0;
  const totalCatSum = Math.max(
    1,
    (current.categories || []).reduce((s, x) => s + (Number(x.total) || 0), 0),
  );
  const maxCat = Math.max(1, ...(current.categories || []).map((x) => Number(x.total) || 0));

  const categoriesHtml = (current.categories || []).length
    ? (current.categories || [])
        .slice(0, 8)
        .map((x) => {
          const share = Math.round(((Number(x.total) || 0) / totalCatSum) * 100);
          const pct = Math.max(3, Math.round(((Number(x.total) || 0) / maxCat) * 100));
          return (
            `<div class="an-bar-row">` +
            `<div class="an-bar-top"><span><b>${esc(x.name)}</b> <small>(${share}%)</small></span>` +
            `<strong>${euro(x.total)}</strong></div>` +
            `<progress class="an-prog blue" value="${pct}" max="100"></progress>` +
            `</div>`
          );
        })
        .join('')
    : '<div class="empty">Sem custos registados no ano selecionado.</div>';

  const suppliersHtml = (current.suppliers || []).length
    ? (current.suppliers || [])
        .slice(0, 8)
        .map(
          (x, i) =>
            `<div class="an-rank-row">` +
            `<span class="an-rank-idx ${i < 3 ? 'top' : ''}">${i + 1}</span>` +
            `<div class="an-rank-info"><b>${esc(x.name)}</b>` +
            `<small>${__pl(x.fairs, 'Feira', 'Feiras')} · ${__pl(x.count, 'lançamento', 'lançamentos')}</small></div>` +
            `<strong>${euro(x.total)}</strong></div>`,
        )
        .join('')
    : '<div class="empty">Sem fornecedores com custos neste ano.</div>';

  const clientsHtml = (current.clients || []).length
    ? (current.clients || [])
        .slice(0, 6)
        .map(
          (c, i) =>
            `<div class="an-rank-row">` +
            `<span class="an-rank-idx">${i + 1}</span>` +
            `<div class="an-rank-info"><b>🏢 ${esc(c.name)}</b>` +
            `<small>${__pl(c.projects, 'stand', 'stands')} · ${__pl(c.fairs, 'feira', 'feiras')}${
              c.countries ? ` · ${__pl(c.countries, 'país', 'países')}` : ''
            }</small></div>` +
            `<strong>${c.spent > 0 ? euro(c.spent) : `${c.projects} st.`}</strong></div>`,
        )
        .join('')
    : '<div class="empty">Sem clientes indicados nos stands deste ano.</div>';

  const countriesHtml = (current.countries || []).length
    ? `<div class="an-country-chips">${(current.countries || [])
        .slice(0, 8)
        .map(
          (c) =>
            `<div class="an-country-chip"><b>🌍 ${esc(c.country)}</b>` +
            `<small>${__pl(c.fairs, 'feira', 'feiras')} · ${__pl(c.projects, 'stand', 'stands')}${
              c.committed > 0 ? ` · ${euro(c.committed)}` : ''
            }</small></div>`,
        )
        .join('')}</div>`
    : '';

  const insightsHtml = (current.insights || []).length
    ? (current.insights || [])
        .slice(0, 12)
        .map(
          (x) =>
            `<div class="an-insight-card sev-${esc(x.severity || 'low')}">` +
            `<span class="an-sev-dot">${x.severity === 'high' ? '⚠️' : x.severity === 'medium' ? '⚡' : 'ℹ️'}</span>` +
            `<div class="an-insight-body"><b>${esc(x.title)}</b><small>${esc(x.detail)}</small></div>` +
            (x.fairId
              ? `<button type="button" class="btn compact" data-insight-fair="${esc(x.fairId)}">Abrir Feira →</button>`
              : '') +
            `</div>`,
        )
        .join('')
    : '<div class="empty good">✓ Sem avisos</div>';

  const forecastsHtml = (current.forecasts || []).length
    ? `<div class="an-table-wrap"><table class="an-table">` +
      `<thead><tr><th>Feira Ativa</th><th>Data / Stands</th><th class="num">Comprometido</th><th class="num">Estimativa Final</th><th class="num">Orçamento</th><th>Confiança</th></tr></thead>` +
      `<tbody>${(current.forecasts || [])
        .map(
          (x) =>
            `<tr><td><button type="button" class="link-btn" data-insight-fair="${esc(x.fairId)}"><b>🌍 ${esc(
              x.name,
            )}</b></button></td>` +
            `<td>${fmtDate(x.date)} · ${__pl(x.projects, 'stand', 'stands')}</td>` +
            `<td class="num">${euro(x.committed)}</td>` +
            `<td class="num"><b>${euro(x.estimate)}</b><small class="an-block-sub">${esc(x.basis)}</small></td>` +
            `<td class="num ${x.deltaBudget != null && x.deltaBudget < 0 ? 'bad' : ''}">${
              x.budget ? euro(x.budget) : '—'
            }</td>` +
            `<td><span class="tag">${esc(x.confidence)}</span> <small class="muted">(${x.sample} hist.)</small></td></tr>`,
        )
        .join('')}</tbody></table></div>`
    : '<div class="empty">Ainda sem histórico encerrado suficiente para projeções estatísticas.</div>';

  const fairsRowsHtml = (current.fairs || []).length
    ? `<div class="an-table-wrap"><table class="an-table">` +
      `<thead><tr><th>Feira</th><th>Cidade & Data</th><th>Stands / Equipa</th><th class="num">Orçamento</th><th class="num">Comprometido</th><th>Execução</th><th class="num">Saldo</th></tr></thead>` +
      `<tbody>${(current.fairs || [])
        .map((x) => {
          const pct = x.budget > 0 ? Math.min(100, Math.round((x.committed / x.budget) * 100)) : 0;
          const over = x.variance < 0;
          return (
            `<tr>` +
            `<td><button type="button" class="link-btn" data-insight-fair="${esc(x.id)}"><b>🌍 ${esc(
              x.name,
            )}</b></button></td>` +
            `<td>${esc(x.city || '—')}${x.date ? ` · ${fmtDate(x.date)}` : ''}</td>` +
            `<td><b>${x.projects}</b> stands · <b>${x.team}</b> equipa</td>` +
            `<td class="num">${euro(x.budget)}</td>` +
            `<td class="num"><b>${euro(x.committed)}</b></td>` +
            `<td class="an-exec-col"><progress class="an-prog ${over ? 'bad' : 'green'}" value="${pct}" max="100"></progress><small>${
              x.budget > 0 ? `${Math.round((x.committed / x.budget) * 100)}%` : '—'
            }</small></td>` +
            `<td class="num"><b class="${over ? 'bad' : 'good'}">${euro(x.variance)}</b></td>` +
            `</tr>`
          );
        })
        .join('')}</tbody></table></div>`
    : '<div class="empty">Sem Feiras registadas neste ano.</div>';

  return (
    `<div class="an-kpis-grid">` +
    `<div class="an-kpi tone-blue"><span>Feiras em ${esc(current.year)}</span><b>${
      current.fairs?.length || 0
    }</b><small>${deltaTxt(current.yearChange?.fairs)} vs ${esc(current.previousYear)}</small></div>` +
    `<div class="an-kpi tone-indigo"><span>Stands / Projetos</span><b>${t.projects || 0}</b>` +
    `<small>${__pl((current.countries || []).length, 'mercado / país', 'mercados / países')}</small></div>` +
    `<div class="an-kpi tone-amber"><span>Orçamento Anual</span><b>${euro(t.budget)}</b>` +
    `<small>${deltaTxt(current.yearChange?.budget)} vs ${esc(current.previousYear)}</small></div>` +
    `<div class="an-kpi tone-cyan"><span>Total Comprometido</span><b>${euro(t.committed)}</b>` +
    `<small>Gasto ${euro(t.spent)} · Adj. ${euro(t.adjudicated)}${t.budget > 0 ? ` (${execPct}%)` : ''}</small></div>` +
    `<div class="an-kpi ${t.variance < 0 ? 'tone-rose' : 'tone-emerald'}"><span>Saldo Orçamental</span>` +
    `<b class="${t.variance < 0 ? 'bad' : 'good'}">${euro(t.variance)}</b>` +
    `<small>${t.variance < 0 ? 'Acima do orçamentado' : 'Dentro do plafond anual'}</small></div>` +
    `<div class="an-kpi tone-slate"><span>Faturação (${inv.count})</span><b>${euro(inv.invoiced)}</b>` +
    `<small>Pago ${euro(inv.paid)} · Pendente ${euro(inv.pending)}</small></div>` +
    `</div>` +
    `<div class="an-main-grid">` +
    `<section class="card an-card an-span-2">` +
    `<div class="an-card-head"><div><h4>📈 Evolução Mensal (${esc(current.year)})</h4>` +
    `<small>Orçamento e Comprometido (Gasto + Adjudicado) no mês de cada feira · % = comprometido do orçamento.</small></div>` +
    `<div class="an-legend"><span><i class="bud"></i> Orçamento</span><span><i class="comm"></i> Comprometido</span></div></div>` +
    `${renderMonthlyChartSvg(current.monthly || [], euro)}` +
    `</section>` +
    `<section class="card an-card">` +
    `<div class="an-card-head"><div><h4>⚙️ Eficiência & Operação</h4>` +
    `<small>Médias unitárias e volume logístico do ano.</small></div></div>` +
    `<div class="an-metrics-list">` +
    `<div><span>Custo médio por Feira</span><b>${euro(t.avgSpentPerFair)}</b></div>` +
    `<div><span>Custo médio por Stand</span><b>${euro(t.avgSpentPerProject)}</b></div>` +
    `<div><span>Camiões mobilizados</span><b>${log.trucks}</b></div>` +
    `<div><span>Viagens / Voos registados</span><b>${log.travels}</b></div>` +
    `<div><span>Trabalhadores escalados</span><b>${log.workers}</b></div>` +
    `<div><span>Base histórica fechada</span><b>${__pl(current.historical?.sample || 0, 'Feira', 'Feiras')}</b></div>` +
    `</div></section>` +
    `<section class="card an-card">` +
    `<div class="an-card-head"><div><h4>🏷️ Rubricas de Custo</h4><small>Peso por categoria no ano.</small></div></div>` +
    `<div class="an-bars-stack">${categoriesHtml}</div>` +
    `</section>` +
    `<section class="card an-card">` +
    `<div class="an-card-head"><div><h4>🤝 Top Fornecedores</h4><small>Maior volume contratado.</small></div></div>` +
    `<div class="an-rank-stack">${suppliersHtml}</div>` +
    `</section>` +
    `<section class="card an-card">` +
    `<div class="an-card-head"><div><h4>🏢 Clientes & Destinos</h4><small>Stands montados e presença geográfica.</small></div></div>` +
    `<div class="an-rank-stack">${clientsHtml}</div>${countriesHtml}` +
    `</section>` +
    `<section class="card an-card an-span-3">` +
    `<div class="an-card-head"><div><h4>⚠️ Avisos para as próximas feiras</h4>` +
    `<small>Riscos das próximas feiras: orçamento ultrapassado, documentos a caducar, pessoas sem voo ou quarto.</small></div>` +
    `${current.insights?.length ? `<span class="tag">${__pl(current.insights.length, 'aviso', 'avisos')}</span>` : ''}</div>` +
    `${current.insights?.length ? `<div class="an-insights-grid">${insightsHtml}</div>` : insightsHtml}` +
    `</section>` +
    `<section class="card an-card an-span-3">` +
    `<div class="an-card-head"><div><h4>🔮 Previsões Indicativas de Feiras Ativas</h4>` +
    `<small>Estimativa calculada pela mediana histórica por stand/feira face ao orçamento atual.</small></div></div>` +
    `${forecastsHtml}` +
    `</section>` +
    `<section class="card an-card an-span-3">` +
    `<div class="an-card-head"><div><h4>🌍 Quadro Comparativo de Feiras · ${esc(current.year)}</h4>` +
    `<small>Desempenho orçamental, dimensão de equipa e stands por evento.</small></div></div>` +
    `${fairsRowsHtml}` +
    `</section>` +
    `</div>`
  );
}
