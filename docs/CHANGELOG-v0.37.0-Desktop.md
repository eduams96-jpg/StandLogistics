# v0.37.0 Desktop — Operação Profunda

## Simulação profunda
Foi criada uma simulação multi-Feira com 12 trabalhadores, 8 fornecedores, 3 Feiras em paralelo, conflitos de disponibilidade, documentação incompleta, quatro estados de viagem, quartos incompletos, RFQ com respostas em falta, tarefas, requisitos, faturas e desvios financeiros.

## Melhorias
- Alojamento 2.0: mapa de quartos SINGLE/TWIN/TRIPLE, drag & drop, sugestão automática e controlo de lotação.
- Equipa: indisponibilidades/férias, deteção de sobreposição e mapa de ocupação melhorado.
- Capacidade anual: dias indisponíveis e detalhe por pessoa/mês.
- Viagens: estados Por tratar, Em espera, Confirmada e Emitida, mantendo compatibilidade com dados antigos.
- Procurement: comparação de propostas e adjudicação a partir da matriz.
- Importador: mapeamento manual e novas entidades operacionais/financeiras.
- Automações: alertas para quarto em falta, indisponibilidade, propostas RFQ em falta e orçamento por categoria.
- Saúde dos Dados: validações adicionais do mapa de quartos.
- Feira: atalhos internos para secções principais.

Schema permanece 3; não é necessária migração estrutural da base SQLite.
