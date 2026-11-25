const METRICS = [
  ['budget', 'Orçamento', true, 'cost'],
  ['awarded', 'Adjudicado', true, 'cost'],
  ['spent', 'Gasto', true, 'cost'],
  ['invoiced', 'Faturado', true, 'cost'],
  ['paid', 'Pago', true, 'cost'],
  ['projects', 'Projetos', false, 'info'],
  ['workers', 'Equipa', false, 'info'],
  ['occurrences', 'Ocorrências', false, 'cost'],
];

const RUBRIC_COLS = [
  ['orcamentado', 'Orç.'],
  ['adjudicado', 'Adj.'],
  ['gasto', 'Gasto'],
  ['faturado', 'Fat.'],
  ['pago', 'Pago'],
];

const SCHEDULE_METRICS = [
  ['buildDays', 'Montagem', 'd'],
  ['eventDays', 'Feira (evento)', 'd'],
  ['dismantleDays', 'Desmontagem', 'd'],
  ['totalDays', 'Operação total', 'd'],
  ['workers', 'Equipa', ' p'],
  ['personDays', 'Homens-dia', ' hd'],
];

function authToken(ctx) {
  const fromCtx = typeof ctx?.getToken === 'function' ? ctx.getToken() : '';
  if (fromCtx) return fromCtx;
  try {
    return globalThis.localStorage?.getItem('slLiteToken') || '';
  } catch {
    return '';
  }
}

function sourceLabel(edition, fmtDate) {
  return edition.source === 'fecho' ? `Fecho de ${fmtDate(edition.closedAt)}` : 'Dados atuais';
}

function deltaTone(delta, kind) {
  if (!delta) return 'neutral';
  if (kind === 'cost') return delta < 0 ? 'good' : 'bad';
  return 'info';
}

function renderDetailsHtml(state, { esc, euro }) {
  if (state.error) return `<p class="ed-error" role="alert">${esc(state.error)}</p>`;
  if (!state.data) return '<p class="ed-muted" role="status">A carregar dados da referência…</p>';
  const rows = state.data.rows || [];
  const freight = state.data.freight || [];
  const rowsHtml = rows.length
    ? `<ul class="ed-list">${rows
        .map(([rubric, description, supplier, quantity, unit, unitPrice, type, amount, notes]) => {
          const qtyText =
            quantity != null
              ? [quantity, unit, `${euro(unitPrice)} / unidade`].filter(Boolean).join(' ')
              : '';
          const meta = [rubric, supplier, qtyText, notes].filter(Boolean).map(esc).join(' · ');
          return (
            `<li><strong>${esc(description || rubric)}</strong> · ${esc(type)} · ${euro(amount)}` +
            `${meta ? `<p>${meta}</p>` : ''}</li>`
          );
        })
        .join('')}</ul>`
    : '<p class="ed-muted">Sem linhas de orçamento ou custos.</p>';
  const freightHtml = freight.length
    ? `<ul class="ed-list">${freight
        .map(([carrier, vehicle, ldm, outbound, inbound, amount, status]) => {
          const meta = [
            vehicle,
            ldm > 0 ? `${ldm} LDM` : '',
            outbound > 0 ? `Ida ${euro(outbound)}` : '',
            inbound > 0 ? `Volta ${euro(inbound)}` : '',
          ]
            .filter(Boolean)
            .map(esc)
            .join(' · ');
          return (
            `<li><strong>${esc(carrier || 'Transportadora')}</strong> · ${euro(amount)} · ${esc(status)}` +
            `${meta ? `<p>${meta}</p>` : ''}</li>`
          );
        })
        .join('')}</ul>`
    : '<p class="ed-muted">Sem cotações disponíveis.</p>';
  return (
    `<div class="ed-details-box"><h4>Linhas de orçamento e custos</h4>${rowsHtml}` +
    `<h4>Cotações de frete</h4>${freightHtml}</div>`
  );
}

