// Financeiro › "Por feira": uma linha por feira com os totais de fairMoney (os mesmos da ficha).
// Só o filtro de feira conta (estado/pesquisa não mexem nos totais). "Sem feira" fica com a soma simples.
import { fairMoney } from './fair-money.js';

const num = (v) => Number(v) || 0;
const live = (x) => !x.archived;
const keyOf = (x) => String(x.fairId ?? '');

function group(list) {
  const m = new Map();
  for (const x of list.filter(live)) {
    const k = keyOf(x);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return m;
}

// Execução = comprometido / orçamento, em %; sem orçamento: 100% se já há gasto, senão 0 (não divide por zero).
const pctOf = (used, budget) => (budget > 0 ? Math.round((used / budget) * 100) : used > 0 ? 100 : 0);

export function financeFairRows({ fairs = [], budgets = [], costs = [], invoices = [], fairId = '' } = {}) {
  const fm = new Map(fairs.map((f) => [String(f.id), f]));
  const bs = group(budgets);
  const cs = group(costs);
  const is = group(invoices);
  // Feiras com orçamento, custos ou só faturas (as faturas sem feira não criam a linha "Sem feira").
  const invFairs = [...is.keys()].filter(Boolean);
  const ids = [...new Set([...bs.keys(), ...cs.keys(), ...invFairs])].filter(
    (k) => !fairId || k === String(fairId),
  );
  const rows = ids.map((id) => {
    const fair = fm.get(id);
    const base = { id, name: fair?.name || 'Sem feira', date: fair?.buildStart || fair?.eventStart || '' };
    const b = bs.get(id) || [];
    const c = cs.get(id) || [];
    let t;
    if (id) {
      // Faturas: só as do fairId desta feira, como a ficha (o workspace só carrega essas), §10.3.
      t = fairMoney({ fair: fair || { id }, budget: b, cost: c, invoice: is.get(id) || [] }).totais;
    } else {
      const sum = (list) => list.reduce((n, x) => n + num(x.amount), 0);
      const adjudicado = sum(c.filter((x) => x.costStage === 'Adjudicado'));
      const gasto = sum(c.filter((x) => x.costStage !== 'Adjudicado'));
      const orcamentado = sum(b);
      t = {
        orcamentado,
        adjudicado,
        gasto,
        comprometido: adjudicado + gasto,
        faturado: 0,
        pago: 0,
        saldo: orcamentado - adjudicado - gasto,
      };
    }
    const { orcamentado, adjudicado, gasto, comprometido, faturado, pago, saldo } = t;
    return {
      ...base,
      orcamentado,
      adjudicado,
      gasto,
      comprometido,
      faturado,
      pago,
      saldo,
      pct: pctOf(comprometido, orcamentado),
    };
  });
  return rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

export function financeFairsHtml(rows, { esc, euro, fmtDate, fairId = '' }) {
  if (!rows.length)
    return `<div class="empty helpful">Sem orçamentos nem custos${fairId ? ' para a feira escolhida' : ''}.</div>`;
  const tr = (r) => {
    // Gastar sem orçamento conta como estouro (vermelho), como antes.
    const over = r.pct > 100 || (!r.orcamentado && r.comprometido > 0);
    const bar = over ? 'over' : r.pct > 85 ? 'warn' : '';
    const date = r.date ? `<small>${fmtDate(String(r.date).slice(0, 10))}</small>` : '';
    return (
      `<tr data-fin-fair-row="${esc(r.id)}" data-fin-committed="${r.comprometido}"><td><b>${esc(r.name)}</b>${date}</td>` +
      `<td>${euro(r.orcamentado)}</td><td>${euro(r.adjudicado)}</td><td>${euro(r.gasto)}</td>` +
      `<td data-fin-invoiced>${euro(r.faturado)}</td><td data-fin-paid>${euro(r.pago)}</td>` +
      `<td class="${r.saldo < 0 ? 'bad' : 'good'}"><b data-fin-saldo>${euro(r.saldo)}</b></td>` +
      `<td><div class="fin-bar ${bar}"><i style="width:${Math.min(100, r.pct)}%"></i></div>` +
      `<small>${r.pct}%${r.orcamentado ? '' : ' · sem orçamento'}</small></td></tr>`
    );
  };
  return (
    '<table class="fin-fair-table"><thead><tr><th>Feira</th><th>Orçamento</th><th>Adjudicado</th><th>Gasto</th>' +
    `<th>Faturado</th><th>Pago</th><th>Saldo</th><th>Execução</th></tr></thead><tbody>${rows.map(tr).join('')}</tbody></table>` +
    '<p class="fin-hint">Clica numa feira para ver os custos dela.</p>'
  );
}

/** "Por feira" já montado: linhas de financeFairRows + HTML (a mensagem vazia sabe se há feira escolhida). */
export function financeFairsOverviewHtml(q, fmt) {
  return financeFairsHtml(financeFairRows(q), { ...fmt, fairId: q.fairId });
}
