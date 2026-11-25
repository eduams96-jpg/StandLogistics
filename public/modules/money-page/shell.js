// Página "💶 Dinheiro" (money): junta o Financeiro e as Compras & Faturas. Desenha o cabeçalho, os 6 KPIs
// (de /api/money/overview; não reagem aos filtros), os separadores (padrão WAI-ARIA) e o anfitrião onde
// finance-ui (fairs, budget, cost) e procurement-ui (rfq, inv, history) desenham o separador ativo.
import { MONEY_TABS } from './routes.js';
import { tabFromKey } from '../tab-keyboard.js';
import { renderProcurementExtras } from './extras.js';

const LABELS = {
  fairs: 'Por feira',
  budget: 'Orçamentos',
  cost: 'Custos',
  rfq: 'Pedidos & Propostas',
  inv: 'Faturas',
  history: 'Histórico de preços',
};
const FIN_TABS = ['fairs', 'budget', 'cost'];

export function moneyKpisHtml(t = {}, euro) {
  const kpi = (id, label, v, tone, cls = '') =>
    `<div class="kpi money-kpi money-kpi-${tone}"><span>${label}</span><b id="${id}"${cls ? ` class="${cls}"` : ''}>${euro(v)}</b></div>`;
  return (
    '<div class="kpis money-kpis">' +
    kpi('moneyKpiBudget', 'Orçamento', t.orcamentado, 'budget') +
    kpi('moneyKpiCommitted', 'Comprometido', t.comprometido, 'committed') +
    kpi('moneyKpiInvoiced', 'Faturado', t.faturado, 'invoiced') +
    kpi('moneyKpiPaid', 'Pago', t.pago, 'paid') +
    kpi('moneyKpiDue', 'Por pagar', t.porPagar, 'due') +
    kpi('moneyKpiBalance', 'Saldo', t.saldo, 'balance', Number(t.saldo) < 0 ? 'bad' : 'good') +
    '</div>'
  );
}

function moneyFlowHtml(t = {}) {
  const bud = Number(t.orcamentado) || 0;
  const com = Number(t.comprometido) || 0;
  const inv = Number(t.faturado) || 0;
  const paid = Number(t.pago) || 0;
  const execPct = bud > 0 ? Math.round((com / bud) * 100) : com > 0 ? 100 : 0;
  const paidPct = inv > 0 ? Math.round((paid / inv) * 100) : 0;
  const execTone = execPct > 100 ? 'over' : execPct > 85 ? 'warn' : 'ok';
  return (
    '<div class="money-flow-strip">' +
    '<div class="money-flow-item">' +
    `<div class="money-flow-top"><span>Execução Orçamental (Comprometido / Orçamento)</span><b class="${execTone}">${
      bud > 0 ? execPct + '%' : 'Sem orçamento'
    }</b></div>` +
    `<progress class="money-flow-meter ${execTone}" max="100" value="${Math.min(100, Math.max(0, execPct))}"></progress>` +
    '</div>' +
    '<div class="money-flow-item">' +
    `<div class="money-flow-top"><span>Liquidação de Faturas (Pago / Faturado)</span><b>${
      inv > 0 ? paidPct + '%' : '0%'
    }</b></div>` +
    `<progress class="money-flow-meter paid" max="100" value="${Math.min(100, Math.max(0, paidPct))}"></progress>` +
    '</div>' +
    '</div>'
  );
}

export function moneyTabsHtml(active) {
  const tabs = MONEY_TABS.map(
    (t) =>
      `<button type="button" role="tab" id="moneyTab-${t}" data-money-tab="${t}" aria-controls="moneyTabHost" ` +
      `aria-selected="${t === active}" tabindex="${t === active ? 0 : -1}"${t === active ? ' class="active"' : ''}>` +
      `${LABELS[t]}</button>`,
  );
  return `<div class="proc-tabs money-tabs" role="tablist" aria-label="Separadores do Dinheiro">${tabs.join('')}</div>`;
}

function headHtml(canEdit) {
  const primaryAdd = canEdit ? '<button class="btn primary" id="newCost">+ Custo</button>' : '';
  const strip = canEdit
    ? '<div class="money-actions-strip"><span>Atalhos de criação:</span>' +
      '<button class="btn compact" id="newBudget">+ Orçamento</button>' +
      '<button class="btn compact" id="newRfq">+ Pedido</button>' +
      '<button class="btn compact" id="newInvoice">+ Fatura</button></div>'
    : '';
  return (
    '<div class="page-head"><div><h3>Dinheiro</h3><p>Orçamento → Adjudicado → Gasto → Faturado → Pago, por feira.</p></div>' +
    '<div class="actions"><button class="btn" id="finCompareFairsBtn" title="Comparar Orçamento e Custos entre Feiras ' +
    `por rubrica">📊 Comparar Feiras & Rubricas</button>${primaryAdd}</div></div>${strip}`
  );
}

// Limpezas dos separadores: o separador novo corre as do anterior (em vez de se acumularem na página) e a página
// regista uma só limpeza no seu âmbito, para o caso de sair com um separador aberto.
export function tabCleanups(page) {
  let list = [];
  const run = () => {
    const todo = list;
    list = [];
    for (const fn of todo) fn();
  };
  page?.onCleanup?.(run);
  return { add: (fn) => list.push(fn), run };
}

