# Stand Logistics v0.39.21 Desktop

## Objetivo
Segunda ronda de emagrecimento do renderer, focada em reduzir trabalho no arranque, pedidos estáticos e dimensão do monólito `app.js`, sem acrescentar funcionalidades.

## Alterações
- Módulos de listas/tabelas, Planeamento, Capacidade, staffing, qualificações, logística, compras, pesquisa e helpers de fluxo passaram de imports estáticos para carregamento sob demanda.
- Novo `public/modules/lazy-ui.js` centraliza loaders dinâmicos e reutiliza as promises/módulos já carregados.
- `Atividade / Auditoria` saiu de `app.js` para `public/modules/activity-ui.js`, carregado apenas ao abrir Atividade.
- Imports JS estáticos do renderer: 21 → 7.
- Peso dos módulos JS estáticos associados: ~124,8 KB → ~24,7 KB.
- As 17 folhas CSS continuam separadas como fonte, mas o runtime serve `styles.bundle.css` num único pedido; o bundle é regenerável por `tools/build-css-bundle.mjs`.
- Badge de automações passa a reutilizar o resultado durante 15 segundos, com invalidação após alterações relevantes.
- Configuração base (`app_config`) passa a reutilizar o resultado durante 30 segundos, com invalidação automática quando é alterada.
- Novo teste `ui-lazy-runtime-v03921-smoke.mjs` valida que módulos pesados não regressam ao arranque e que o bundle CSS continua único.

## Compatibilidade
- Schema interno: 3 (inalterado).
- Dados existentes: compatíveis.
- Atualização incremental suportada a partir da v0.39.20.
