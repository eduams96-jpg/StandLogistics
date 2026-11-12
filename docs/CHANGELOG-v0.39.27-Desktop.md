# Stand Logistics v0.39.27 Desktop

## Objetivo

Continuar a fase de redução de peso do renderer, agora focada no código transversal que ainda era carregado no arranque e em pedidos repetidos entre páginas.

## Alterações

- O motor operacional/planeamento passou para `public/modules/operational-runtime.js` e é carregado sob demanda.
- `app.js` deixou de conter cálculos de feiras, viagens, alojamento, conflitos de equipa e snapshot operacional.
- O snapshot operacional continua com reutilização de 30 segundos, mas agora pode ser libertado por `dispose()` e invalidado sem forçar o carregamento do módulo.
- `records()` ganhou cache LRU curta: 10 segundos, máximo 24 entradas, cópia superficial no retorno e limpeza em qualquer escrita/logout.
- Removidas as rotinas locais `collectAlerts()` e `setAlertStatus()`, já sem consumidores desde a migração dos alertas para o backend de automações.
- `getUiPage()` aceita contextos assíncronos para permitir dependências lazy reais entre módulos.

## Desempenho

- `app.js`: 54 208 bytes → 41 470 bytes.
- Grafo JS inicial: 62 312 bytes → 49 635 bytes.
- Imports estáticos: 3 (sem aumento).
- Pedidos estáticos iniciais: 5 (sem aumento).

## Dados

- Schema mantém-se em 3.
- Não existe migração de base de dados nesta versão.
