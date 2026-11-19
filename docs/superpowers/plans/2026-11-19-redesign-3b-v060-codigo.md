# Redesign 3b · v0.60.0 — Código arrumado: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** Todo o código JS formatado com o Prettier e dentro das regras de estrutura (≤ 800 linhas, ≤ 200 caracteres), `tests/structure-legacy.json` com `files: {}`, nenhum teste a ler código-fonte como texto (fora de uma lista de testes de estrutura) — e nada muda para o utilizador.

**Arquitetura:** Primeiro tira-se uma "fotografia" do comportamento da v0.59 (APIs + HTML das páginas). Depois substituem-se os testes de texto por testes de comportamento/estrutura **antes** de formatar, para a formatação já entrar verde. A formatação é um commit mecânico. Depois partem-se as linhas longas e os 7 ficheiros grandes, área a área. No fim, nova fotografia e comparação.

**Tecnologia:** JS ESM (browser + Node 24), Prettier 3 (`node_modules/prettier`, `.prettierrc`: `singleQuote`, `printWidth: 110`), testes `tests/*-smoke.mjs` (`node:assert/strict`), e2e Playwright `tests/e2e/*.e2e.mjs` (helpers em `tests/e2e/helpers/`), grafo de imports em `tools/lib/import-graph.mjs`.

**Spec:** `docs/superpowers/specs/2026-11-19-redesign-3b-codigo-design.md` (ler tudo; as decisões marcadas valem).

Pasta: `D:\CODEX\StandLogistics\work\followup\StandLogistics_Development`, branch `redesign/3b-codigo`.

## Restrições globais

- **Nenhuma mudança de comportamento:** mesmos textos, atributos, classes, ids, ordem de elementos, rotas, respostas de API, ordem de registo das rotas, permissões, momento em que cada coisa aparece. No HTML gerado só pode mudar espaço em branco entre etiquetas (nunca dentro de `<pre>`, `<textarea>`, texto corrido entre elementos em linha, nem em HTML de e-mail/impressão — aí partir fora do texto visível ou com `'…' + '…'`).
- Bugs encontrados: **não corrigir**; anotar em `.superpowers/sdd/3b/para-v061.md` (ficheiro, linha, o que acontece).
- Sem dependências novas, sem passo de build novo; o browser carrega os módulos ES tal como estão no disco.
- Ficheiros novos: ≤ 800 linhas, linhas ≤ 200 caracteres, formatados com Prettier, nomes em inglês minúsculo com hífen, sem dependências circulares.
- `core.autocrlf=false`; manter o fim de linha de cada ficheiro. `.prettierrc` ganha `"endOfLine": "auto"` (Tarefa 3).
- `structure-legacy.json`: a lista de chaves só pode diminuir; um ficheiro sai da lista assim que cumpre as regras (o teste avisa "já cumpre as regras — retira-o").
- **Verde por tarefa:** cada tarefa acaba com `node tools/run-suite.mjs --fast` verde (`grep -c FAIL` = 0) e os e2e da área tocada verdes, corridos **um de cada vez** (`node tests/e2e/<nome>.e2e.mjs`). Antes de cada e2e verificar que não ficaram processos `chrome-headless-shell`/`node` de testes anteriores.
- Mensagens de commit em PT-PT, prefixo `refactor(3b):`, `style(3b):`, `test(3b):` ou `chore(3b):`, terminadas com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- A máquina tem pouca memória: nunca correr a suite completa com e2e dentro de uma tarefa (só na Tarefa 10).

## Pontos de atenção na revisão

1. **HTML com espaço significativo** (texto corrido, `<pre>`, `<textarea>`, e-mail de adjudicação, impressões, ficha de missão): um template partido não pode juntar nem separar palavras visíveis. A comparação de HTML das Tarefas 1/10 normaliza só espaços **entre** etiquetas, por isso apanha estes casos — confirmar em cada tarefa de linhas longas com `tools/compare-snapshots.mjs`.
2. **Utilizador só de leitura e utilizador admin:** as rotas partidas do servidor (Tarefa 5) mantêm `requireWrite`/`requireAdmin` exatamente onde estavam. Teste na Tarefa 5.
3. **Arranque:** nada do que aparece ao entrar (menu, Hoje, cabeçalho) pode passar a carregar à vez, e nenhum módulo hoje carregado à vez pode passar a carregar no arranque. Coberto pelo `lazy-boundaries-smoke` (Tarefa 2) e pelo limite gzip (Tarefa 3).
4. **Fachadas e reexports:** um módulo partido que deixe de exportar um nome usado por um `import()` dinâmico (ex.: `lazy-ui.js`, `loadUiModule`) só falha quando a página abre. A Tarefa 2 cria uma verificação de que todos os `import()` dinâmicos resolvem e os nomes usados existem.
5. **Rotas com a mesma condição em sítios diferentes** (`p.startsWith(...)` antes de `p === ...`): a ordem dos `if` no `api()` decide qual responde. Teste na Tarefa 5.

