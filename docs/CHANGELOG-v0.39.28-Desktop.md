# Stand Logistics v0.39.28 Desktop

## Objetivo

Reduzir round-trips HTTP e downloads repetidos entre os módulos lazy, sem alterar schema nem comportamento funcional.

## Alterações

- Novo endpoint `GET /api/operations/snapshot`: agrega as 14 coleções do snapshot operacional num único pedido.
- `operational-runtime.js` usa o snapshot agregado e mantém fallback para `records()` em testes/compatibilidade.
- Novo endpoint `GET /api/procurement/workspace`: entrega RFQ, faturas, Feiras, Projetos, fornecedores, custos e overview financeiro num único pedido.
- O overview de Compras é calculado no backend sobre a mesma origem já carregada, evitando repetir leituras da base de dados.
- Novo endpoint `GET /api/fairs/:id/workspace` com dois modos:
  - `full`: todos os dados necessários para abrir o detalhe de Feira num pedido;
  - `base=ops`: apenas dados auxiliares quando existe snapshot operacional quente.
- O detalhe de Feira deixa de repetir pedidos globais de Feiras, equipa e disponibilidade quando esses dados já existem no snapshot.
- Cache/invalidação existente mantém-se: qualquer escrita invalida os dados operacionais e leituras de registos.

## Pedidos

- Snapshot operacional: 14 → 1 pedido HTTP.
- Compras & Faturas (abertura fria): 7 → 1 pedido HTTP.
- Detalhe de Feira: até 22 → 1 pedido HTTP no caminho frio; 7 → 1 no caminho quente com snapshot operacional.

## Dados

- Schema mantém-se em 3.
- Não existe migração de base de dados nesta versão.
