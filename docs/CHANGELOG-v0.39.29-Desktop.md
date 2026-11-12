# Stand Logistics v0.39.29 Desktop

## Objetivo

Executar uma série contínua de dez otimizações focadas em pedidos, memória e decomposição interna dos módulos lazy, sem adicionar funcionalidades nem alterar o schema.

## Principais alterações

- Hoje/Command Center consolidado em `GET /api/operations/today`.
- Lista de Feiras/Projetos separada do detalhe operacional pesado em `fair-list-ui.js`.
- Dados/Inbox consolidado em `GET /api/data/inbox`.
- Eliminação segura de Projetos consolidada em `POST /api/projects/bulk-delete-safe`.
- Lifecycle abortável em Hoje, Feiras, Dados e Procurement; resultados de páginas abandonadas deixam de pintar a interface.
- Snapshot operacional com libertação automática da referência em memória após expirar a TTL de 30 segundos.
- Remoção de helper legado sem consumidores e atualização dos testes que ainda estavam acoplados ao antigo monólito.

## Pedidos

- Hoje/Command Center: vários pedidos operacionais/automações → 1 workspace principal.
- Dados/Inbox: 3 → 1 pedido.
- Eliminação de Projetos: verificação de 5 coleções por Projeto → 1 operação backend para toda a seleção.
- Lista de Feiras: deixa de carregar o módulo de detalhe pesado ao abrir a página.

## Dados

- Schema mantém-se em 3.
- Não existe migração de base de dados nesta versão.