---

### Task 1 (Tarefa 1): Fotografia do comportamento

**Ficheiros:**
- Criar `tools/snapshot-behaviour.mjs` e `tools/compare-snapshots.mjs`.
- Pasta de trabalho (git-ignorada): `.superpowers/sdd/3b/` (criar; confirmar que `.superpowers/` está no `.gitignore` — se não estiver, acrescentar).

**Interfaces (produz):**
- `node tools/snapshot-behaviour.mjs --root <árvore do código> --data <pasta de dados> --out <ficheiro.json> [--demo]`:
  - copia a pasta de dados para uma pasta temporária (como `tools/lib/real-copy.mjs`), arranca o servidor **da árvore `--root`** numa porta livre (`tools/lib/spawn-server.mjs` ou equivalente com `cwd`/caminho de `--root`), com `STAND_TEST_AUTOCREATE_ADMIN=1`;
  - com `--demo`, começa numa base vazia e semeia com `seedDemoFair` (`tests/e2e/helpers/demo-fair.mjs`);
  - grava `{ api: { [rota]: json }, pages: { [chave]: html } }`;
  - `api`: GET `/api/money/overview`, `/api/areas/overview`, `/api/operations/command-center`, `/api/operations/today`, `/api/operations/snapshot`, `/api/procurement/overview`, `/api/dashboard`, `/api/analytics`, `/api/data-health`, `/api/automations/status`, `/api/search?q=` com 3 termos tirados dos nomes das 3 primeiras feiras;
  - `pages`: com Playwright, cada página do menu lateral (todas as entradas) e, para as 3 primeiras feiras, a ficha em cada separador de fase; guarda o `innerHTML` do contentor principal da página.
- `node tools/compare-snapshots.mjs <antes.json> <depois.json>` imprime as rotas/páginas diferentes. Antes de comparar o HTML, normaliza só espaço **entre** etiquetas (`>\s+<` → `><`) e no início/fim; texto dentro de elementos não é normalizado. Termina com código 1 se houver diferenças.
- Os dois scripts ficam fora da suite; não leem código-fonte (não são testes).

- [ ] **Passo 1:** Escrever os dois scripts.
- [ ] **Passo 2:** Criar uma árvore da v0.59.0 à parte: `git worktree add <scratch>/v059 v0.59.0` + junção `node_modules` (no Windows: `New-Item -ItemType Junction`).
- [ ] **Passo 3:** Correr 3 fotografias da árvore v0.59 para `.superpowers/sdd/3b/before-{real,stress,demo}.json`: base real (`tools/lib/real-data-dir.mjs`), base de stress de 3 anos (gerada como no `TESTAR-STRESS-3-ANOS.bat`, guardar a pasta em `.superpowers/sdd/3b/stress-data/` para reutilizar na Tarefa 10) e `--demo`.
- [ ] **Passo 4:** Correr de novo a fotografia real da mesma árvore e comparar com a primeira: **0 diferenças** (prova que a fotografia é determinística). Se houver diferenças por relógio (horas, "há X minutos"), mascará-las no `compare-snapshots` com uma lista explícita de padrões e documentá-la no topo do script.
- [ ] **Passo 5:** Commit dos dois scripts.

### Task 2 (Tarefa 2): Testes de texto → comportamento e estrutura (antes de formatar)

**Ficheiros:**
- Criar `tests/no-source-text-tests-smoke.mjs`, `tests/lazy-boundaries-smoke.mjs`.
- Modificar/apagar os testes que leem código-fonte de `public/`, `app/` ou `desktop/` (lista de partida: os 32 do §9 da spec + os que o `no-source-text-tests-smoke` encontrar).
- Possivelmente modificar e2e de `tests/e2e/` (acrescentar passos).

