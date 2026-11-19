// Página provisória das janelas de impressão: abrem em about:blank, sem a folha de estilos da aplicação,
// por isso o estilo fica no próprio documento (allowlist de estilos em linha: permanent).
export function printPlaceholderHtml(message) {
  return `<!doctype html><meta charset="utf-8"><title>${message}</title><body style="font:14px system-ui;padding:30px">${message}</body>`;
}
