// Cotações de frete (página Transportes): abre o painel "Transporte" da feira no passo Cotações.
// O modelo está em transport/quotes.js, o editor em transport/quote-form.js e o painel em transport/panel.js.
export async function openFreightQuotesModal(fid, fairDataFn, ctx) {
  if (!fid) return ctx.toast?.('Cria primeiro uma Feira ativa para comparar cotações de frete.');
  const { openTransportPanel } = await import('./transport/panel.js');
  // Fora da ficha, fechar o painel não muda de página: só redesenha a página (ctx.redrawPage).
  return openTransportPanel(
    fid,
    { ...ctx, fairData: fairDataFn, openFairDetail: null },
    { passo: 'cotacoes' },
  );
}
