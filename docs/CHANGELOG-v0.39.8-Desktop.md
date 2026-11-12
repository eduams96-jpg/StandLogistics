# Stand Logistics v0.39.8 Desktop

## Planeamento operacional

- Novo resumo clicável com **Hoje**, **Próximos 7 dias**, **Atrasados** e **Conflitos**.
- Pesquisa e filtros por Feira, tipo e janela temporal persistem entre visitas.
- Eventos do calendário/semana/lista abrem diretamente o respetivo contexto.
- Tarefas e requisitos podem ser concluídos diretamente na lista de Planeamento.
- Conflitos passam a ter atalhos diretos para a pessoa e Feira envolvidas.

## Equipa & Disponibilidade

- Nova aba **Cobertura próxima** com leitura por Feira de equipa atribuída, indisponibilidades, risco documental, conflitos e viagens pendentes.
- Filtro adicional por Feira e filtros persistentes.
- Acesso rápido à próxima Feira diretamente do cartão do trabalhador.
- Mapa de ocupação passa a permitir abrir trabalhador e Feira diretamente.
- Perfil **Consulta** não recebe ações de criação/edição de indisponibilidades.

## Arquitetura

- Extraída a apresentação e lógica reutilizável destas áreas para `public/modules/planning-team.js`.
- Estilos próprios em `public/styles/planning-team.css`.
- Schema permanece na versão 3.
