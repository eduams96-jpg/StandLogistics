# Stand Logistics v0.39.31 Desktop

## Foco
Redução de payloads, referências residentes e handlers DOM em sessões longas, mantendo o schema SQLite na versão 3.

## Alterações
- Workspaces de Trabalhadores, Fornecedores, Financeiro, Viagens, Documentação e Comunicações passam a projetar apenas os campos necessários às respetivas vistas.
- Perfil de Fornecedor recebe KPIs agregados e custos recentes, em vez de coleções operacionais completas.
- Modelos deixa de transportar a lista de Trabalhadores que já não era consumida pela página.
- Patches em massa de Trabalhadores, Fornecedores, Viagens, Feiras e Financeiro enviam apenas os campos alterados.
- Delegação de eventos aplicada às listas principais de Feiras/Projetos, Trabalhadores, Fornecedores e Viagens.
- Registry de páginas lazy limitado a 8 instâncias em política LRU, com descarte e `dispose()` das páginas antigas.
- Testes novos protegem payloads compactos, patches mínimos, delegação de eventos e orçamento de memória/renderer.

## Compatibilidade
- Schema SQLite: 3.
- Sem migração de dados.
- Atualização incremental a partir da v0.39.30.
