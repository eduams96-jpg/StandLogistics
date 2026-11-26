// Ficheiros de node_modules que o pacote (.slupdate / Setup) leva: só o necessário para correr.
// pdf-lib (Comunicação → Pacotes por pessoa): o bundle UMD dist/pdf-lib.min.js já traz pako, tslib e
// @pdf-lib/* lá dentro. ATENÇÃO: só este ficheiro é instalado — carregar sempre com
// createRequire(...)('pdf-lib/dist/pdf-lib.min.js'), como em app/comm-pack-pdf.mjs. Um import simples
// de 'pdf-lib' funciona em desenvolvimento mas falha na app instalada (não há cjs/ nem es/); o
// release-guards-smoke carrega todos os módulos de app/ a partir de uma cópia isolada do pacote para o apanhar.
export const RUNTIME_NODE_MODULES = [
  'node_modules/pdf-lib/package.json',
  'node_modules/pdf-lib/LICENSE.md',
  'node_modules/pdf-lib/dist/pdf-lib.min.js',
];
