import { __pl } from './fair-page/pl.js';
import { buildFreightQuotesModel } from './transport/quotes.js';

const safe = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

function legsBadgeHtml(q) {
  const ida = q.pernas?.ida;
  const volta = q.pernas?.volta;
  if (ida && volta) return '<span class="gfq-leg-pill both">📤📥 Ida + Volta</span>';
  if (volta) return '<span class="gfq-leg-pill volta">📥 Só Volta</span>';
  return '<span class="gfq-leg-pill ida">📤 Só Ida</span>';
}

function statusBadgeHtml(status = '', esc = safe) {
  const s = String(status || 'Recebida');
  const cls = s === 'Adjudicada' ? 'adj' : s === 'Recusada' ? 'bad' : 'pending';
  return `<span class="gfq-status-pill ${cls}">${s === 'Adjudicada' ? '✓ ' : ''}${esc(s)}</span>`;
}

export async function openGlobalFreightQuotesModal({
  activeFairs = [],
  fairData,
  ctx,
  openSingleFairQuotes,
}) {
  const {
    $,
    $$,
    records,
    esc = safe,
    fmtDate = (v) => v || '',
    euro,
    modal,
    closeModal,
    toast,
    getUser,
  } = ctx;
  const canEdit = getUser?.()?.role !== 'viewer';

  const [allFairs, allDocs, allTrucks] = await Promise.all([
    records('fair', { archived: 'all' }),
    records('fair_transport_doc', { archived: 'all' }),
    records('truck', { archived: 'all' }),
  ]);

  const fairsPool = allFairs.filter(
    (f) => !f.archived && (activeFairs.some((af) => String(af.id) === String(f.id)) || !f.isClosed),
  );
  const fMap = new Map(allFairs.map((f) => [String(f.id), f]));
  const quoteDocs = allDocs.filter(
    (d) => !d.archived && d.docType === 'freight_quote' && fMap.has(String(d.fairId)),
  );

  const fairModels = new Map();
  const fairIdsWithActivity = new Set([
    ...fairsPool.map((f) => String(f.id)),
    ...quoteDocs.map((d) => String(d.fairId)),
  ]);

  for (const fid of fairIdsWithActivity) {
    const f = fMap.get(fid);
    if (!f || f.archived) continue;
    const docsForFair = quoteDocs.filter((d) => String(d.fairId) === fid);
    const trucksForFair = allTrucks.filter((t) => !t.archived && String(t.fairId) === fid);
    const model = buildFreightQuotesModel({
      fair: f,
      transportDocs: docsForFair,
      trucks: trucksForFair,
      budgets: [],
    });
    fairModels.set(fid, { fair: f, model });
  }

  const allQuotes = [...fairModels.values()].flatMap(({ fair, model }) =>
    model.quotes.map((q) => ({ ...q, fair })),
  );
  const fairsWithQuotes = [...fairModels.values()].filter((x) => x.model.quotes.length > 0);
  const fairsAdjudicated = fairsWithQuotes.filter((x) =>
    x.model.quotes.some((q) => q.status === 'Adjudicada'),
  );
  const fairsWithoutQuotes = fairsPool.filter(
    (f) => !(fairModels.get(String(f.id))?.model.quotes.length > 0),
  );
  const totalAdjudicatedEur = allQuotes
    .filter((q) => q.status === 'Adjudicada')
    .reduce((s, q) => s + (Number(q.priceTotal) || 0), 0);

  let qFilter = '';
  let fairFilter = '';
  let statusFilter = '';

  const renderGroups = () => {
    const entries = [...fairModels.values()]
      .filter(({ fair, model }) => {
        if (fairFilter && String(fair.id) !== fairFilter) return false;
        if (!model.quotes.length && (statusFilter || qFilter)) return false;
        return model.quotes.length > 0 || fairFilter === String(fair.id);
      })
      .sort((a, b) =>
        String(a.fair.buildStart || a.fair.eventStart || '9999').localeCompare(
          String(b.fair.buildStart || b.fair.eventStart || '9999'),
        ),
      );

    const blocks = entries
      .map(({ fair, model }) => {
        const filteredQuotes = model.quotes.filter((q) => {
          if (statusFilter && q.status !== statusFilter) return false;
          if (!qFilter) return true;
          const hay =
            `${fair.name || ''} ${fair.city || ''} ${q.carrier || ''} ${q.origin || ''} ${q.destination || ''} ${q.notes || ''}`.toLowerCase();
          return hay.includes(qFilter);
        });
        if (!filteredQuotes.length && fairFilter !== String(fair.id)) return '';
        const hasAdj = model.quotes.some((q) => q.status === 'Adjudicada');
        const rowsHtml = filteredQuotes.length
          ? filteredQuotes
              .map((q) => {
                const isBest = model.bestTotalId && q.id === model.bestTotalId && model.quotes.length > 1;
                return (
                  `<tr class="${q.status === 'Adjudicada' ? 'gfq-row-adj' : ''}">` +
                  `<td><b>🚛 ${esc(q.carrier)}</b>${
                    isBest ? ' <span class="gfq-best-tag">★ Mais económica</span>' : ''
                  }${q.notes ? `<small>${esc(q.notes)}</small>` : ''}</td>` +
                  `<td>${legsBadgeHtml(q)}<small>${esc(q.vehicleType || 'TIR')} · ${q.ldm}m LDM</small></td>` +
                  `<td>${esc([q.origin, q.destination].filter(Boolean).join(' → ') || fair.city || '—')}${
                    q.transitDays ? `<small>${q.transitDays}d trânsito</small>` : ''
                  }</td>` +
                  `<td class="num"><b>${euro(q.priceTotal)}</b>${
                    q.validUntil ? `<small>Válida até ${fmtDate(q.validUntil)}</small>` : ''
                  }</td>` +
                  `<td>${statusBadgeHtml(q.status, esc)}</td>` +
                  `<td class="gfq-td-actions"><button type="button" class="btn compact" data-gfq-open-fair="${esc(
                    fair.id,
                  )}">${q.status === 'Adjudicada' ? 'Ver adjudicação' : 'Gerir / Adjudicar →'}</button></td>` +
                  `</tr>`
                );
              })
              .join('')
          : `<tr><td colspan="6" class="gfq-empty-cell">Sem cotações registadas para esta Feira.</td></tr>`;

        return (
          `<section class="gfq-fair-card">` +
          `<header class="gfq-fair-head">` +
          `<div><b>🌍 ${esc(fair.name)}</b>` +
          `<small>${esc([fair.city, fair.country].filter(Boolean).join(' · '))}${
            fair.eventStart ? ` · ${fmtDate(fair.eventStart)}` : ''
          }</small></div>` +
          `<div class="gfq-fair-head-right">` +
          `<span class="gfq-count-pill ${hasAdj ? 'adj' : ''}">${
            hasAdj ? '✓ Adjudicada' : __pl(model.quotes.length, 'proposta', 'propostas')
          }</span>` +
          (canEdit
            ? `<button type="button" class="btn compact" data-gfq-add-fair="${esc(fair.id)}">+ Cotação</button>`
            : '') +
          `<button type="button" class="btn compact primary" data-gfq-open-fair="${esc(
            fair.id,
          )}">Painel da Feira →</button>` +
          `</div></header>` +
          `<div class="gfq-table-wrap"><table class="gfq-table">` +
          `<thead><tr><th>Transportadora</th><th>Pernas & Viatura</th><th>Rota / Prazo</th><th class="num">Valor Proposto</th><th>Estado</th><th></th></tr></thead>` +
          `<tbody>${rowsHtml}</tbody></table></div></section>`
        );
      })
      .filter(Boolean);

    if (!blocks.length) {
      return (
        `<div class="empty helpful">` +
        `<b>Sem cotações de frete para os filtros selecionados.</b>` +
        `<p>Usa o botão <b>+ Nova Cotação</b> acima ou escolhe uma Feira para pedir e registar propostas de transporte.</p>` +
        `</div>`
      );
    }
    return blocks.join('');
  };

  modal(
    `<div class="gfq-modal-root">` +
      `<div class="modal-head gfq-modal-head">` +
      `<div><h3>💶 Cotações de Frete — Todas as Feiras</h3>` +
      `<small>Consulta transversal de todas as propostas recebidas, comparativo por Feira e acesso direto à adjudicação.</small></div>` +
      `<button type="button" class="btn" data-close>Fechar</button></div>` +
      `<div class="gfq-kpis">` +
      `<div class="gfq-kpi tone-blue"><span>Total de propostas</span><b>${allQuotes.length}</b>` +
      `<small>Em ${__pl(fairsWithQuotes.length, 'feira', 'feiras')}</small></div>` +
      `<div class="gfq-kpi tone-green"><span>Fretes adjudicados</span><b>${euro(totalAdjudicatedEur)}</b>` +
      `<small>${__pl(fairsAdjudicated.length, 'feira adjudicada', 'feiras adjudicadas')}</small></div>` +
      `<div class="gfq-kpi tone-amber"><span>Feiras em cotação</span><b>${
        fairsWithQuotes.length - fairsAdjudicated.length
      }</b><small>Propostas por decidir</small></div>` +
      `<div class="gfq-kpi tone-slate"><span>Feiras ativas s/ cotação</span><b>${fairsWithoutQuotes.length}</b>` +
      `<small>Por lançar pedido de frete</small></div>` +
      `</div>` +
      `<div class="gfq-toolbar">` +
      `<input id="gfqSearch" placeholder="Pesquisar transportadora, feira, cidade ou rota...">` +
      `<select id="gfqFair"><option value="">Todas as Feiras (${fairsPool.length})</option>${fairsPool
        .map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`)
        .join('')}</select>` +
      `<select id="gfqStatus"><option value="">Todos os estados</option>` +
      `<option value="Recebida">Recebida (Em análise)</option>` +
      `<option value="Adjudicada">✓ Adjudicada</option>` +
      `<option value="Recusada">Recusada</option></select>` +
      (canEdit
        ? `<button type="button" class="btn primary" id="gfqNewQuoteBtn">+ Nova Cotação</button>`
        : '') +
      `</div>` +
      `<div id="gfqGroupsHost" class="gfq-groups-host">${renderGroups()}</div>` +
      `</div>`,
  );

  const openQuoteFormForFair = async (fid) => {
    const [d, sups, { openQuoteEditor }] = await Promise.all([
      fairData(fid),
      records('supplier', { archived: 'all' }).catch(() => []),
      import('./transport/quote-form.js'),
    ]);
    const reopenGlobal = () =>
      openGlobalFreightQuotesModal({ activeFairs, fairData, ctx, openSingleFairQuotes });
    openQuoteEditor({
      quote: null,
      ctx,
      fid,
      fair: d?.fair || fMap.get(String(fid)) || {},
      supplierNames: sups.filter((s) => !s.archived).map((s) => s.name),
      onBack: reopenGlobal,
      onSaved: reopenGlobal,
    });
  };

  const bindGroupActions = () => {
    $$('[data-gfq-open-fair]').forEach((b) => {
      b.onclick = () => {
        const fid = b.dataset.gfqOpenFair;
        closeModal();
        openSingleFairQuotes(fid);
      };
    });
    $$('[data-gfq-add-fair]').forEach((b) => {
      b.onclick = () => openQuoteFormForFair(b.dataset.gfqAddFair);
    });
  };

  const repaint = () => {
    const host = $('#gfqGroupsHost');
    if (!host) return;
    host.innerHTML = renderGroups();
    bindGroupActions();
  };

  $('#gfqSearch').oninput = (e) => {
    qFilter = e.target.value.trim().toLowerCase();
    repaint();
  };
  $('#gfqFair').onchange = (e) => {
    fairFilter = e.target.value;
    repaint();
  };
  $('#gfqStatus').onchange = (e) => {
    statusFilter = e.target.value;
    repaint();
  };

  const newBtn = $('#gfqNewQuoteBtn');
  if (newBtn) {
    newBtn.onclick = () => {
      if (!fairsPool.length) return toast('Cria primeiro uma Feira ativa.');
      if (fairFilter) return openQuoteFormForFair(fairFilter);
      if (fairsPool.length === 1) return openQuoteFormForFair(fairsPool[0].id);
      const host = $('#gfqGroupsHost');
      if (!host) return;
      host.innerHTML =
        `<div class="gfq-pick-box"><b>Escolhe a Feira para registar a nova cotação de frete:</b>` +
        `<div class="quick-create-grid">${fairsPool
          .map(
            (f) =>
              `<button type="button" data-gfq-pick-new="${esc(f.id)}"><span>💶</span><b>${esc(
                f.name,
              )}</b><small>${esc([f.city, f.country].filter(Boolean).join(' · '))}</small></button>`,
          )
          .join('')}</div></div>`;
      $$('[data-gfq-pick-new]').forEach((b) => {
        b.onclick = () => openQuoteFormForFair(b.dataset.gfqPickNew);
      });
    };
  }

  bindGroupActions();
}
