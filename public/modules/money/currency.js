// Moeda da empresa (app_config.currency): todos os valores estão nela; não há conversão. Browser e servidor.
export const CURRENCIES = { EUR: '€', GBP: '£', USD: '$' };
let code = 'EUR';
const fmts = {};
export const normalizeCurrency = (c) => (CURRENCIES[c] ? c : 'EUR');
export const setCurrency = (c) => (code = normalizeCurrency(c));
export const currentCurrency = () => code;
export const currencySymbol = (c = code) => CURRENCIES[normalizeCurrency(c)];
export function formatMoney(value, { currency = code, decimals = 2 } = {}) {
  const c = normalizeCurrency(currency);
  const f = (fmts[c + decimals] ||= new Intl.NumberFormat('pt-PT', {
    style: 'currency',
    currency: c,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }));
  return f.format(Number(value) || 0);
}