**Interfaces (produz):**
- `no-source-text-tests-smoke.mjs`: `const SOURCE_READERS = ['structure-budget-smoke.mjs', 'format-check-smoke.mjs', 'lazy-boundaries-smoke.mjs', 'no-source-text-tests-smoke.mjs', …]` (+ os que só verificam ligação de CSS no `index.html`/bundle, se houver). Para cada `tests/*.mjs` e `tests/e2e/*.mjs` fora da lista: falha se o texto contiver `readFileSync`/`readFile` e um caminho para `public/`, `app/` ou `desktop/` (literal `'public/…'`, `"app/…"`, ou `path.join(…, 'public'|'app'|'desktop', …)`, `new URL('../public/…')`). Ler `tests/e2e/helpers/*`, fixtures e JSON de dados não conta.
- `lazy-boundaries-smoke.mjs`, sobre `buildGraph`/`staticImports` de `tools/lib/import-graph.mjs` (acrescentar lá `dynamicImports(root, file)` se faltar):
  - conjunto dos módulos estáticos do arranque (`public/app.js`) **igual** a uma lista gravada no teste (`STARTUP_MODULES`, hoje: `public/app.js`, `public/modules/runtime-polish.js`, `public/modules/core-ui.js`, `public/modules/lazy-ui.js`, `public/modules/money-page/routes.js`, `public/modules/modal-host.js`) — a lista pode mudar nas Tarefas 5–9 só para acrescentar módulos **partidos de um destes** (anotar no commit);
  - cada página do registo de `lazy-ui.js` tem entrada e o ficheiro existe; cada `import()` dinâmico em `public/` resolve para um ficheiro existente; cada nome importado por um `import()` dinâmico com desestruturação (`const {x} = await import(…)`/`.then(m => m.x)`) é exportado pelo módulo alvo;
  - os módulos que os antigos `ui-domain-lazy-*`, `ui-core-slim-*`, `ui-lazy-runtime-*`, `ui-lifecycle-lazy-*` garantiam fora do arranque **não** são alcançáveis estaticamente a partir de `public/app.js` (lista explícita no teste, tirada desses testes antes de os apagar).

- [ ] **Passo 1:** Escrever `no-source-text-tests-smoke.mjs` e corrê-lo: FAIL com a lista completa dos testes que leem código. Guardar a lista em `.superpowers/sdd/3b/text-tests.md`.
- [ ] **Passo 2:** Escrever `lazy-boundaries-smoke.mjs` (passa já sobre o código atual).
- [ ] **Passo 3:** Para cada teste da lista, cada asserção que lê código segue a ordem do §4.2 da spec (coberta → apagar; função pura → importar e chamar; ecrã → passo num e2e da área; garantia de carregamento → já está no `lazy-boundaries-smoke`; detalhe sem efeito → apagar). Registar em `text-tests.md` uma linha por asserção: `teste › asserção → saída (teste que cobre)`. Asserções que leem dados gerados (HTML devolvido por uma função importada, JSON de API) ficam.
- [ ] **Passo 4:** Testes que ficam sem asserções são apagados. Testes que leiam código só para importar dinamicamente uma função ficam (não é texto).
- [ ] **Passo 5:** `node tests/no-source-text-tests-smoke.mjs` → PASS; suite `--fast` verde; e2e alterados verdes (um de cada vez).
- [ ] **Passo 6:** Prova de que os testes já não dependem da formatação: na cópia formatada da spec §9 (ou numa nova: worktree + `prettier --write` nos ficheiros antigos) correr a suite `--fast` com os testes novos copiados — só pode falhar o `structure-budget-smoke`. Apagar a cópia.
- [ ] **Passo 7:** Commit(s) por grupo de testes, com a saída de cada asserção apagada na mensagem.

### Task 3 (Tarefa 3): Formatação mecânica e novas medidas

**Ficheiros:**
- Modificar `.prettierignore` (sai todo o código JS/MJS/CJS de `app/`, `desktop/`, `public/`, `tools/`, `tests/`; ficam os `.css`, `styles.bundle.css`, `.html`, `docs/`, `tests/*.json`, `README.md`, `package.json`, `package-lock.json`, `node_modules/`, `build/`, `.claude/launch.json`), `.prettierrc` (+ `"endOfLine": "auto"`).
- Modificar todos os ficheiros JS que o Prettier reformatar.
- Modificar `tests/structure-budget-smoke.mjs`, `tests/structure-legacy.json`.
- Criar `tests/format-check-smoke.mjs`.

