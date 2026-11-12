# Stand Logistics v0.39.30 Desktop

## Objetivo

Reduzir o fan-out de pedidos nas páginas e perfis ainda não consolidados, melhorar cancelamento/lifecycle e diminuir payloads desnecessários sem alterar funcionalidades nem schema.

## Principais alterações

- Novos workspaces backend para Trabalhadores, Fornecedores, Capacidade, Financeiro, Viagens, Documentação, Modelos, Comunicações e Configuração inicial.
- Perfis de Trabalhador e Fornecedor passam de múltiplas leituras independentes para um workspace dedicado.
- Configuração inicial usa contagens SQL compactas em vez de descarregar coleções completas apenas para obter totais.
- As páginas consolidadas usam o `AbortSignal` do lifecycle de navegação e bloqueiam renders obsoletos depois de abandonar a área.
- Setup e Definições libertam explicitamente scope/referências em cleanup e dispose.
- Testes novos validam workspaces com dados reais e impõem orçamento de pedidos/arquitetura.

## Pedidos de dados iniciais

- Trabalhadores: 3 → 1.
- Perfil de Trabalhador: 6 → 1.
- Fornecedores: 5 → 1.
- Perfil de Fornecedor: 7 → 1.
- Capacidade: 4 → 1.
- Financeiro: 5 → 1.
- Viagens: 4 → 1.
- Comunicações: 8 → 1.
- Configuração inicial: 5 → 1.
- Documentação: 2 → 1.
- Modelos: 2 → 1.

## Dados

- Schema mantém-se em 3.
- Não existe migração de base de dados nesta versão.
