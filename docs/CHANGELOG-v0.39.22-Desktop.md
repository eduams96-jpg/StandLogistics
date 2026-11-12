# Stand Logistics v0.39.22 Desktop

## Objetivo
Terceira ronda de emagrecimento do renderer: reduzir o monólito `app.js` e o JavaScript processado no arranque, sem acrescentar funcionalidades e sem alterar dados/schema.

## Alterações
- Trabalhadores → `public/modules/worker-ui.js`.
- Fornecedores → `public/modules/supplier-ui.js`.
- Documentação → `public/modules/documents-ui.js`.
- Viagens → `public/modules/travel-ui.js`.
- Financeiro → `public/modules/finance-ui.js`.
- Compras & Faturas → `public/modules/procurement-ui.js`.
- Automações & Alertas → `public/modules/alerts-ui.js`.
- Comunicação → `public/modules/communications-ui.js`.
- `public/modules/lazy-ui.js` gere o carregamento sob demanda e reutiliza módulos já carregados.
- `app.js` desce de 387 991 para 285 979 bytes (-26,3%).
- JavaScript inicial desce de 412 710 para 311 050 bytes (-24,6%).
- Os pedidos iniciais mantêm-se em 9; não houve regressão do bundle CSS único nem dos 7 imports JS estáticos.
- Novo `ui-domain-lazy-v03922-smoke.mjs` protege a modularização e mantém um orçamento <300 KB para `app.js`.

## Compatibilidade
- Schema interno: 3 (inalterado).
- Dados existentes: compatíveis.
- Atualização incremental suportada a partir da v0.39.21.
- Rollback seguro ao nível de ficheiros, sem migração de schema nesta versão.