function renderScheduleChartHtml(current, reference, esc) {
  const rs = reference.schedule || { workers: reference.workers || 0 };
  const cs = current.schedule || { workers: current.workers || 0 };
  const rows = SCHEDULE_METRICS.map(([key, label, unit]) => {
    const rv = Number(rs[key] || 0);
    const cv = Number(cs[key] || 0);
    const maxV = Math.max(rv, cv, 1);
    const rw = rv > 0 ? Math.max(8, Math.round((rv / maxV) * 200)) : 2;
    const cw = cv > 0 ? Math.max(8, Math.round((cv / maxV) * 200)) : 2;
    const diff = cv - rv;
    const tone = diff === 0 ? 'neutral' : 'info';
    const dTxt = diff === 0 ? '—' : `${diff > 0 ? '+' : ''}${diff}${unit}`;
    return (
      `<div class="ed-chart-row"><span class="ed-chart-lbl">${label}</span>` +
      `<svg class="ed-chart-svg" viewBox="0 0 200 22" preserveAspectRatio="none" aria-hidden="true">` +
      `<rect class="ed-svg-bg" x="0" y="2" width="200" height="8" rx="3"/>` +
      `<rect class="ed-svg-ref" x="0" y="2" width="${rw}" height="8" rx="3"/>` +
      `<rect class="ed-svg-bg" x="0" y="12" width="200" height="8" rx="3"/>` +
      `<rect class="ed-svg-cur" x="0" y="12" width="${cw}" height="8" rx="3"/></svg>` +
      `<span class="ed-chart-vals"><span class="ref-v">${rv}${unit}</span> → <b>${cv}${unit}</b></span>` +
      `<span class="ed-delta ${tone}">${dTxt}</span></div>`
    );
  }).join('');
  return (
    `<div class="ed-chart-box"><div class="ed-chart-head"><h4>📊 Mapa Comparativo · Dias &amp; Pessoas</h4>` +
    `<div class="ed-chart-legend"><span><i class="ed-leg-dot ed-leg-ref"></i>${esc(reference.name)}</span>` +
    `<span><i class="ed-leg-dot ed-leg-cur"></i>${esc(current.name)}</span></div></div>` +
    `<div class="ed-chart-rows">${rows}</div></div>`
  );
}

function renderRubricsHtml(current, reference, { esc, euro }) {
  const names = [
    ...new Set([...(current.rubrics || []), ...(reference.rubrics || [])].map((r) => r.rubrica)),
  ];
  if (!names.length) return '';
  return (
    `<h4 class="ed-subhead">Valores por rubrica</h4>` +
    names
      .map((name) => {
        const rows = [reference, current]
          .map((item) => {
            const isCur = item.fairId === current.fairId;
            const label = isCur ? 'Atual' : 'Referência';
            const cls = isCur ? 'ed-td-cur' : 'ed-td-ref';
            const row = (item.rubrics || []).find((r) => r.rubrica === name) || {};
            const cells = RUBRIC_COLS.map(([key]) => `<td class="${cls}">${euro(row[key] ?? 0)}</td>`).join(
              '',
            );
            return `<tr><th scope="row" class="${cls}">${label}</th>${cells}</tr>`;
          })
          .join('');
        const heads = RUBRIC_COLS.map(([, label]) => `<th>${label}</th>`).join('');
        return (
          `<details class="ed-rubric"><summary>${esc(name)}</summary>` +
          `<div class="ed-table-wrap"><table class="ed-table"><thead><tr><th>Edição</th>${heads}</tr></thead>` +
          `<tbody>${rows}</tbody></table></div></details>`
        );
      })
      .join('')
  );
}

