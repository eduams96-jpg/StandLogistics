# Stand Logistics v0.39.33 Desktop

- Índices de pesquisa normalizados e pré-calculados nas tabelas mais usadas.
- Render window adaptativa com budgets baseados no custo de renderização recente.
- Cache LRU curta por entidade, partilhando o limite de 24 entradas da cache de registos.
- Upload de anexos por streaming binário direto, sem Base64, mantendo endpoint legado por compatibilidade.
- Workspace de Trabalhadores reduzido: próxima Feira calculada no backend sem transportar equipa/Feiras completas.
- Atualizações incrementais no Financeiro para alterações rápidas de estado.
- Memória real do backend (RSS/heap) exposta em Diagnóstico/Definições.
- Soak test de sessão longa e novos budgets de performance/arquitetura.
- app.js < 42 KB; grafo JS inicial < 50 KB.
- Schema permanece 3; sem migração de dados.
