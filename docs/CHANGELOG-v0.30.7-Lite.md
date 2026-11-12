# Changelog — v0.30.7 Lite

## Detalhe Operacional Completo da Feira
A Feira passa a ter uma área operacional própria com:

1. Centro Operacional
2. Timeline
3. Dados da Feira
4. Projetos / Stands
5. Equipa & Documentação
6. Requisitos & Tarefas
7. Contactos
8. Central de Documentos
9. Ocorrências
10. Camiões
11. Alojamento
12. Orçamento & Custos
13. Viagens
14. Mapa de Controlo

Inclui readiness operacional, bloqueios, indicadores e navegação direta.

## Ações rápidas na Feira
Agora é possível criar diretamente a partir do detalhe da Feira:
- tarefa;
- requisito;
- contacto;
- ocorrência;
- camião;
- alojamento;
- viagem;
- projeto;
- ficheiro.

## Operações em massa
Nova área de operações em massa:
- adicionar vários trabalhadores à Feira;
- remover vários trabalhadores;
- alterar o estado de vários passageiros;
- concluir várias tarefas/requisitos;
- selecionar todos rapidamente.

## Encerramento / Arquivo
Ao encerrar uma Feira:
- é criado snapshot completo;
- a Feira passa para Concluída;
- ficam guardados projetos, equipa, viagens, alojamento, camiões, tarefas, requisitos, custos, contactos, ocorrências, RFQs, faturas e referências de ficheiros;
- é gravado resumo final.

O Arquivo permite:
- consultar o snapshot em modo leitura;
- reabrir a Feira;
- exportar snapshot JSON;
- criar uma nova edição.

## Nova edição
Ao criar edição a partir do Arquivo:
- copia opcionalmente Projetos/Stands;
- Requisitos;
- estrutura de orçamento;
- Contactos;
- Equipa, apenas se explicitamente selecionada.

Não copia automaticamente:
- gastos reais;
- faturas;
- ocorrências;
- viagens passadas.

## Relatórios
Nova área Relatórios & Análise:
- filtro anual;
- ativas / concluídas;
- orçamento;
- adjudicado;
- gasto;
- diferença;
- projetos;
- viagens;
- fornecedores com maior valor;
- exportação CSV.

## Polimento visual
- sidebar organizada por grupos;
- scroll interno da navegação;
- hierarquia visual melhorada;
- detalhe de Feira em cartões consistentes;
- melhor adaptação a portátil e mobile;
- foco visual de teclado;
- cards e botões mais consistentes.

## Testes
- smoke API: PASS;
- migração v0.20.65: PASS;
- backup completo: PASS;
- operações: PASS;
- arquivo/reabertura real SQLite: PASS;
- detalhe de Feira: PASS;
- operações em massa: PASS;
- nova edição: PASS;
- ações rápidas: PASS;
- relatórios: PASS;
- mobile 390 px: sem overflow global;
- 0 page errors / 0 console errors nos testes de browser.
