// Totais do dinheiro de todas as feiras: soma os `totais` de cada fairMoney e junta as linhas sem feira
// com soma simples (como o "Sem feira" do Financeiro). Puro (sem DOM, sem fetch): browser e servidor.
const num = (v) => Number(v) || 0;
const cents = (v) => Math.round(num(v) * 100) / 100;
const live = (list) => (list || []).filter((x) => x && !x.archived);
const sum = (list) => list.reduce((s, x) => s + num(x.amount), 0);
const isPaid = (x) => ['Paga', 'Pago'].includes(x.status ?? x.state);

/**
 * @param {object[]} perFair resultados de fairMoney (um por feira)
 * @param {{ budgets?: object[], costs?: object[], invoices?: object[] }} semFeira registos sem fairId
 */
export function moneyTotals(perFair = [], semFeira = {}) {
  const { budgets, costs, invoices } = semFeira || {};
  const b = live(budgets);
  const c = live(costs);
  const i = live(invoices);
  const acc = (k) => (perFair || []).reduce((s, fm) => s + num(fm?.totais?.[k]), 0);
  const orcamentado = acc('orcamentado') + sum(b);
  const adjudicado = acc('adjudicado') + sum(c.filter((x) => x.costStage === 'Adjudicado'));
  const gasto = acc('gasto') + sum(c.filter((x) => x.costStage !== 'Adjudicado'));
  const faturado = acc('faturado') + sum(i);
  const pago = acc('pago') + sum(i.filter(isPaid));
  const comprometido = adjudicado + gasto;
  return {
    orcamentado: cents(orcamentado),
    adjudicado: cents(adjudicado),
    gasto: cents(gasto),
    comprometido: cents(comprometido),
    faturado: cents(faturado),
    pago: cents(pago),
    porPagar: cents(faturado - pago),
    saldo: cents(orcamentado - comprometido),
  };
}
