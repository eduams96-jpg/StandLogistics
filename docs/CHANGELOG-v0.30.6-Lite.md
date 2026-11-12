# Changelog — v0.30.6 Lite

## Hoje · Centro Operacional
A página Hoje deixou de ser apenas um resumo e passa a funcionar como cockpit operacional.

Inclui:
- horizonte Hoje / 3 dias / 7 dias;
- Feiras em operação;
- viagens;
- alojamentos;
- camiões;
- tarefas;
- requisitos;
- validade documental;
- prioridades;
- ações rápidas para concluir tarefas/requisitos;
- KPIs limitados a Feiras ativas.

## Planeamento
Nova área central:
- Mês;
- Semana;
- Lista;
- filtros por Feira e tipo;
- pesquisa;
- Feiras;
- Viagens;
- Alojamentos;
- Camiões;
- Tarefas;
- Requisitos;
- validade documental;
- conflitos operacionais.

## Equipa & Disponibilidade
Nova visão por pessoa:
- disponibilidade;
- próxima Feira;
- viagem pendente;
- documentação;
- conflitos;
- Interno / Externo;
- mapa de ocupação das próximas Feiras;
- lista de conflitos.

## Centro de Alertas
Alertas derivados da base SQLite:
- documentação caducada / a caducar;
- identificação insuficiente para a Feira;
- viagens por tratar;
- tarefas/requisitos próximos ou vencidos;
- sobreposição de Feiras por trabalhador;
- alojamento em falta;
- orçamento ultrapassado ou ≥90%.

Os alertas podem ser resolvidos/reabertos. O estado fica guardado como registo `alert_state` no SQLite.

## Regras importantes
- Feiras encerradas não entram nos KPIs operacionais do Hoje.
- Alertas de viagem são elevados apenas para Feiras operacionais próximas.
- O orçamento usa `Orçamentado - Adjudicado - Gasto`.
- O mapa de disponibilidade reutiliza as mesmas atribuições da Feira.

## Testes
- smoke geral: PASS;
- migração v0.20.65: PASS;
- backup completo com binários: PASS;
- operations smoke: PASS;
- UI Hoje/Planeamento/Equipa/Alertas: 0 page errors e 0 console errors;
- mobile 390 px: sem overflow global;
- stress sintético: 120 trabalhadores / 36 Feiras / 360 atribuições, renders ~0,10–0,12 s no ambiente de teste.