export function createMoneyPage(ctx) {
  const { $, $$, api, records, euro, esc, uiFilter, setUiFilter, toast, modal, supplierProfile, getUser } =
    ctx;
  const { financePage, procurementPage } = ctx;
  let scope = null;
  let seq = 0;
  let cleanups = tabCleanups(null);

  function paintTabs(tab, focus) {
    for (const b of $$('[data-money-tab]')) {
      const on = b.dataset.moneyTab === tab;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      b.classList.toggle('active', on);
      if (on && focus) b.focus();
    }
  }

  async function showTab(tab, focus = false) {
    if (!MONEY_TABS.includes(tab)) tab = 'fairs';
    setUiFilter('moneyTab', tab);
    paintTabs(tab, focus);
    const host = $('#moneyTabHost');
    if (!host) return;
    host.setAttribute('aria-labelledby', `moneyTab-${tab}`);
    const mine = ++seq;
    cleanups.run();
    const page = scope;
    const sub = {
      active: () => mine === seq && (!page || page.active()),
      signal: page?.signal,
      onCleanup: (fn) => cleanups.add(fn),
    };
    host.setAttribute('aria-busy', 'true');
    try {
      await renderTab(tab, host, sub);
    } finally {
      if (mine === seq) host.setAttribute('aria-busy', 'false');
    }
  }

  async function renderTab(tab, host, sub) {
    const fin = FIN_TABS.includes(tab);
    const ui = await (fin ? financePage() : procurementPage());
    if (!sub.active()) return;
    const opts = { host, tab, onTab: (t) => openTab(t) };
    await (fin ? ui.renderFinance(sub, opts) : ui.renderProcurement(sub, opts));
    if (tab !== 'fairs' || !sub.active()) return;
    const extras = document.createElement('div');
    extras.id = 'moneyExtras';
    extras.className = 'money-extras';
    host.append(extras);
    try {
      await renderProcurementExtras(extras, {
        api,
        esc,
        euro,
        supplierProfile,
        signal: sub.signal,
        active: sub.active,
      });
    } catch (e) {
      if (e?.name === 'AbortError') throw e;
      console.warn('Extras do Dinheiro indisponíveis', e);
      extras.replaceChildren();
    }
  }

  function openTab(tab, focus = false) {
    return showTab(tab, focus).catch((e) => {
      if (e?.name !== 'AbortError') toast('Não foi possível abrir o separador');
    });
  }

  function bindTabs() {
    const list = $('.money-tabs');
    list.onclick = (e) => {
      const b = e.target.closest('[data-money-tab]');
      if (b && b.getAttribute('aria-selected') !== 'true') openTab(b.dataset.moneyTab);
    };
    list.onkeydown = (e) => {
      const tab = tabFromKey(e, MONEY_TABS, 'data-money-tab');
      if (tab) openTab(tab, true);
    };
  }

  function bindHead() {
    const on = (id, fn) => {
      const b = $('#' + id);
      if (b)
        b.onclick = () =>
          Promise.resolve()
            .then(fn)
            .catch((e) => {
              if (e?.name !== 'AbortError') toast('Não foi possível abrir. Tenta outra vez.');
            });
    };
    on('finCompareFairsBtn', async () => {
      const [ws, invoices, m] = await Promise.all([
        api('/ui/workspace/finance'),
        records('invoice'),
        import('../money/export.js'),
      ]);
      const { fairs = [], budgets = [], costs = [] } = ws;
      m.openFairsCostComparisonModal({ fairs, budgets, costs, invoices, esc, euro, modal, toast });
    });
    on('newBudget', async () => (await financePage()).editBudget(''));
    on('newCost', async () => (await financePage()).editCost(''));
    const proc = async (fn) => {
      const [ui, ws] = await Promise.all([procurementPage(), api('/procurement/workspace')]);
      fn(ui, ws);
    };
    on('newRfq', () => proc((ui, w) => ui.editRfq('', w.fairs || [], w.projects || [], w.suppliers || [])));
    on('newInvoice', () =>
      proc((ui, w) => ui.editInvoice('', w.costs || [], w.fairs || [], w.suppliers || [])),
    );
  }

  async function renderMoney(s = null) {
    scope = s;
    cleanups = tabCleanups(s);
    const { totals = {} } = await api('/money/overview', s?.signal ? { signal: s.signal } : {});
    if (s && !s.active()) return;
    const tab = MONEY_TABS.includes(uiFilter('moneyTab', 'fairs')) ? uiFilter('moneyTab', 'fairs') : 'fairs';
    const view = $('#view');
    view.innerHTML =
      headHtml(getUser()?.role !== 'viewer') +
      moneyKpisHtml(totals, euro) +
      moneyFlowHtml(totals) +
      moneyTabsHtml(tab) +
      '<div id="moneyTabHost" class="money-tab-host" role="tabpanel"></div>';
    // A casca já está desenhada: o "a carregar" do go() (aos 220 ms, com #view ocupado) não a pode apagar.
    // Quem fica ocupado até o separador chegar é o #moneyTabHost.
    view.setAttribute('aria-busy', 'false');
    bindHead();
    bindTabs();
    await showTab(tab);
  }

  return {
    renderMoney,
    dispose() {
      scope = null;
      seq++;
      cleanups.run();
    },
  };
}
