# Stand Logistics v0.39.32 Desktop

- Renderização progressiva nas tabelas maiores, reduzindo DOM inicial em listas extensas.
- Exportação continua a usar a vista filtrada completa, mesmo quando apenas parte das linhas está renderizada.
- Instrumentação leve de custo de renderização para diagnóstico interno.
- Índices por entidade em Trabalhadores e Documentação removem pesquisas repetidas O(n×m).
- Financeiro e Procurement usam mais delegação de eventos em vez de handlers por linha.
- LRU de páginas lazy reduzido para 6 instâncias para libertar vistas antigas mais cedo.
- Schema permanece 3; sem migração de dados.