**Interfaces (produz):**
- `structure-legacy.json`: `startupGzipBaseline: <número>` em vez de `startupBytesBaseline`; `lines`/`bytes` de cada ficheiro antigo = valores pós-formatação; ficheiros que já cumprem as regras saem.
- Regra 3 do `structure-budget-smoke`: `startupGzip(root, 'public/app.js')` = `gzipSync(Buffer.concat(ficheiros do arranque ordenados por caminho)).length` (acrescentar a função a `tools/lib/import-graph.mjs`); limite `Math.floor(startupGzipBaseline * 1.1)`; mensagem `JS de arranque (gzip): X bytes > Y (referência Z + 10%)`.
- `format-check-smoke.mjs`: usa a API do Prettier (`prettier.check` + `resolveConfig` + `getFileInfo` com `ignorePath: '.prettierignore'`) sobre os `.js/.mjs/.cjs` de `app/ desktop/ public/ tools/ tests/` (sem `node_modules`, `.tmp-*`); falha com `Por formatar: <lista>`. Tem de demorar < 30 s.

- [ ] **Passo 1:** Escrever `format-check-smoke.mjs`; corrê-lo → FAIL (ficheiros por formatar).
- [ ] **Passo 2:** Commit A, só mecânico: `.prettierignore`, `.prettierrc`, `prettier --write` nos ficheiros que saem do ignore. Nenhuma outra mudança. Verificar com `git diff --stat` que só mudam ficheiros JS e os dois de configuração, e que `git diff -w --ignore-blank-lines` mostra só mudanças de aspas/vírgulas/parêntesis (amostra de 5 ficheiros).
- [ ] **Passo 3:** Commit B: nova regra 3 (gzip), `startupGzipBaseline` medido agora, `lines`/`bytes` regravados, ficheiros conformes retirados (esperados ~36 + os testes/tools).
- [ ] **Passo 4:** Suite `--fast` verde, incluindo `format-check-smoke`, `structure-budget-smoke`, `no-source-text-tests-smoke`, `lazy-boundaries-smoke`. e2e `screens-sweep` e `same-numbers` verdes.
- [ ] **Passo 5:** `node tools/snapshot-behaviour.mjs --root . --data <real> --out .superpowers/sdd/3b/after3-real.json` e `compare-snapshots before-real after3-real` → 0 diferenças.

### Task 4 (Tarefa 4): Servidor — linhas longas, `operations.mjs` e `intelligence.mjs`

**Ficheiros:** `app/*.mjs` (exceto `server.mjs`), `desktop/*.cjs`, `tools/*.mjs` ainda na lista; criar `app/operations-*.mjs` e `app/intelligence-*.mjs`.

**Interfaces:** `app/operations.mjs` e `app/intelligence.mjs` continuam a exportar exatamente os mesmos nomes (`operationalSnapshot`, `operationalCommandCenter`, `operationalTodayWorkspace`, `safeDeleteProjects`, `performOperationalAction`, `procurementLifecycleReport`, `procurementWorkspace`, `editionComparison`; `dataHealthReport`, `analyticsReport`) — como fachadas que reexportam, se for mais simples. Ajudantes repetidos (`n`, `s`, `norm`, `date`, `uniq`, `activeFair`, `fairStart`, `fairEnd`) podem ir para um `app/record-helpers.mjs` partilhado **só se forem idênticos** (comparar o corpo; `activeFair` é diferente em `area-overview.mjs` — não juntar).

- [ ] **Passo 1:** Partir `operationalCommandCenter`/`todayAgenda`/`procurement*`/`edition*` em módulos por grupo; `dataHealthReport` (≈565 linhas) em verificações por área (ex.: `intelligence-health-fairs.mjs`, `-people.mjs`, `-money.mjs`), mantendo a ordem dos `issue(...)` (a ordem do resultado conta).
- [ ] **Passo 2:** Partir as linhas longas de `app/`, `desktop/`, `tools/`. Retirar da lista os ficheiros conformes.
- [ ] **Passo 3:** Suite `--fast` verde; `compare-snapshots` real e stress (fotografia nova) → 0 diferenças nas rotas `api`.
- [ ] **Passo 4:** Commit(s).

