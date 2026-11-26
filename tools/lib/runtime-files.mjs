// Ficheiros de node_modules que o pacote (.slupdate / Setup) leva: só o necessário para correr.
// pdf-lib (Comunicação → Pacotes por pessoa): o bundle UMD dist/pdf-lib.min.js já traz pako, tslib e
// @pdf-lib/* lá dentro; app/comm-pack-pdf.mjs carrega-o por esse caminho.
export const RUNTIME_NODE_MODULES = [
  'node_modules/pdf-lib/package.json',
  'node_modules/pdf-lib/LICENSE.md',
  'node_modules/pdf-lib/dist/pdf-lib.min.js',
];
