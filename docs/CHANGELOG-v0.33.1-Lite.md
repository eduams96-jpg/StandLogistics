# v0.33.1 Lite — Polimento de uso real

## Hoje unificado com Automações
- o cockpit **Hoje** deixou de usar um conjunto de alertas paralelo;
- prioridades vêm diretamente do motor de Automações;
- contadores de Hoje, sino e página de Alertas usam a mesma fonte;
- Resolver e Adiar no Hoje atualizam o alerta real;
- ação rápida `+1d`;
- botão **Abrir** leva à Feira / módulo relacionado;
- botão **Verificar alertas** executa o motor imediatamente.

## Atividade
Nova página **Atividade**:
- audit log com utilizador;
- pesquisa por ação, entidade, ID ou utilizador;
- filtros persistentes;
- detalhe antes → depois por campo;
- abertura do registo relacionado quando possível;
- exportação CSV.

O endpoint `/api/audit` passou a devolver o nome/email do utilizador e suporta filtros e limite.

## Automações
- filtros da página de Alertas ficam guardados;
- botão **Abrir** nos alertas;
- presets de regras: Equilibrado / Antecipado / Minimalista.

## Comunicação
- perfil Consulta fica verdadeiramente sem ações externas de WhatsApp/email;
- histórico pesquisável;
- filtro por canal;
- preferências de filtro persistentes;
- exportação CSV do histórico.

## Testes
- novo `activity-api-smoke.mjs`;
- UI validada para Hoje, Alertas, Comunicação e Atividade;
- regressão completa mantida.
