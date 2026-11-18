// Dinheiro › Por feira: o que o antigo separador "Fluxo" das Compras mostrava além da tabela por feira
// (essa passou a ser o "Por feira" do Financeiro): Por categoria e Fornecedores · histórico acumulado.
const pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;

function categoriesHtml(list, { esc, euro }) {
  if (!list.length) return '<div class="empty">Sem categorias.</div>';
  const rows = list
    .slice(0, 14)
    .map(
      (x) =>
        `<tr><td><b>${esc(x.name)}</b></td><td>${euro(x.planned)}</td><td>${euro(x.awarded)}</td>` +
        `<td>${euro(x.spent)}</td><td class="${x.remaining < 0 ? 'bad' : 'good'}"><b>${euro(x.remaining)}</b></td></tr>`,
    )
    .join('');
  return (
    '<table class="proc-cat-table"><thead><tr><th>Categoria</th><th>Previsto</th><th>Adjud.</th><th>Gasto</th>' +
    `<th>Saldo</th></tr></thead><tbody>${rows}</tbody></table>`
  );
}

function suppliersHtml(list, { esc, euro }) {
  const items = list
    .slice(0, 16)
    .map(
      (x) =>
        `<button type="button" data-proc-supplier="${esc(x.supplierId)}"><b>${esc(x.name)}</b>` +
        `<span>${pl(x.quotes, 'proposta', 'propostas')} · ${pl(x.awards, 'adjudicação', 'adjudicações')}</span>` +
        `<small>Adjudicado ${euro(x.awarded)} · Faturado ${euro(x.invoiced)} · Pago ${euro(x.paid)}</small></button>`,
    );
  return items.join('') || '<div class="empty">Sem histórico de fornecedores.</div>';
}

export function procurementExtrasHtml(overview, fmt) {
  return (
    `<section class="card"><h4>Por categoria</h4>${categoriesHtml(overview.categories || [], fmt)}</section>` +
    '<section class="card"><h4>Fornecedores · histórico acumulado</h4>' +
    `<div class="supplier-lifecycle-grid">${suppliersHtml(overview.suppliers || [], fmt)}</div></section>`
  );
}

/** Desenha os extras no `host` (pede /procurement/overview); clicar num fornecedor abre a ficha dele. */
export async function renderProcurementExtras(
  host,
  { api, esc, euro, supplierProfile, signal, active = () => true },
) {
  const overview = await api('/procurement/overview', signal ? { signal } : {});
  if (!active() || !host.isConnected) return;
  host.innerHTML = procurementExtrasHtml(overview, { esc, euro });
  host.onclick = (e) => {
    const b = e.target.closest('[data-proc-supplier]');
    if (b) supplierProfile(b.dataset.procSupplier);
  };
}
