# Stand Logistics v0.39.23 Desktop

## Objetivo
Quarta ronda de emagrecimento do renderer: continuar a desmontar `app.js`, reduzir código processado no arranque e cortar pedidos repetidos no fluxo operacional, sem acrescentar funcionalidades nem alterar schema/dados.

## Alterações
- Feiras & Projetos → `public/modules/fair-project-ui.js`.
- Planeamento & Equipa → `public/modules/planning-team-ui.js`.
- Operações em massa → `public/modules/bulk-operations-ui.js`.
- Os três domínios são carregados sob demanda através de `public/modules/lazy-ui.js` e reutilizados após o primeiro carregamento.
- `app.js` desce de 285 979 para 178 678 bytes (-37,5%).
- JavaScript inicial desce de 311 050 para 203 912 bytes (-34,4%).
- Desde a v0.39.21, `app.js` desceu 53,9% e o JavaScript inicial 50,6%.
- Os 7 imports JS estáticos e os 9 pedidos estáticos iniciais mantêm-se.
- `loadOpsData()` passa a reutilizar um snapshot operacional durante 30 segundos, coalescendo chamadas simultâneas e invalidando o cache após qualquer escrita.
- O detalhe da Feira reaproveita o snapshot operacional quando válido: no caminho quente, os pedidos `records` descem de 18 para 6, além do pedido de anexos. Sem snapshot, mantém o caminho completo anterior.
- Novo `ui-domain-lazy-v03923-smoke.mjs` protege as extrações, o cache/invalidação e impõe orçamento <180 KB para `app.js`.

## Compatibilidade
- Schema interno: 3 (inalterado).
- Dados existentes: compatíveis.
- Atualização incremental suportada a partir da v0.39.22.
- Rollback seguro ao nível de ficheiros, sem migração de schema nesta versão.
