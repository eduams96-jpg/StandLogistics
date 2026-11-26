import { __pl } from './fair-page/pl.js';
import {
  ctrlSummary as summary,
  ctrlDateOf as dateOf,
  ctrlMoney as money,
  ctrlOverdue as overdue,
  renderMainTableHtml,
  openControlWallPrint,
  buildControlWallPage,
} from './control-workbook-views.js';

const TABS = {
  agenda: { icon: '📋', label: 'Agenda Logística' },
  payments: { icon: '💳', label: 'Pagamentos Pendentes' },
  quotes: { icon: '🚛', label: 'Transportes' },
};
const KINDS = ['Passageiro', 'Camião', 'Carrinha'];
// Pagamentos inseridos à mão (ou importados do Excel) — os da app têm id «inv:…» ou «cost:…».
const isManualPayment = (row) => !/^(inv|cost):/.test(String(row?.id || ''));

function localToday() {
  return new Intl.DateTimeFormat('sv-SE').format(new Date());
}

function printDatePt() {
  return new Date().toLocaleDateString('pt-PT');
}

export function createControlWorkbookPage(ctx) {
  const {
    $,
    $$,
    api,
    esc,
    euro,
    fmtDate,
    toast,
    downloadText,
    csvCell,
    getUser,
    modal,
    closeModal,
    records,
  } = ctx;
  const state = {
    appPayments: false,
    active: 'agenda',
    data: null,
    busy: false,
    error: '',
    notice: '',
    filter: '',
    fair: '',
    onlyPending: false,
    kind: '',
    importanceOf: null,
  };
  // Cores e totais de vencimento (módulo do Hoje) carregam a pedido, fora do arranque.
  import('./today-importance.js')
    .then((m) => {
      state.importanceOf = m.importanceOf;
      if (state.data && state.active === 'payments' && $('#controlTableHost')) paintTableOnly();
    })
    .catch(() => {});

  function fairNames() {
    const list = state.data?.[state.active] || [];
    return [...new Set(list.map((r) => r.fairName).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
  }

  function filteredRows() {
    const q = state.filter.toLowerCase();
    return (state.data?.[state.active] || [])
      .filter(
        (row) =>
          !row.hidden &&
          (!state.fair || row.fairName === state.fair) &&
          (state.active !== 'agenda' || !state.kind || row.kind === state.kind) &&
          (!state.onlyPending || state.active !== 'payments' || row.status === 'Pendente') &&
          (state.active !== 'payments' || state.appPayments || isManualPayment(row)) &&
          [
            row.fairName,
            summary(row),
            row.route,
            row.notes,
            row.agency,
            row.hotel,
            row.plate,
            row.driver,
            row.flightNumber,
            row.loadPlace,
            row.unloadPlace,
          ]
            .join(' ')
            .toLowerCase()
            .includes(q),
      )
      .sort((a, b) => dateOf(a).localeCompare(dateOf(b)) || summary(a).localeCompare(summary(b)));
  }

  const wallOpts = (rows) => ({
    state,
    rows,
    tabLabel: TABS[state.active]?.label || '',
    todayIso: localToday(),
    printedAt: printDatePt(),
    esc,
    euro,
    fmtDate,
    toast,
  });
  const openWallPrint = (rows) => openControlWallPrint(wallOpts(rows));

  // Desktop: grava o mapa em PDF vetorial (printToPDF) sem passar pela caixa de impressão.
  async function saveWallPdf(rows) {
    const opts = wallOpts(rows);
    const name = `${opts.tabLabel} ${opts.printedAt.replace(/\//g, '-')}.pdf`;
    const btn = $('#controlSavePdfBtn');
    if (btn) btn.disabled = true;
    try {
      const res = await window.standDesktop.savePdf(buildControlWallPage(opts), name);
      if (res?.ok) toast('PDF guardado.');
    } catch (err) {
      const msg = String(err?.message || err).replace(
        /^Error invoking remote method '[^']*': (Error: )?/,
        '',
      );
      toast(`Não foi possível guardar o PDF: ${msg}`);
    } finally {
      const again = $('#controlSavePdfBtn');
      if (again) again.disabled = !rows.length;
    }
  }

  function exportCsv(rows) {
    let table;
    if (state.active === 'agenda') {
      table = [
        [
          'Data',
          'Horário (Partida → Chegada)',
          'Feira',
          'Tipo',
          'Operação / Voo',
          'Passageiro / Transportadora',
          'Matrícula / Motorista',
          'Rota / Carga → Descarga',
          'Bagagem',
          'Hotel / Check-in',
          'Agência / Companhia',
          'Notas',
        ],
        ...rows.map((r) => [
          r.eventDate || '',
          r.time || '',
          r.fairName || '',
          r.kind || '',
          r.operation || r.subType || '',
          summary(r),
          [r.plate, r.driver, r.flightNumber].filter(Boolean).join(' · '),
          r.route || '',
          r.luggage || '',
          [r.hotel, r.checkInDate].filter(Boolean).join(' · '),
          r.agency || '',
          r.notes || '',
        ]),
      ];
    } else if (state.active === 'payments') {
      table = [
        ['Feira', 'Serviço', 'Valor', 'Data Limite', 'Dados Pagamento', 'Observações', 'Estado'],
        ...rows.map((r) => [
          r.fairName || '',
          summary(r),
          r.amount ?? '',
          r.dueDate || '',
          r.paymentDetails || '',
          r.notes || '',
          r.status || 'Por confirmar',
        ]),
      ];
    } else {
      table = [
        ['Ano', 'Feira', 'Transportadora', 'Pernas', 'Rota', 'Valor', 'Estado'],
        ...rows.map((r) => [
          r.year || '',
          r.fairName || '',
          r.supplier || '',
          r.legsLabel || '',
          r.route || '',
          r.amount ?? money(r, euro),
          r.status || '',
        ]),
      ];
    }
    downloadText(
      `controlo-${state.active}.csv`,
      '\ufeff' + table.map((row) => row.map(csvCell).join(';')).join('\r\n'),
      'text/csv;charset=utf-8',
    );
    toast('CSV exportado.');
  }

  async function copyAgencies(rows) {
    const agencies = new Map();
    for (const row of rows.filter((item) => item.kind === 'Passageiro')) {
      const key = row.agency || 'Agência / Companhia';
      if (!agencies.has(key)) agencies.set(key, []);
      agencies
        .get(key)
        .push(
          [
            row.subject,
            row.fairName,
            fmtDate(row.eventDate),
            row.flightNumber,
            row.time,
            row.route,
            row.luggage,
          ]
            .filter(Boolean)
            .join(' · '),
        );
    }
    const text = [...agencies].map(([key, lines]) => [key, ...lines].join('\n')).join('\n\n');
    await navigator.clipboard.writeText(text);
    state.notice = 'Lista de passageiros copiada por agência/companhia.';
    toast(state.notice);
    paint();
  }

  function paint() {
    const view = $('#view');
    if (!view) return;
    const canEdit = getUser?.()?.role !== 'viewer';
    const today = localToday();
    const rows = filteredRows();
    const overdueCount = state.active === 'payments' ? rows.filter((row) => overdue(row, today)).length : 0;

    const counts = {
      agenda: (state.data?.agenda || []).filter((r) => !r.hidden).length,
      payments: (state.data?.payments || []).filter(
        (r) => !r.hidden && (state.appPayments || isManualPayment(r)),
      ).length,
      quotes: (state.data?.quotes || []).filter((r) => !r.hidden).length,
    };

    const tabsHtml = Object.entries(TABS)
      .map(
        ([key, meta]) =>
          `<button type="button" class="ctrl-tab-btn ${state.active === key ? 'active' : ''}" ` +
          `data-ctrl-tab="${esc(key)}" aria-pressed="${state.active === key}">` +
          `<span>${meta.icon} ${esc(meta.label)}</span><b>${counts[key] || 0}</b></button>`,
      )
      .join('');

    const kindFilter =
      state.active === 'agenda'
        ? `<select id="controlKind" aria-label="Filtrar tipo"><option value="">Todos os movimentos</option>${KINDS.map(
            (v) => `<option value="${esc(v)}" ${state.kind === v ? 'selected' : ''}>${esc(v)}</option>`,
          ).join('')}</select>` +
          `<button type="button" class="btn" id="controlCopyAgencies" ${
            state.busy || !rows.some((r) => r.kind === 'Passageiro') ? 'disabled' : ''
          }>📋 Copiar p/ agências</button>`
        : '';

    const pendingCheck =
      state.active === 'payments'
        ? `<label class="ctrl-check"><input type="checkbox" id="controlOnlyPending" ${
            state.onlyPending ? 'checked' : ''
          }> Só pendentes</label>` +
          `<label class="ctrl-check" title="Faturas e adjudicações registadas nas Feiras"><input type="checkbox" id="controlAppPayments" aria-describedby="controlAppPaymentsHelp" ${
            state.appPayments ? 'checked' : ''
          }> Mostrar também faturas e adjudicações da app</label>`
        : '';

    const emptyHtml =
      state.data && !rows.length
        ? `<div class="card empty helpful"><b>Sem registos visíveis para estes filtros.</b>` +
          `<p>${
            state.active === 'agenda'
              ? 'Os voos, alugueres de viatura, cargas/descargas de camiões e carrinhas registados nas Feiras aparecem automaticamente aqui.'
              : state.active === 'payments'
                ? 'Usa «+ Pagamento» para registar um pagamento pendente (Feira, Serviço, Valor, Data limite, Dados de pagamento e Observações).'
                : 'As cotações de frete e camiões adjudicados aparecem automaticamente comparados por Feira e Transportadora.'
          }</p></div>`
        : '';

    const printedAt = printDatePt();
    const fairsList = fairNames();
    const fairFilterHtml = `<select id="controlFair" aria-label="Filtrar Feira"><option value="">Todas as Feiras</option>${fairsList
      .map((fn) => `<option value="${esc(fn)}" ${state.fair === fn ? 'selected' : ''}>${esc(fn)}</option>`)
      .join('')}</select>`;

    view.innerHTML =
      `<div class="page-head ctrl-page-head"><div><h3>📋 Controlo de feiras</h3>` +
      `<p>Mapas automáticos de viagens, cargas/descargas de camiões, pagamentos e fretes prontos para afixar.</p></div>` +
      `<div class="actions">` +
      (state.active === 'payments' && canEdit
        ? `<button type="button" class="btn primary" id="controlNewPayment">+ Pagamento</button>`
        : '') +
      `<button type="button" class="btn ${state.active === 'payments' && canEdit ? '' : 'primary'}" id="controlPrintBtn" ${!rows.length ? 'disabled' : ''}>🖨️ Imprimir Mapa</button>` +
      (window.standDesktop?.savePdf
        ? `<button type="button" class="btn" id="controlSavePdfBtn" ${!rows.length ? 'disabled' : ''}>📄 Guardar PDF</button>`
        : '') +
      `<button type="button" class="btn" id="controlExportCsv" ${!rows.length ? 'disabled' : ''}>Exportar CSV</button>` +
      `</div></div>` +
      `${state.error ? `<div class="issue error" role="alert">${esc(state.error)}</div>` : ''}` +
      `${state.notice ? `<div class="ctrl-notice" role="status">${esc(state.notice)}</div>` : ''}` +
      `<div class="ctrl-unified-bar">` +
      `<div class="ctrl-tabs-inline" role="tablist" aria-label="Vistas de controlo">${tabsHtml}</div>` +
      `<div class="ctrl-filters-inline">` +
      `<input type="search" id="controlFilter" placeholder="Pesquisar feira, pessoa, matrícula, voo, rota..." aria-label="Pesquisar registos" value="${esc(state.filter)}">` +
      `${fairFilterHtml}${kindFilter}${pendingCheck}` +
      `<button type="button" class="btn" id="controlClear">Limpar</button>` +
      `<span class="ctrl-count">${__pl(rows.length, 'registo', 'registos')}</span>` +
      `${state.active === 'payments' && overdueCount ? `<strong class="ctrl-overdue-count">${__pl(overdueCount, 'vencido', 'vencidos')}</strong>` : ''}` +
      `</div></div>` +
      (state.active === 'payments'
        ? `<p class="ctrl-help" id="controlAppPaymentsHelp">Junta à lista os pagamentos que a app já conhece (faturas por pagar e adjudicações sem fatura), além dos que escreves à mão.</p>`
        : '') +
      `<div id="controlTableHost">${renderMainTableHtml(state, rows, today, { esc, euro, fmtDate, canEdit })}${emptyHtml}</div>` +
      `<footer class="ctrl-print-footer"><span>📋 Stand Logistics · Mapa de Controlo (${esc(
        TABS[state.active]?.label || '',
      )})</span><span>Impresso em <b>${printedAt}</b></span></footer>`;

    bindEvents(rows);
  }

  function paintTableOnly() {
    const host = $('#controlTableHost');
    if (!host) return paint();
    const canEdit = getUser?.()?.role !== 'viewer';
    const today = localToday();
    const rows = filteredRows();
    const overdueCount = state.active === 'payments' ? rows.filter((row) => overdue(row, today)).length : 0;
    const countEl = $('.ctrl-count');
    if (countEl) countEl.textContent = __pl(rows.length, 'registo', 'registos');
    const overdueEl = $('.ctrl-overdue-count');
    if (overdueEl) overdueEl.textContent = overdueCount ? __pl(overdueCount, 'vencido', 'vencidos') : '';
    const copyBtn = $('#controlCopyAgencies');
    if (copyBtn) copyBtn.disabled = state.busy || !rows.some((r) => r.kind === 'Passageiro');
    const csvBtn = $('#controlExportCsv');
    if (csvBtn) csvBtn.disabled = !rows.length;
    const printBtn = $('#controlPrintBtn');
    if (printBtn) printBtn.disabled = !rows.length;
    const pdfBtn = $('#controlSavePdfBtn');
    if (pdfBtn) pdfBtn.disabled = !rows.length;
    const emptyHtml =
      state.data && !rows.length ? '<div class="card empty">Sem registos para estes filtros.</div>' : '';
    host.innerHTML = `${renderMainTableHtml(state, rows, today, { esc, euro, fmtDate, canEdit })}${emptyHtml}`;
    bindTableEvents();
    if (copyBtn) copyBtn.onclick = () => copyAgencies(rows).catch((e) => setErr(e));
    if (csvBtn) csvBtn.onclick = () => exportCsv(rows);
    if (printBtn) printBtn.onclick = () => openWallPrint(rows);
    if (pdfBtn) pdfBtn.onclick = () => saveWallPdf(rows);
  }

  function setErr(err) {
    state.error = err?.message || String(err);
    paint();
  }

  async function runAction(fn) {
    state.busy = true;
    state.error = '';
    state.notice = '';
    paint();
    try {
      await fn();
    } catch (err) {
      state.error = err.message;
    } finally {
      state.busy = false;
      paint();
    }
  }

  async function openPaymentForm(row = null) {
    const fairs = (await records('fair').catch(() => [])).filter((f) => !f.archived);
    const v = row || { status: 'Pendente' };
    const known = fairs.some((f) => String(f.id) === String(v.fairId || ''));
    const fairOptions =
      `<option value="">Escolher Feira…</option>` +
      fairs
        .map(
          (f) =>
            `<option value="${esc(f.id)}" ${String(f.id) === String(v.fairId || '') ? 'selected' : ''}>${esc(f.name)}</option>`,
        )
        .join('') +
      (!known && v.fairName ? `<option value="" selected>${esc(v.fairName)}</option>` : '');
    modal(
      `<div class="modal-head"><h3>${row ? 'Editar pagamento' : 'Novo pagamento pendente'}</h3>` +
        `<button class="btn" data-close>Fechar</button></div>` +
        `<form id="ctrlPayForm" class="form" autocomplete="off">` +
        `<label>Feira<select id="cpFair">${fairOptions}</select></label>` +
        `<label>Serviço<input id="cpService" value="${esc(v.service || v.subject || '')}" required placeholder="Ex.: Eletricidade do stand"></label>` +
        `<label>Valor (€)<input id="cpAmount" inputmode="decimal" value="${esc(v.amount ?? '')}" placeholder="0,00"></label>` +
        `<label>Data Limite<input id="cpDue" type="date" value="${esc(v.dueDate || '')}"></label>` +
        `<label class="full">Dados Pagamento<textarea id="cpDetails" rows="2" placeholder="IBAN, referência MB, entidade...">${esc(v.paymentDetails || '')}</textarea></label>` +
        `<label class="full">Observações<textarea id="cpNotes" rows="2">${esc(v.notes || '')}</textarea></label>` +
        `<label>Estado<select id="cpStatus">${['Pendente', 'Por confirmar', 'Pago', 'Cancelado']
          .map((s) => `<option ${s === (v.status || 'Pendente') ? 'selected' : ''}>${s}</option>`)
          .join('')}</select></label>` +
        `<div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button>` +
        `<button class="btn primary">Guardar</button></div></form>`,
    );
    const form = $('#ctrlPayForm');
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fairSel = $('#cpFair');
      const json = {
        fairId: fairSel.value,
        fairName: fairSel.value ? '' : row?.fairName || '',
        service: $('#cpService').value,
        amount: $('#cpAmount').value,
        dueDate: $('#cpDue').value,
        paymentDetails: $('#cpDetails').value,
        notes: $('#cpNotes').value,
        status: $('#cpStatus').value,
      };
      if (!json.fairId && !json.fairName) return toast('Escolhe a Feira.');
      try {
        await api('/control/payments' + (row ? '/' + encodeURIComponent(row.id) : ''), {
          method: row ? 'PUT' : 'POST',
          json,
        });
        closeModal();
        state.data = await api('/control');
        toast(row ? 'Pagamento atualizado.' : 'Pagamento registado.');
        paint();
      } catch (err) {
        toast('Erro: ' + (err?.message || err));
      }
    };
  }

  function bindTableEvents() {
    $$('[data-ctrl-pay-edit]').forEach((btn) => {
      btn.onclick = () => {
        const row = (state.data?.payments || []).find((r) => String(r.id) === btn.dataset.ctrlPayEdit);
        if (row) openPaymentForm(row).catch((e) => setErr(e));
      };
    });
    $$('[data-ctrl-pay-del]').forEach((btn) => {
      btn.onclick = () => {
        const row = (state.data?.payments || []).find((r) => String(r.id) === btn.dataset.ctrlPayDel);
        if (!row || !confirm(`Apagar o pagamento «${summary(row)}» (${row.fairName || 'sem feira'})?`))
          return;
        runAction(async () => {
          await api('/control/payments/' + encodeURIComponent(row.id), { method: 'DELETE' });
          state.data = await api('/control');
          toast('Pagamento apagado.');
        });
      };
    });
    $$('[data-ctrl-pay]').forEach((sel) => {
      sel.onchange = () => {
        const payId = sel.dataset.ctrlPay;
        const nextStatus = sel.value;
        const target = (state.data?.payments || []).find((r) => String(r.id) === String(payId));
        if (target) target.status = nextStatus;
        runAction(async () => {
          await api('/control/payments/' + encodeURIComponent(payId), {
            method: 'PATCH',
            json: { status: nextStatus },
          });
          state.data = await api('/control');
          toast('Estado de pagamento atualizado.');
        });
      };
    });
  }

  function bindEvents(rows) {
    $$('[data-ctrl-tab]').forEach((btn) => {
      btn.onclick = () => {
        state.active = btn.dataset.ctrlTab;
        paint();
      };
    });
    const clearBtn = $('#controlClear');
    if (clearBtn) {
      clearBtn.onclick = () => {
        state.filter = '';
        state.fair = '';
        state.onlyPending = false;
        state.appPayments = false;
        state.kind = '';
        paint();
      };
    }
    const fairEl = $('#controlFair');
    if (fairEl) {
      fairEl.onchange = () => {
        state.fair = fairEl.value;
        paintTableOnly();
      };
    }
    const filterEl = $('#controlFilter');
    if (filterEl) {
      filterEl.oninput = () => {
        state.filter = filterEl.value;
        paintTableOnly();
      };
    }
    const newPayBtn = $('#controlNewPayment');
    if (newPayBtn) newPayBtn.onclick = () => openPaymentForm().catch((e) => setErr(e));
    const appPayEl = $('#controlAppPayments');
    if (appPayEl) {
      appPayEl.onchange = () => {
        state.appPayments = appPayEl.checked;
        paint();
      };
    }
    const pendingEl = $('#controlOnlyPending');
    if (pendingEl) {
      pendingEl.onchange = () => {
        state.onlyPending = pendingEl.checked;
        paintTableOnly();
      };
    }
    const kindEl = $('#controlKind');
    if (kindEl) {
      kindEl.onchange = () => {
        state.kind = kindEl.value;
        paintTableOnly();
      };
    }
    const copyBtn = $('#controlCopyAgencies');
    if (copyBtn) copyBtn.onclick = () => copyAgencies(rows).catch((e) => setErr(e));
    const csvBtn = $('#controlExportCsv');
    if (csvBtn) csvBtn.onclick = () => exportCsv(rows);
    const printBtn = $('#controlPrintBtn');
    if (printBtn) printBtn.onclick = () => openWallPrint(rows);
    const pdfBtn = $('#controlSavePdfBtn');
    if (pdfBtn) pdfBtn.onclick = () => saveWallPdf(rows);
    bindTableEvents();
  }

  async function renderControl(scope = null) {
    state.error = '';
    state.notice = '';
    paint();
    try {
      const opt = scope?.signal ? { signal: scope.signal } : {};
      const res = await api('/control', opt);
      if (scope && !scope.active()) return;
      state.data = res;
      paint();
    } catch (err) {
      if (err?.name === 'AbortError' || (scope && !scope.active())) return;
      state.error = err.message;
      paint();
    }
  }

  return { renderControl };
}
