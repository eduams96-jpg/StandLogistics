# Stand Logistics v0.39.25 Desktop

## Objetivo
Sexta ronda de emagrecimento do renderer: retirar Dados/Análises e Configuração/Definições do núcleo, reduzir ainda mais o grafo inicial e introduzir lifecycle explícito para trabalho assíncrono de páginas.

## Alterações
- `Dados / Qualidade` e `Análises` → `public/modules/data-reports-ui.js`, carregado sob demanda.
- `Configuração inicial` → `public/modules/setup-ui.js`, carregado sob demanda.
- `Definições / Saúde do Sistema` → `public/modules/settings-ui.js`, carregado sob demanda.
- `data-area.js` deixa de ser import estático de `app.js`.
- `app.js` desce de 153 341 para 114 074 bytes (-25,6%). Desde a v0.39.21, desceu cerca de 70,6%.
- JavaScript inicial desce de 161 778 para 121 946 bytes (-24,6%).
- Imports JS estáticos descem de 4 para 3; pedidos estáticos iniciais descem de 6 para 5 (4 JS incluindo `app.js` + 1 CSS).
- A navegação usa `createPageLifecycle()`: cada nova página invalida o scope anterior, aborta leituras associadas e executa cleanups registados.
- Dados, Análises e Definições usam `AbortSignal` nas leituras GET; respostas obsoletas deixam de poder pintar sobre uma navegação mais recente.
- GETs abortáveis deixam de ser partilhados pelo pool global de pedidos em voo, evitando herdar Promises canceladas ao regressar rapidamente à página.
- Mudar de página fecha modais pendentes e limpa o temporizador do estado de carregamento anterior.
- Novo `ui-lifecycle-lazy-v03925-smoke.mjs` protege os três domínios lazy, lifecycle, cancelamento e orçamento <115 KB para `app.js`.

## Compatibilidade
- Schema interno: 3 (inalterado).
- Dados existentes: compatíveis.
- Atualização incremental suportada a partir da v0.39.24.
- Rollback seguro ao nível de ficheiros, sem migração de schema nesta versão.
