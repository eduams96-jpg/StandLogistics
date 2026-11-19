// Abre a ficha de uma feira num separador (fase) e, se pedida, numa secção à vista.
// Mesmo caminho do Hoje: muda para a página Feiras, abre a ficha e depois salta como o "O que falta".
import { openPendencia } from '../fair-status-panel.js';
import { revealFairElement } from '../fair-page/shell.js';

export async function openFairAt(ctx, fairId, { fase, seccao } = {}) {
  if (ctx.go) await ctx.go('fairs');
  await ctx.openFairDetail(fairId);
  // O separador da fase pedida, mesmo que a secção também exista no separador aberto (ex.: Transportes em Preparar).
  revealFairElement(null, fase);
  if (seccao) openPendencia({ seccao }, { fase, toast: ctx.toast });
}