function renderCompareHtml(state, helpers) {
  const { esc, euro, fmtDate } = helpers;
  const { fairId, report, referenceId, detailsOpen, detailsState, candidates, writable, error, busy } = state;
  const editions = report?.editions || [];
  const current = editions.find((item) => String(item.fairId) === String(fairId));
  const alternatives = editions.filter((item) => String(item.fairId) !== String(fairId));
  const reference = editions.find((item) => String(item.fairId) === String(referenceId));

  const errHtml = error ? `<p class="ed-error" role="alert">${esc(error)}</p>` : '';
  const emptyMsg =
    report && !reference ? '<p class="ed-muted">Esta feira ainda não tem outra edição associada.</p>' : '';

  const unlinkBtn =
    writable && reference
      ? `<button type="button" class="btn danger" id="edUnlinkBtn" ${
          busy ? 'disabled' : ''
        } title="Remover associação entre estas edições">Desassociar edição</button>`
      : '';

  const selectHtml = alternatives.length
    ? `<div class="ed-ref-bar"><label class="ed-field"><span>Edição de referência</span>` +
      `<select id="edRefSelect">${alternatives
        .map(
          (item) =>
            `<option value="${esc(item.fairId)}" ${String(item.fairId) === String(referenceId) ? 'selected' : ''}>` +
            `${esc(item.name)} · ${fmtDate(item.date)}</option>`,
        )
        .join('')}</select></label>${unlinkBtn}</div>`
    : '';

  let compareHtml = '';
  if (current && reference) {
    const cards = [
      { item: reference, cls: 'ed-card-ref', badgeCls: 'ed-badge-ref', role: 'Referência' },
      { item: current, cls: 'ed-card-cur', badgeCls: 'ed-badge-cur', role: 'Edição Atual' },
    ]
      .map(
        ({ item, cls, badgeCls, role }) =>
          `<div class="ed-card ${cls}"><span class="ed-badge-role ${badgeCls}">${role}</span>` +
          `<strong>${esc(item.name)}</strong>` +
          `<small>${fmtDate(item.date)} · ${esc(sourceLabel(item, fmtDate))}</small></div>`,
      )
      .join('');
    const rows = METRICS.map(([key, label, isMoney, kind]) => {
      const fmt = isMoney ? euro : (n) => String(Number(n) || 0);
      const delta = Number(current[key] || 0) - Number(reference[key] || 0);
      const deltaTxt = `${delta > 0 ? '+' : ''}${fmt(delta)}`;
      const tone = deltaTone(delta, kind);
      return (
        `<tr><th scope="row">${label}</th><td class="ed-td-ref">${fmt(reference[key])}</td>` +
        `<td class="ed-td-cur">${fmt(current[key])}</td>` +
        `<td><span class="ed-delta ${tone}">${deltaTxt}</span></td></tr>`
      );
    }).join('');
    compareHtml =
      `<div class="ed-cards">${cards}</div>` +
      `<div class="ed-table-wrap"><table class="ed-table"><thead><tr><th>Indicador</th>` +
      `<th class="ed-th-ref">Referência</th><th class="ed-th-cur">Atual</th>` +
      `<th>Diferença</th></tr></thead><tbody>${rows}</tbody></table></div>` +
      renderScheduleChartHtml(current, reference, esc) +
      `<div class="ed-actions">` +
      `<button type="button" class="btn" id="edDownloadBudgetXlsx" ${busy ? 'disabled' : ''}>Base para orçamento (.xlsx)</button>` +
      `<button type="button" class="btn" id="edToggleBudgetRef" aria-expanded="${detailsOpen ? 'true' : 'false'}">` +
      `${detailsOpen ? 'Ocultar dados da edição' : 'Ver dados da edição'}</button>` +
      `<button type="button" class="btn" id="editionCompareCsv">Exportar CSV</button></div>` +
      `${detailsOpen ? `<div id="edDetailsHost">${renderDetailsHtml(detailsState, helpers)}</div>` : ''}` +
      `${renderRubricsHtml(current, reference, helpers)}`;
  }

  const linkHtml =
    report && writable && candidates.length
      ? `<form id="edLinkForm" class="ed-link-form"><label class="ed-field"><span>Associar edição anterior</span>` +
        `<select id="edLinkSelect"><option value="">Escolher feira</option>${candidates
          .map(
            (item) =>
              `<option value="${esc(item.id)}">${esc(item.name)} · ${fmtDate(item.eventStart || item.buildStart)}</option>`,
          )
          .join('')}</select></label>` +
        `<button type="submit" class="btn" id="edLinkSubmit" ${busy ? 'disabled' : ''}>Associar edição</button></form>`
      : '';

  return errHtml + emptyMsg + selectHtml + compareHtml + linkHtml;
}