### Task 5 (Tarefa 5): `app/server.mjs` em rotas por área

**Ficheiros:** `app/server.mjs`; criar `app/routes/*.mjs` e, se preciso, `app/server-context.mjs` (estado partilhado: `send`, `jsonRes`, `bad`, `readJson`, `auth`, `requireWrite`, `requireAdmin`, `okRoute`, `downloadTickets`, …) e `app/zip-stream.mjs` (crc32/zip/stream).

**Interfaces:** cada módulo de rotas exporta `async function handleXxxRoutes(ctx, { req, res, url, p, method })` que devolve `true` se respondeu. `api()` chama-os **pela ordem atual dos blocos `if`** (grupos contíguos: um grupo nunca junta blocos que hoje não estão seguidos). O caminho até à primeira rota (verificação de sessão, `loopback`, etc.) não muda.

- [ ] **Passo 1:** Teste novo `tests/server-routes-smoke.mjs` (servidor numa base temporária, como os smokes de API existentes): para cada rota de `'/api/…'` listada em `server.mjs` hoje (lista explícita no teste, ~70), um pedido sem sessão → o mesmo estado HTTP que hoje (gravar os estados esperados correndo o teste sobre o código atual antes de partir); com utilizador só de leitura, um `POST`/`PATCH` de escrita → 403 como hoje; com admin → `/api/users` 200.
- [ ] **Passo 2:** Correr o teste sobre o código atual → PASS (fixa o comportamento).
- [ ] **Passo 3:** Partir `server.mjs` (ficheiros ≤ 800 linhas; `server.mjs` fica com o arranque, `api()` como sequência de chamadas e o servidor HTTP). Linhas longas partidas.
- [ ] **Passo 4:** `server-routes-smoke` PASS; suite `--fast` verde; `compare-snapshots` real → 0 diferenças nas rotas `api`; e2e `side-panel`, `create-fair`, `money-page` verdes.
- [ ] **Passo 5:** Commit(s).

### Task 6 (Tarefa 6): Módulos do browser — linhas longas (exceto os 4 grandes)

**Ficheiros:** os `public/modules/*.js` ainda na lista, **exceto** `fair-project-ui.js`, `fair-quality-impact.js`, `procurement-ui.js` e `public/app.js` (Tarefas 7–9). ~65 ficheiros, ~300 linhas longas.

- [ ] **Passo 1:** Partir as linhas longas seguindo o §3.2 da spec, em 3 grupos com commit próprio: (a) ficha e áreas (`fair-*`, `travel-*`, `rooming-grid`, `support-vans-ui`, `cargo-damage-claims`, `subcontractor-timesheet`, `trip-adjudication-map`, `planning-team*`, `staffing-planning`, `capacity-*`, `worker-ui`, `workforce-qualifications`, `qualification-forecast`); (b) páginas (`command-ui`, `finance-ui`, `today-ui`, `alerts-ui`, `archive-ui`, `activity-ui`, `communications-ui`, `documents-ui`, `templates-ui`, `supplier-ui`, `settings-ui`, `setup-ui`, `data-*`, `imports-ui`, `bulk-*`, `invoice-radar`, `conflict-radar`); (c) o resto.
- [ ] **Passo 2:** Depois de cada grupo: retirar da lista os ficheiros conformes; suite `--fast` verde; `compare-snapshots` real e demo → diferenças **só** em páginas tocadas e só de espaço entre etiquetas (deve dar 0 com a normalização); `screens-sweep` verde.
- [ ] **Passo 3:** HTML de impressão e e-mail (`fair-printables`, `qr-share`, `fair-offline-briefcase`, ficha de missão, resumos): gerar o HTML antes/depois com um pequeno script de uso único (chamar as funções exportadas com os dados demo) e comparar byte a byte depois de normalizar `>\s+<`; anotar o resultado no commit.

### Task 7 (Tarefa 7): `fair-project-ui.js` partido

**Ficheiros:** `public/modules/fair-project-ui.js`; criar módulos em `public/modules/fair-page/` (ex.: `fair-page/forms/*.js` para formulários e janelas: necessidades de equipa, alojamento, viagem, equipa…; `fair-page/detail.js` para `openFairDetail` e o cabeçalho), ou nas pastas de área (`people/`, `transport/`, `money/`) quando o código for da área.

