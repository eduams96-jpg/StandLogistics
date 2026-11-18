// Texto curto do estado de uma perna de transporte. Puro (sem DOM): serve a ficha, o servidor e os blocos do browser.
// `euro` é o formatador de moeda de quem chama (o browser e o servidor têm o seu).

// "✓ <transportadora> <valor>"; "(incluída)" quando a perna não tem preço próprio (volta incluída na cotação).
export function awardText(adjudicacao, { euro }) {
  const a = adjudicacao;
  const name = a.transportadora || 'Adjudicado';
  const included = a.incluida || (a.via === 'cotacao' && !(a.valor > 0));
  return `✓ ${name} ${included ? '(incluída)' : euro(a.valor)}`;
}

export function legSummaryText(perna, { euro }) {
  if (!perna.aplicavel) return '—';
  if (perna.estado === 'adjudicado' || perna.estado === 'pronto') {
    return perna.adjudicacao ? awardText(perna.adjudicacao, { euro }) : 'Adjudicado';
  }
  if (perna.estado === 'em_cotacao')
    return perna.cotacoes > 0 ? `Em cotação (${perna.cotacoes})` : 'Em cotação';
  return 'Sem transporte';
}