export async function openEditionComparisonModal(fairId, ctx) {
  const { $, api, records, esc, euro, fmtDate, toast, modal, downloadText, csvCell } = ctx;
  const writable = ctx.canEdit ?? ctx.getUser?.()?.role !== 'viewer';
  const helpers = { esc, euro, fmtDate };
  const detailsCache = new Map();

  const state = {
    fairId: String(fairId),
    report: null,
    fairs: [],
    referenceId: '',
    detailsOpen: false,
    detailsState: { data: null, error: '' },
    candidates: [],
    writable,
    error: '',
    busy: false,
  };

  modal(
    `<div class="modal-head"><div><h3>Comparar edições</h3><small id="edModalSub">A carregar…</small></div>` +
      `<button class="btn" data-close>Fechar</button></div><div id="edCompareBody" class="ed-wrap">` +
      `<p class="ed-muted" role="status">A carregar edições…</p></div>`,
  );

  const clearDirty = () => {
    const box = $('#modalContainer');
    if (box) delete box.dataset.dirty;
  };

  const computeCandidates = () => {
    const fair = state.fairs.find((item) => String(item.id) === state.fairId);
    const current = state.report?.editions.find((item) => String(item.fairId) === state.fairId);
    const alternatives = state.report?.editions.filter((item) => String(item.fairId) !== state.fairId) || [];
    const currentDate = fair?.eventStart || fair?.buildStart || current?.date || '';
    state.candidates = state.fairs.filter((item) => {
      const date = item.eventStart || item.buildStart || '';
      return (
        String(item.id) !== state.fairId &&
        !alternatives.some((other) => String(other.fairId) === String(item.id)) &&
        (!currentDate || !date || date < currentDate)
      );
    });
    const sub = $('#edModalSub');
    if (sub) sub.textContent = fair?.name || current?.name || 'Feira';
  };

  const loadDetails = async (refId) => {
    if (!refId || !state.detailsOpen) return;
    if (detailsCache.has(refId)) {
      state.detailsState = { data: detailsCache.get(refId), error: '' };
      paint();
      return;
    }
    state.detailsState = { data: null, error: '' };
    paint();
    try {
      const params = new URLSearchParams({ fairId: state.fairId, referenceId: refId });
      const data = await api('/editions/budget?' + params);
      detailsCache.set(refId, data);
      if (state.referenceId === refId && state.detailsOpen) {
        state.detailsState = { data, error: '' };
        paint();
      }
    } catch (err) {
      if (state.referenceId === refId && state.detailsOpen) {
        state.detailsState = { data: null, error: err.message };
        paint();
      }
    }
  };

  const reloadComparison = async (preferredRefId = '') => {
    const [report, fairs] = await Promise.all([
      api('/editions/compare?fairId=' + encodeURIComponent(state.fairId)),
      records('fair', { archived: 'all' }),
    ]);
    state.report = report;
    state.fairs = fairs;
    const alts = report.editions.filter((item) => String(item.fairId) !== state.fairId);
    state.referenceId =
      (preferredRefId && alts.some((a) => String(a.fairId) === String(preferredRefId))
        ? preferredRefId
        : '') ||
      report.previousFairId ||
      alts[0]?.fairId ||
      '';
    detailsCache.clear();
    computeCandidates();
    clearDirty();
  };

  const downloadBudgetXlsx = async () => {
    if (!state.referenceId || state.busy) return;
    state.busy = true;
    state.error = '';
    paint();
    try {
      const params = new URLSearchParams({ fairId: state.fairId, referenceId: state.referenceId });
      const bearer = authToken(ctx);
      const headers = bearer ? { Authorization: 'Bearer ' + bearer } : {};
      const response = await fetch('/api/editions/budget.xlsx?' + params, { headers });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || 'Falha ao descarregar o Excel.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'base-para-orcamento.xlsx';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Base para orçamento (.xlsx) descarregada.');
    } catch (err) {
      state.error = err.message;
      paint();
    } finally {
      state.busy = false;
      paint();
    }
  };

  const exportCsv = () => {
    const xs = state.report?.editions || [];
    const rows = [
      [
        'Edição',
        'Data',
        'Dias Operação',
        'Equipa',
        'Homens-Dia',
        'Projetos',
        'Orçamento',
        'Gasto',
        'Faturado',
        'Pago',
        'Ocorrências',
      ],
      ...xs.map((x) => [
        x.name,
        x.date,
        x.schedule?.totalDays || 0,
        x.workers,
        x.schedule?.personDays || 0,
        x.projects,
        x.budget,
        x.spent,
        x.invoiced,
        x.paid,
        x.occurrences,
      ]),
    ];
    downloadText(
      'comparacao-edicoes.csv',
      '\ufeff' + rows.map((row) => row.map(csvCell).join(';')).join('\r\n'),
      'text/csv;charset=utf-8',
    );
  };

  function paint() {
    const body = $('#edCompareBody');
    if (!body) return;
    body.innerHTML = renderCompareHtml(state, helpers);
    const refSel = $('#edRefSelect');
    if (refSel) {
      refSel.onchange = () => {
        state.referenceId = refSel.value;
        state.detailsState = { data: null, error: '' };
        clearDirty();
        paint();
        if (state.detailsOpen) loadDetails(state.referenceId);
      };
    }
    const unlinkBtn = $('#edUnlinkBtn');
    if (unlinkBtn) {
      unlinkBtn.onclick = async () => {
        if (!confirm('Remover a associação com esta edição de referência?')) return;
        state.busy = true;
        state.error = '';
        paint();
        try {
          await api('/editions/unlink', {
            method: 'POST',
            json: { fairId: state.fairId, referenceId: state.referenceId },
          });
          state.detailsOpen = false;
          state.detailsState = { data: null, error: '' };
          await reloadComparison('');
          toast('Associação de edição removida.');
        } catch (err) {
          state.error = err.message;
        } finally {
          state.busy = false;
          paint();
        }
      };
    }
    const dlBtn = $('#edDownloadBudgetXlsx');
    if (dlBtn) dlBtn.onclick = downloadBudgetXlsx;
    const toggleBtn = $('#edToggleBudgetRef');
    if (toggleBtn) {
      toggleBtn.onclick = () => {
        state.detailsOpen = !state.detailsOpen;
        paint();
        if (state.detailsOpen) loadDetails(state.referenceId);
      };
    }
    const csvBtn = $('#editionCompareCsv');
    if (csvBtn) csvBtn.onclick = exportCsv;
    const linkForm = $('#edLinkForm');
    if (linkForm) {
      const linkSelect = $('#edLinkSelect');
      const linkSubmit = $('#edLinkSubmit');
      if (linkSubmit && linkSelect) linkSubmit.disabled = state.busy || !linkSelect.value;
      if (linkSelect) {
        linkSelect.onchange = () => {
          if (linkSubmit) linkSubmit.disabled = state.busy || !linkSelect.value;
        };
      }
      linkForm.onsubmit = async (e) => {
        e.preventDefault();
        const previousId = linkSelect?.value || '';
        if (!previousId) return;
        state.busy = true;
        state.error = '';
        paint();
        try {
          await api('/editions/link', { method: 'POST', json: { fairId: state.fairId, previousId } });
          await reloadComparison(previousId);
          toast('Edição anterior associada.');
        } catch (err) {
          state.error = err.message;
        } finally {
          state.busy = false;
          paint();
          if (state.detailsOpen) loadDetails(state.referenceId);
        }
      };
    }
  }

  try {
    await reloadComparison('');
    if (!$('#edCompareBody')) return;
    paint();
  } catch (err) {
    if (!$('#edCompareBody')) return;
    state.error = err.message;
    paint();
  }
}
