# Stand Logistics v0.39.10 Desktop

## Planeamento de equipa por função

- Cada Feira pode definir necessidades planeadas por função (ex.: 4 Montagem, 2 Eletricistas, 1 Chefe de Equipa).
- A cobertura usa a função específica atribuída na Feira; quando vazia, usa a função-base do trabalhador.
- Indisponibilidades e sobreposições deixam de contar como cobertura disponível.
- A Capacidade Anual calcula vagas reais por função e sugere reforços livres com função compatível.
- O detalhe da Feira mostra necessário, disponível e em falta, por função.
- Os Modelos de Feira guardam e reaplicam as necessidades de equipa.
- A atribuição em massa permite definir uma função específica da Feira.

## Arquitetura

- Novo módulo `public/modules/staffing-planning.js`.
- Novo stylesheet `public/styles/staffing-planning.css`.
- O modelo continua sobre a tabela genérica `records`; não é necessária alteração do schema SQLite. Schema da aplicação mantém-se em 3.
