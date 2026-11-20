// Teclado dos separadores (padrão WAI-ARIA): setas mudam o separador (com volta), Home/End vão ao primeiro/último.
// Devolve o separador de destino (e trava o comportamento do browser) ou null se a tecla não é para os separadores.
// `attr` é o atributo do botão, ex.: 'data-fair-tab'.
export function tabFromKey(e, tabs, attr) {
  const el = e.target.closest(`[${attr}]`);
  const name = el?.dataset?.[attr.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())];
  const i = tabs.indexOf(name);
  const n = tabs.length;
  const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: n - 1 }[e.key];
  if (i < 0 || next === undefined) return null;
  e.preventDefault();
  return tabs[(next + n) % n];
}
