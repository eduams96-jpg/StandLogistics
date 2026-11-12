# Stand Logistics v0.39.17 Desktop

## Hoje
- O Centro Operacional deixa de bloquear a primeira renderização à espera de Analytics e Auditoria.
- Inteligência operacional e Atividade recente passam a carregar em segundo plano num bloco secundário.
- Feiras já presentes no mapa operacional deixam de ser repetidas no bloco “em operação hoje”.

## Compras & Faturas
- Novo bloco “Tratar agora” com atalhos para pedidos em atraso, a vencer hoje, sem fornecedores, faturas vencidas, Recebidas/Validadas e sem vencimento.
- Atalhos aplicam diretamente os filtros adequados e abrem o separador certo.
- Linhas do Fluxo por Feira passam a abrir os Pedidos já filtrados para a Feira escolhida.

## Financeiro
- Novo diagnóstico rápido de Feiras acima do orçamento e Feiras com custos comprometidos sem orçamento.
- Cada ocorrência funciona como atalho para filtrar imediatamente a Feira respetiva.

## Feira
- Navegação contextual para Planeamento, Compras e Financeiro passa a transportar automaticamente o filtro da Feira atual.
- Menos procura repetida da mesma Feira ao saltar entre áreas operacionais.

## Arquitetura
- Novo `public/modules/execution-polish.js` e `public/styles/execution-polish.css`.
- Schema SQLite mantém-se em 3; upgrade direto suportado a partir da v0.39.16.
