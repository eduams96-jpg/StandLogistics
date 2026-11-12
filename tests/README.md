# Testes do Stand Logistics

## Como correr

| Comando | O que faz |
|---|---|
| `node tools/run-suite.mjs` | Suite completa: testes antigos (`tests/*.mjs`) e depois os e2e (`tests/e2e/*.e2e.mjs`), em série |
| `node tools/run-suite.mjs --fast` | Igual, mas sem os e2e (sem browser) — para usar durante o desenvolvimento |
| `node tests/e2e/trip.e2e.mjs` | Um teste isolado |
| `node tools/verify-real-migration.mjs` | Verifica a migração numa cópia dos dados reais (também corre no release) |

Os e2e precisam do Chromium do Playwright, instalado uma vez com `npx playwright install chromium`.
Os testes apagam as pastas temporárias `tests/.tmp-*` no fim; para as manter: `STAND_KEEP_TEST_DATA=1`.
A suite usa portas livres; ainda assim, pára a instância de revisão (porta 3190) antes de a correr,
porque alguns testes antigos usam portas fixas.

## Pastas

- `tests/*.mjs` — testes antigos (API e verificação de texto do código).
- `tests/e2e/` — fluxos críticos com o servidor real e o browser. `helpers/` tem o arranque do servidor
  (`server.mjs`), a sessão na API e no browser (`session.mjs`), os dados de partida (`fixtures.mjs`) e a
  feira de demonstração do varrimento (`demo-fair.mjs`).
- `tests/e2e/screens-sweep.e2e.mjs` — abre todas as páginas e as janelas da ficha da Feira a 1366 e 1024 px.
  Achados conhecidos e ainda por decidir estão na lista `KNOWN` desse ficheiro.

## Regra dos testes de texto

Muitos testes antigos verificam o texto do código-fonte (`.includes(...)`). Quando mexeres no código que
um deles verifica, **apaga esse teste** e passa o comportamento que ele protegia para um teste e2e ou de API.
Não corrijas o teste de texto para acompanhar o código novo.

## Limites de estrutura (`structure-budget-smoke.mjs`)

- Nenhum módulo em `public/`, `app/`, `desktop/` ou `tools/` acima de 800 linhas.
- Nenhuma linha acima de 200 caracteres (exceto linhas com um URL ou `data:`).
- JS de arranque (`public/app.js` + imports estáticos) até 10% acima da referência da v0.51.0.
- Sem dependências circulares.

Os ficheiros antigos estão em `structure-legacy.json`: ficam isentos das duas primeiras regras, mas não
podem crescer em bytes. Quando partires um ficheiro antigo e ele passar a cumprir as regras, retira-o da
lista (o teste avisa). A lista só pode diminuir.

Exceção: uma correção pequena num ficheiro antigo (ex.: um texto) pode subir o limite `bytes` desse ficheiro
exatamente pela diferença, no mesmo commit da correção. Nunca para acrescentar funcionalidades.

O código novo ou partido é formatado com `npx prettier --write <ficheiros>`. Os ficheiros antigos estão em
`.prettierignore` e não são reformatados até serem partidos.

## Migração com dados reais

`tools/verify-real-migration.mjs` procura a base em `--data <pasta>`, `STAND_DATA_DIR`,
`%LOCALAPPDATA%\Stand Logistics\data` e por fim `./data`. Copia-a (incluindo o WAL), aplica as migrações,
abre cada feira pela API da ficha e compara registos e totais de custos. O relatório
`tests/CURRENT-REAL-MIGRATION.json` só tem contagens e totais.

No `release.mjs`, não encontrar a base real é um erro: para lançar sem esta verificação é preciso
passar `--skip-migration` de propósito.

Se uma alteração funde ou remove dados de propósito, declara-o em `tools/migration-expectations.json`:

```json
[{ "type": "budget", "rule": "removed" }, { "type": "cost", "rule": "totals" }]
```

`removed` permite que registos desse tipo desapareçam; `totals` permite que os totais de custos mudem.
