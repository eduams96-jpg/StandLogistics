// Texto e datas usados pelo modelo people/ (cópia local: people/ não importa de fair-status/).
export const day = (v) => String(v || '').slice(0, 10);

export function addDays(iso, n) {
  const d = new Date(`${day(iso)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const active = (list) => (Array.isArray(list) ? list.filter((x) => x && !x.archived) : []);

// Dia local (AAAA-MM-DD). Não usar toISOString: em Portugal, entre as 00:00 e a 01:00 dá o dia anterior.
export const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
