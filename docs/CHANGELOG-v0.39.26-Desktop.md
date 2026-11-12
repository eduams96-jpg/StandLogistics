# Stand Logistics v0.39.26 Desktop

## Foco
Continuação da desmontagem do núcleo do renderer, com prioridade a menos código residente, menor retenção de estado e lifecycle centralizado das páginas carregadas sob demanda.

## Alterações
- Arquivo extraído para `public/modules/archive-ui.js`.
- Migração e Ficheiros extraídos para `public/modules/data-tools-ui.js`.
- Modelos extraídos para `public/modules/templates-ui.js`.
- Importação extraída para `public/modules/imports-ui.js`.
- Criação rápida e pesquisa global extraídas para `public/modules/command-ui.js`.
- Registry central `getUiPage(...)` substitui instâncias globais dispersas das páginas lazy.
- Logout liberta páginas lazy e limpa a cache do loader.
- Payloads de Migração e Importação passam a ser locais aos respetivos módulos e são libertados no `onCleanup` da página.
- Restauradas as pontes de `Reabrir Feira` no Arquivo e `Editar necessidades` na Capacidade.

## Performance / arquitetura
- `app.js`: 114 074 → 54 208 bytes (-52,5%).
- JavaScript inicial do renderer: 121 946 → 62 312 bytes (-48,9%).
- Máximo automático para `app.js`: 68 KB.
- Máximo de imports JS estáticos: 3.
- Schema SQLite: 3, sem migração de dados.

## Compatibilidade
- Atualização incremental prevista a partir da v0.39.25.
- Os dados do utilizador permanecem fora do payload de atualização.
