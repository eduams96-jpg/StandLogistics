// Texto e datas partilhados pelo modelo "O que falta". Sem DOM: usado no browser e no servidor.
import { formatMoney } from '../money/currency.js';

export const pl = (n, singular, plural) => `${n} ${Number(n) === 1 ? singular : plural}`;

export const day = (v) => String(v || '').slice(0, 10);

export function addDays(iso, n) {
  const d = new Date(`${day(iso)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Espaço normal antes do símbolo (os textos do "O que falta" vão para e-mails e alertas).
export const euro = (n) => formatMoney(Math.round(Number(n || 0) * 100) / 100).replace(/\s/g, ' ');

export const active = (list) => (Array.isArray(list) ? list.filter((x) => x && !x.archived) : []);

// Dia local (AAAA-MM-DD). Não usar toISOString: em Portugal, entre as 00:00 e a 01:00 dá o dia anterior.
export const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
