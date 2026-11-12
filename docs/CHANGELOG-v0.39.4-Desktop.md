# v0.39.4 Desktop — Ações em massa e listas modulares

## Operação mais rápida
- Feiras: seleção múltipla e alteração de estado em massa para **Em preparação**, **Em curso** ou **Concluída**.
- Projetos / Stands: seleção múltipla e eliminação em massa com proteção de dependências; projetos ligados a viagens, orçamento, custos, RFQ ou faturas não são apagados.
- Trabalhadores: seleção múltipla para arquivar ou reativar vários registos numa única ação.
- Seleção automática limitada ao resultado atualmente filtrado, evitando ações inesperadas em registos escondidos por pesquisa/filtros.
- Utilizadores em modo **Consulta** mantêm as listas em modo estritamente de leitura, sem controlos de alteração em massa.

## Arquitetura e interface
- Nova camada reutilizável `public/modules/bulk-table.js` para seleção, “selecionar todos” e barras de ações em massa.
- Novo módulo `public/modules/list-tables.js` com os renderizadores das listas de Feiras, Projetos e Trabalhadores.
- Novo stylesheet `public/styles/bulk-table.css`, isolando layout, estados selecionados e responsividade das ações em massa.
- Mantém schema interno **3** e não altera o formato dos dados existentes.

## Validação
- Suíte funcional completa executada antes do empacotamento.
- Stress de 3 anos mantido, incluindo 150 trabalhadores, 108 Feiras, 324 projetos, 3024 tarefas e 2160 custos.
