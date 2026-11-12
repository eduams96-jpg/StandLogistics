# Stand Logistics v0.39.18 Desktop

## Hoje
- KPIs operacionais tornam-se atalhos reais: Feiras, Agenda, Alertas, Viagens e Pontos abertos.
- Pontos abertos levam ao Planeamento com filtro de tarefas já preparado.

## Feira
- Navegação anterior/seguinte entre Feiras ativas, ordenadas pela data operacional.
- Indicador de posição ajuda a rever várias Feiras sem regressar à listagem principal.

## Financeiro
- Novo resumo da vista atual com orçamento visível, adjudicado, gasto e comprometido.
- O resumo reage imediatamente aos filtros de Feira, estado e pesquisa.

## Compras & Faturas
- Contexto de filtros visível em chips para Pedidos e Faturas.
- Cada filtro pode ser removido individualmente sem limpar os restantes.

## Arquitetura
- Novo `public/modules/flow-polish.js` e `public/styles/flow-polish.css`.
- Schema SQLite mantém-se em 3; upgrade direto suportado a partir da v0.39.17.
