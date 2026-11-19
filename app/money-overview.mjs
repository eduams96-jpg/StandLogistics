// Dinheiro de todas as feiras no servidor: um fairMoney por feira (o mesmo da ficha) e os totais somados.
// Usado por GET /api/money/overview e pelo relatório de compras.
import { listRecords } from './db.mjs';
import { sharedWorkspaceLists, fairWorkspace } from './fair-workspace.mjs';
import { fairMoney } from '../public/modules/money/fair-money.js';
import { moneyTotals } from '../public/modules/money/totals.js';
import { localDay } from '../public/modules/fair-status/text.js';

const hasFair = (x) => x.fairId != null && x.fairId !== '';

export function moneyOverview({ today = localDay() } = {}) {
  const budgets = listRecords('budget').filter((x) => !x.archived);
  const costs = listRecords('cost').filter((x) => !x.archived);
  const invoices = listRecords('invoice').filter((x) => !x.archived);
  const withMoney = new Set([...budgets, ...costs, ...invoices].filter(hasFair).map((x) => String(x.fairId)));
  const shared = sharedWorkspaceLists();
  // Feiras arquivadas contam (têm dinheiro); registos com feira que já não existe vão para "sem feira".
  const known = new Set(shared.allFairs.map((f) => String(f.id)));
  const fairs = shared.allFairs
    .filter((f) => withMoney.has(String(f.id)))
    .map((f) => ({
      fairId: String(f.id),
      name: f.name || 'Feira',
      date: f.eventStart || '',
      money: fairMoney(fairWorkspace(f.id, { shared }), { today }),
    }))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const orphan = (x) => !hasFair(x) || !known.has(String(x.fairId));
  const semFeira = {
    budgets: budgets.filter(orphan),
    costs: costs.filter(orphan),
    invoices: invoices.filter(orphan),
  };
  return {
    totals: moneyTotals(
      fairs.map((f) => f.money),
      semFeira,
    ),
    fairs,
  };
}
