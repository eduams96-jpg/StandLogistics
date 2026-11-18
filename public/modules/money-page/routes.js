// Página Dinheiro: finance/procurement abrem money no separador guardado (finTab, procTab, moneyTab).
export const MONEY_TABS = ['fairs', 'budget', 'cost', 'rfq', 'inv', 'history'];
const pick = (t, ok) => (ok.includes(t) ? t : 'fairs');

export function moneyRoute(page, uiFilter) {
  if (page === 'finance') return { tab: pick(uiFilter('finTab'), MONEY_TABS.slice(0, 3)) };
  if (page === 'procurement') return { tab: pick(uiFilter('procTab'), MONEY_TABS.slice(3)) };
  return page === 'money' ? { tab: pick(uiFilter('moneyTab'), MONEY_TABS) } : null;
}

export const normalizePage = (page) => (page === 'finance' || page === 'procurement' ? 'money' : page);