**Interfaces:** os nomes exportados hoje por `fair-project-ui.js` e usados por outros módulos (grep `from './fair-project-ui.js'` e `import('./fair-project-ui.js')`) continuam disponíveis em `fair-project-ui.js` (reexport). A lista de contexto desestruturado no topo (`const { $, $$, loadUiModule, … } = ctx`) passa para cada módulo novo só com o que ele usa.

- [ ] **Passo 1:** Partir em módulos ≤ 800 linhas, sem ciclos; linhas longas partidas.
- [ ] **Passo 2:** `lazy-boundaries-smoke` PASS (nenhum módulo novo no arranque); suite `--fast` verde; e2e `fair-tabs`, `fair-status-panel`, `people-board`, `rooming-grid`, `trip`, `transport-panel`, `money-section`, `clone-fair`, `screens-sweep` verdes (um de cada vez); `compare-snapshots` demo e real → 0 diferenças.
- [ ] **Passo 3:** Commit(s).

### Task 8 (Tarefa 8): `fair-quality-impact.js` e `procurement-ui.js` partidos

**Ficheiros:** os dois; módulos novos nas pastas de área (`transport/`, `money-page/`, `fair-page/`) ou ao lado.

**Interfaces:** mesmos exports nos dois ficheiros (reexport), incluindo os nomes usados por `lazy-ui.js` e `money-page/`.

- [ ] **Passo 1:** Partir em módulos ≤ 800 linhas; linhas longas partidas.
- [ ] **Passo 2:** `lazy-boundaries-smoke` PASS; suite `--fast` verde; e2e `money-page`, `freight-quote`, `truck-adjudication`, `cost-rubrics`, `screens-sweep` verdes; `compare-snapshots` demo e real → 0 diferenças.
- [ ] **Passo 3:** Commit(s).

### Task 9 (Tarefa 9): `public/app.js` partido

**Ficheiros:** `public/app.js`; módulos novos em `public/modules/app/` (ex.: `session.js`, `nav.js`, `records-cache.js`, `modal-helpers.js`, …).

**Interfaces:** o contexto que `app.js` passa às páginas (`ctx`/`window.*` usados pelos módulos) mantém os mesmos nomes. Código movido para módulos importados estaticamente acrescenta-os a `STARTUP_MODULES` no `lazy-boundaries-smoke` (anotar no commit); nada passa de estático para `import()` nem ao contrário.

- [ ] **Passo 1:** Partir em módulos ≤ 800 linhas, sem ciclos (a regra 4 verifica); linhas longas partidas.
- [ ] **Passo 2:** `structure-budget-smoke` PASS (limite gzip); `lazy-boundaries-smoke` PASS; suite `--fast` verde; e2e `nav-phases`, `side-panel`, `create-fair`, `screens-sweep`, `weekly-summary` verdes; `compare-snapshots` demo e real → 0 diferenças.
- [ ] **Passo 3:** Commit(s).

### Task 10 (Tarefa 10): Lista vazia, prova final e notas

**Ficheiros:** `tests/structure-legacy.json`, `release-notes/v0.60.0.txt`, `tools/audit-source.mjs` (se precisar de ajuste).

- [ ] **Passo 1:** `tests/structure-legacy.json` → `"files": {}`; `structure-budget-smoke` sem avisos.
- [ ] **Passo 2:** `node tools/audit-source.mjs` → 0 problemas (ajustar caminhos se partir ficheiros o afetou).
- [ ] **Passo 3:** Fotografias finais **no mesmo dia** que fotografias novas da árvore v0.59.0 (refazer as `before-*` se o dia mudou): real, stress e demo → `compare-snapshots` 0 diferenças nas três. Correr também `tools/compare-alerts.mjs` e `tools/compare-money-page.mjs` (sem diferenças).
- [ ] **Passo 4:** Suite completa (com e2e) verde, com memória virtual livre ≥ 3 GB (`(Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory/1MB`).
- [ ] **Passo 5:** `release-notes/v0.60.0.txt` (uma nota por linha, PT-PT, para o utilizador: "Arrumação interna do código, sem mudanças no funcionamento" e pouco mais). Apagar as worktrees temporárias. Commit.
