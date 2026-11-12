# Redesign 0 — Fundações: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** Dar ao Stand Logistics uma rede de segurança técnica (git, testes de comportamento, verificação de migração com dados reais, limites de estrutura) e lançá-la como v0.52.0 sem nenhuma diferença visível.

**Arquitetura:** Tudo acontece à volta da aplicação, não dentro dela: ferramentas em `tools/`, testes em `tests/` e `tests/e2e/`, dependências só de desenvolvimento. Os testes e2e arrancam o `app/server.mjs` real numa pasta temporária e conduzem a interface com o Playwright. A verificação de migração corre o servidor real sobre uma cópia da base de dados.

**Tecnologia:** Node 24 (ESM, `node:sqlite`, `node:test` não é usado — os testes são scripts que terminam com código ≠ 0 em falha, como os atuais), Playwright (Chromium), Prettier.

**Spec:** `docs/superpowers/specs/2026-11-12-redesign-0-fundacoes-design.md`

Pasta de trabalho de todos os comandos: `D:\CODEX\StandLogistics\work\followup\StandLogistics_Development`.

## Restrições globais

- Nenhuma alteração visível na aplicação. Única alteração permitida ao código da app: atributos `data-testid`.
- Erros reais descobertos: commit separado `fix: …`, mencionado nas notas da v0.52.0; se a correção mudar algo visível, parar e perguntar ao utilizador.
- Playwright e Prettier só em `devDependencies`; nada de `node_modules/` nem `tests/` no `.slupdate`.
- Testes e2e nunca usam a porta 3190 nem portas fixas: porta livre atribuída pelo sistema.
- Dados temporários em `tests/.tmp-e2e-*`; apagados no fim salvo `STAND_KEEP_TEST_DATA=1`.
- Relatório da migração real só com contagens e totais (sem nomes, e-mails ou textos).
- Limites: módulo ≤ 800 linhas; linha ≤ 200 caracteres (exceto linhas com URL ou `data:`/base64); JS de arranque ≤ valor medido na v0.51.0 × 1,10.
- Mensagens de commit, nomes de testes, saídas de consola e documentação em PT-PT.
- Ficheiros novos formatados com Prettier; ficheiros antigos não são reformatados.

## Pontos de atenção na revisão

1. **Base real em uso durante a cópia** (programa aberto, ficheiros `-wal`/`-shm` presentes) → a cópia tem de incluir as escritas ainda no WAL; garantido por usar `backup()` de `node:sqlite`. Teste na Tarefa 7.
2. **Caminhos com espaços e acentos** (`C:\Users\…\AppData\Roaming\Stand Logistics\data`, feiras com "ç/ã") → nada pode partir. Teste na Tarefa 7 (pasta temporária com espaço e acento) e fixtures com nomes acentuados na Tarefa 2.
3. **Máquina sem Chromium do Playwright** → `--fast` tem de funcionar; a suite completa falha com mensagem clara "Corre: npx playwright install chromium". Teste na Tarefa 2.
4. **Testes antigos com portas fixas a correr ao mesmo tempo** → os e2e correm em série depois dos testes antigos e usam porta livre. Garantido no `run-suite.mjs` (Tarefa 2).
5. **`node_modules/` acabado de aparecer a entrar no pacote** → o `prepare-release.mjs` tem de o excluir. Teste na Tarefa 9.

---

### Tarefa 1: Git e ponto de partida v0.51.0

**Ficheiros:**
- Criar: `.gitignore`, `tools/verify-baseline.mjs`

**Interfaces:**
- Produz: repositório git com tag `v0.51.0` em `main` e branch `redesign/0-fundacoes`.

- [ ] **Passo 1:** Escrever `tools/verify-baseline.mjs <caminho.slupdate>`: lê o JSON, compara cada `files[].path` (`dataBase64`) com o ficheiro no disco (mesma lógica do bloco "Validação" do `tools/release.mjs`), imprime `IGUAL: n ficheiros` ou a lista `DIFERENTE: <path>` / `EM FALTA: <path>`, e sai com código 1 se houver diferenças.
- [ ] **Passo 2:** Correr `node tools/verify-baseline.mjs ../../../outputs/StandLogistics_v0.51.0.slupdate`. Esperado: `IGUAL: 126 ficheiros`. Se houver diferenças, **parar e mostrar a lista ao utilizador** (ele decide a versão de partida).
- [ ] **Passo 3:** Criar `.gitignore` com exatamente: `node_modules/`, `build/`, `data/`, `backups/`, `updates/`, `tests/.tmp-*`, `*.db`, `*.db-wal`, `*.db-shm`, `*.log`, `tests/CURRENT-*.json`.
- [ ] **Passo 4:** `git init -b main`; `git add -A`; confirmar com `git status --short | grep -E "\.db|data/|build/"` que nada disso aparece (saída vazia).
- [ ] **Passo 5:** Commit `chore: ponto de partida v0.51.0` (inclui `docs/superpowers/` com spec e plano); `git tag v0.51.0`; `git switch -c redesign/0-fundacoes`.

---

### Tarefa 2: Infraestrutura e2e + fluxo 1 (Criar feira)

**Ficheiros:**
- Modificar: `package.json` (`devDependencies`: `playwright` — a biblioteca, não o executor `@playwright/test`, porque os testes continuam a ser scripts simples — e `prettier`), `tools/run-suite.mjs`
- Criar: `.prettierrc` (`{"singleQuote":true,"printWidth":110}`), `.prettierignore` (todos os ficheiros existentes em `public/`, `app/`, `desktop/`, `tools/`, `tests/` à data, gerado com uma lista — os novos ficam fora dela), `tests/e2e/helpers/server.mjs`, `tests/e2e/helpers/session.mjs`, `tests/e2e/helpers/fixtures.mjs`, `tests/e2e/create-fair.e2e.mjs`

**Interfaces:**
- Produz (`helpers/server.mjs`):
  - `startServer({name: string}) → Promise<{baseUrl: string, apiUrl: string, dataDir: string, login: {email, password}, stop: () => Promise<void>}>` — porta livre (abrir `net.createServer().listen(0)` para obter a porta e fechar), pasta `tests/.tmp-e2e-<name>`, env igual a `tests/activity-api-smoke.mjs` (STAND_PORT, STAND_HOST=127.0.0.1, STAND_TEST_AUTOCREATE_ADMIN=1, STAND_DATA_DIR, STAND_BACKUP_DIR, STAND_LOGIN_FILE, STAND_DISABLE_EXTERNAL_BACKUP=1), espera por `GET /api/health`, lê o login de `login.txt`. `stop()` mata o processo e apaga a pasta (salvo `STAND_KEEP_TEST_DATA=1`).
- Produz (`helpers/session.mjs`):
  - `apiClient(server) → Promise<{call(path, {method?, json?}) → Promise<any>, token: string}>` — mesmo contrato do `call` de `activity-api-smoke.mjs`.
  - `openApp(server, {width=1366, height=768}={}) → Promise<{browser, page, consoleErrors: string[], close()}>` — lança Chromium, entra pelo ecrã de login, espera pelo `#nav`; recolhe `console` de nível `error` e `pageerror` em `consoleErrors`. Se o Chromium não existir, lança `Error('Chromium do Playwright em falta. Corre: npx playwright install chromium')`.
  - `e2e(name, fn)` — envolve o teste: imprime `PASS <name>`/`FAIL <name>`, garante `close()`/`stop()` em `finally`, `process.exitCode=1` em falha.
- Produz (`helpers/fixtures.mjs`):
  - `createFair(client, overrides?) → Promise<fairRecord>` — POST `/records/fair` com `{name:'Feira Ação Teste', city:'Lisboa', state:'Em preparação', start:<hoje+30>, end:<hoje+33>, ...overrides}`.
  - `createWorker(client, overrides?)`, `createSupplier(client, overrides?)` — mesmo padrão (`/records/worker`, `/records/supplier`; consultar campos obrigatórios em `public/modules/worker-ui.js` e `supplier-ui.js`).
- `run-suite.mjs`: depois de `tests/*.mjs`, corre `tests/e2e/*.e2e.mjs` em série; flag `--fast` salta a pasta `e2e`. Cada resultado continua a ir para `tests/CURRENT-SUITE.json`.

- [ ] **Passo 1:** `npm install -D playwright prettier` e `npx playwright install chromium`. Confirmar que `package.json` só ganhou `devDependencies`.
- [ ] **Passo 2:** Escrever `tests/e2e/create-fair.e2e.mjs`: abrir a app, clicar `+ Novo` → Nova Feira, preencher nome "Feira Ação Teste", país/cidade/recinto pela lista (`bindComboFields`), um horário de Montagem, gravar. Asserções: `client.call('/records/fair')` contém um registo com esse nome; a página Feiras mostra o nome; a página Hoje mostra o nome; `consoleErrors` vazio.
- [ ] **Passo 3:** Correr `node tests/e2e/create-fair.e2e.mjs`. Esperado: falha (helpers ainda não existem).
- [ ] **Passo 4:** Implementar os três helpers. Onde um seletor só se consegue por texto ou estrutura frágil, acrescentar `data-testid` ao HTML gerado (ex.: `data-testid="fair-form-save"`).
- [ ] **Passo 5:** Correr de novo. Esperado: `PASS Criar feira`.
- [ ] **Passo 6:** Teste do ponto de atenção 3: correr com `PLAYWRIGHT_BROWSERS_PATH=<pasta vazia>` — esperado: FAIL com a mensagem "Chromium do Playwright em falta…". E `node tools/run-suite.mjs --fast` — esperado: não corre nenhum `*.e2e.mjs`.
- [ ] **Passo 7:** `npx prettier --check tests/e2e tools/verify-baseline.mjs` passa. Commit `test: infraestrutura e2e e fluxo Criar feira`.

---

### Tarefa 3: Fluxos 2 e 3 (Adjudicar camião, Cotação de frete)

**Ficheiros:** Criar `tests/e2e/truck-adjudication.e2e.mjs`, `tests/e2e/freight-quote.e2e.mjs`

**Interfaces:** Consome `startServer`, `apiClient`, `openApp`, `e2e`, `createFair`, `createSupplier` (Tarefa 2).

- [ ] **Passo 1:** `truck-adjudication.e2e.mjs`, dois casos:
  - "Adjudicar camião com valor": na ficha da Feira, secção Transportes, criar camião com transportador (fornecedor de fixture), valor 2650, "✓ Adjudicar". Asserções pela API: existe custo com valor 2650 ligado ao camião na rubrica de transporte (ver `syncEntityAdjudicationCost`); a alínea "Contratação e adjudicação de Camião efetuada" da Capa tem estado concluído; existe tarefa cujo título começa por "Pedir matrícula do reboque e contacto do motorista — " com prazo = hoje+2.
  - "Adjudicar camião a 0 € é recusado": o ecrã mostra "Indica o valor (€) para adjudicar e lançar em Custos." e não há custo nem estado Adjudicado.
- [ ] **Passo 2:** `freight-quote.e2e.mjs`: cotação de 1000 € com sobretaxa 10 % → "Adjudicar" abre o quadro com 1100 → "✓ Adjudicar e abrir e-mail" (intercetar `mailto:` com `page.route`/`page.on('popup')` para não abrir cliente). Asserção: custo de 1100 na Feira.
- [ ] **Passo 3:** Correr ambos; esperado `PASS`. Uma falha que seja erro real da app → commit separado `fix:` (ver restrições globais).
- [ ] **Passo 4:** Commit `test: e2e de adjudicação de camião e cotação de frete`.

---

### Tarefa 4: Fluxos 4 e 5 (Nova Deslocação, Quadro de quartos)

**Ficheiros:** Criar `tests/e2e/trip.e2e.mjs`, `tests/e2e/rooming-grid.e2e.mjs`

**Interfaces:** Consome os helpers da Tarefa 2 e `createWorker`.

- [ ] **Passo 1:** `trip.e2e.mjs`: dois trabalhadores (um com nome "João Conceição"); Nova Deslocação com voo de ida e volta, hotel e rent-a-car; adjudicar os três com valores 400 / 600 / 150. Asserções: custos de 400 em Viagens, 600 em Hotel, 150 em Despesas de Mobilidade; os passageiros do voo têm estado "Emitida".
- [ ] **Passo 2:** `rooming-grid.e2e.mjs`: alojamento na ficha, + Twin com os dois trabalhadores, valor do quarto 300, + Single valor 200, sair do campo. Asserção pela API: `accommodation.rooms[].price` = 300 e 200, `costAmount` = 500; recarregar a página e confirmar que o quadro mostra os mesmos valores.
- [ ] **Passo 3:** Correr; esperado `PASS`. Commit `test: e2e de deslocação e quadro de quartos`.

---

### Tarefa 5: Fluxos 6, 7 e 8 (Duplicar, Apuramento, Resumo semanal)

**Ficheiros:** Criar `tests/e2e/clone-fair.e2e.mjs`, `tests/e2e/cost-rubrics.e2e.mjs`, `tests/e2e/weekly-summary.e2e.mjs`

- [ ] **Passo 1:** `clone-fair.e2e.mjs`: feira com voo e hotel adjudicados (via API); Duplicar Edição com "Viagens & Alojamento" e novo início = início + 365 dias. Asserções: nova feira com datas +365; voo com datas +365, passageiros "Por tratar", sem valor; hotel com `rooms[].dates` +365 e sem `price`; nenhum registo da nova feira em estado Adjudicado.
- [ ] **Passo 2:** `cost-rubrics.e2e.mjs`: feira com custo de 2650 em transporte; Apuramento → "📊 Exportar Excel" (capturar `download`): CSV contém `2650` na linha da rubrica e o total; "🖨️ Imprimir" (substituir `window.print` por um stub antes do clique): a janela/folha gerada contém "2 650" e não há `consoleErrors`.
- [ ] **Passo 3:** `weekly-summary.e2e.mjs` (só API, sem browser): feira a 20 dias sem equipa; `GET /api/automations/weekly-preview` contém o nome da feira e pelo menos uma linha de "o que falta".
- [ ] **Passo 4:** Correr os três; esperado `PASS`. Commit `test: e2e de duplicação, apuramento e resumo semanal`.

---

### Tarefa 6: Varrimento dos ecrãs

**Ficheiros:** Criar `tests/e2e/screens-sweep.e2e.mjs`, `tests/e2e/helpers/demo-fair.mjs`

**Interfaces:**
- Produz `seedDemoFair(client) → Promise<{fairId}>` — feira com stand, 2 trabalhadores, camião adjudicado, voo, hotel com quartos, custo e tarefa (reutilizar fixtures).

- [ ] **Passo 1:** Escrever o teste: para cada largura em `[1366, 1024]` (altura 768): ler `[data-page]` do `#nav`, abrir cada página; depois abrir a ficha da feira de demonstração e clicar em cada botão da ficha que abre janela (incluindo os do menu "Mais ▾", exceto Encerrar/Duplicar/Operações em massa e tudo o que grava ou apaga), fechar cada janela. Em cada ecrã/janela verificar:
  - `consoleErrors` vazio;
  - `document.documentElement.scrollWidth <= innerWidth`;
  - `document.body.innerText` não contém `undefined`, `NaN` nem `(s)`;
  - nenhum `button` visível com `scrollWidth > clientWidth + 1`.
  Em falha, a mensagem diz a largura, o ecrã/botão e a regra.
- [ ] **Passo 2:** Correr. Cada achado é investigado: erro real da app → `fix:` separado (perguntar se for visível); falso positivo → afinar a regra no teste, com comentário a explicar.
- [ ] **Passo 3:** Esperado `PASS`. Commit `test: varrimento automático dos ecrãs a 1366 e 1024 px`.

---

### Tarefa 7: Verificação da migração com dados reais

**Ficheiros:** Criar `tools/verify-real-migration.mjs`, `tools/lib/migration-snapshot.mjs`, `tools/migration-expectations.json` (`[]`), `tests/real-migration-tool-smoke.mjs`

**Interfaces:**
- `tools/lib/migration-snapshot.mjs`:
  - `snapshot(dbFile: string) → {counts: {[type]: number}, ids: string[], invalidJson: string[], costsByFair: {[fairId]: {[rubric]: number}}, rooms: number, passengers: number, attachments: number}` — abre com `DatabaseSync` em modo só leitura; lê `records` e `attachments` diretamente.
  - `compare(before, after, expectations: Array) → string[]` — lista de problemas em PT-PT (`Registo em falta: <id>`, `Total de custos alterado: <fairId>/<rubrica> <a> → <b>`, `JSON inválido: <id>`); expectativas declaradas suprimem as diferenças que descrevem.
- `tools/verify-real-migration.mjs [--data <pasta>]`:
  1. Pasta de dados: `--data` → `STAND_DATA_DIR` → `%APPDATA%\Stand Logistics\data` (se existir) → `./data`. Sem `stand-logistics.db`: imprime `AVISO: base de dados real não encontrada — verificação saltada`, sai 0.
  2. Copia com `backup()` de `node:sqlite` para `os.tmpdir()/sl-migracao-<timestamp>/data/stand-logistics.db`.
  3. `snapshot` antes.
  4. Na cópia, insere um utilizador admin temporário (mesma forma que `ensureAdmin` em `app/db.mjs`, importando `hashPassword` de `app/security.mjs`) e arranca `app/server.mjs` com `STAND_DATA_DIR` na cópia e porta livre (reutilizar a lógica de `tests/e2e/helpers/server.mjs`, movendo a parte "arrancar processo + porta livre" para `tools/lib/spawn-server.mjs` e fazendo o helper e2e usá-la). O arranque corre `runAppMigrations()`.
  5. Para cada feira: `GET /api/records/fair/<id>` e o pedido que a ficha faz ao abrir (ver `public/modules/fair-project-ui.js`) — falha se algum não for 200.
  6. Pára o servidor, remove o admin temporário, `snapshot` depois, `compare`.
  7. Escreve `tests/CURRENT-REAL-MIGRATION.json` (`{checkedAt, ok, counts, problems}` — `problems` sem nomes; ids são aceitáveis), apaga a pasta temporária, sai 1 se `problems` não estiver vazio.
- [ ] **Passo 1:** Escrever `tests/real-migration-tool-smoke.mjs` com três casos sobre bases sintéticas criadas pelo próprio teste numa pasta `tests/.tmp-real-migração com espaço/`:
  - base com 2 feiras, custos e um registo ainda só no WAL (abrir sem fechar, `PRAGMA journal_mode=WAL`) → `ok: true`, contagens incluem o registo do WAL;
  - `compare` com um id removido e um total alterado → as duas mensagens exatas;
  - `--data` para pasta sem base → saída 0 e texto `AVISO: base de dados real não encontrada`.
- [ ] **Passo 2:** Correr; esperado FAIL (ferramenta não existe).
- [ ] **Passo 3:** Implementar `migration-snapshot.mjs`, `spawn-server.mjs` e `verify-real-migration.mjs`.
- [ ] **Passo 4:** Correr o teste; esperado `PASS`. Correr `node tools/verify-real-migration.mjs` sobre os dados reais; esperado `ok: true`. Confirmar à mão que o relatório não tem nomes.
- [ ] **Passo 5:** Commit `feat(ferramentas): verificação da migração com cópia dos dados reais`.

---

### Tarefa 8: Limites de estrutura

**Ficheiros:**
- Criar: `tests/structure-budget-smoke.mjs`, `tests/structure-legacy.json`, `tools/lib/import-graph.mjs`
- Modificar: `tests/runtime-batch-v03929-smoke.mjs`, `tests/ui-experience-v03935-smoke.mjs`, `tests/ui-final-performance-v03934-smoke.mjs`, `tests/ui-foundation-v040-smoke.mjs`, `tests/ui-session-performance-v03933-smoke.mjs` (retirar só as asserções de 42000 / 125000 / 22000 / 50100)

**Interfaces:**
- `import-graph.mjs`: `buildGraph(entries: string[]) → Map<file, string[]>` (imports relativos estáticos, `import … from './x.js'`; ignora `import()` dinâmico); `startupBytes(entry: 'public/app.js') → number` (soma transitiva dos estáticos); `findCycles(graph) → string[][]`.
- `structure-legacy.json`: `{"startupBytesBaseline": <medido>, "files": {"public/modules/fair-project-ui.js": {"lines": 470, "bytes": 120239}, …}}`.

- [ ] **Passo 1:** Escrever o teste com as 4 regras da spec (secção 5), incluindo: ficheiro na lista não pode crescer em bytes; ficheiro que deixa de violar regras 1/2 e continua na lista → aviso (não falha) a pedir para o retirar; o teste guarda a lista de ficheiros da versão do commit `v0.51.0` (`git show v0.51.0:tests/structure-legacy.json` não existe → usar a primeira versão do próprio ficheiro: `git log --diff-filter=A --format=%H -- tests/structure-legacy.json`) e falha se a lista atual tiver um ficheiro que essa não tem.
- [ ] **Passo 2:** Gerar `structure-legacy.json` com um script único (não guardado) que mede todos os `.js/.mjs/.cjs` de `public/`, `app/`, `desktop/`, `tools/` que violam a regra 1 ou 2; medir `startupBytesBaseline`.
- [ ] **Passo 3:** Correr; esperado PASS. Teste de regressão manual: acrescentar 1 byte a `public/app.js` → FAIL "public/app.js cresceu"; reverter.
- [ ] **Passo 4:** Retirar as 4 asserções de bytes dos 5 testes antigos; correr esses 5; esperado PASS.
- [ ] **Passo 5:** `npx prettier --check` aos ficheiros novos. Commit `test: limites de estrutura substituem limites de bytes`.

---

### Tarefa 9: Release, suite e documentação dos testes

**Ficheiros:**
- Modificar: `tools/release.mjs`, `tools/prepare-release.mjs`
- Criar: `tests/README.md`, `tests/release-guards-smoke.mjs`

**Interfaces:** Consome `tools/verify-real-migration.mjs` (Tarefa 7), `run-suite.mjs --fast` (Tarefa 2).

- [ ] **Passo 1:** Escrever `tests/release-guards-smoke.mjs`:
  - importar a lista de ficheiros que o `prepare-release.mjs` empacota (extrair a função de seleção para exportável, sem mudar o comportamento) e afirmar que nenhum caminho começa por `node_modules/`, `tests/`, `docs/` nem `.git/`;
  - correr `node tools/release.mjs 9.9.9` num diretório git com alteração não guardada (cópia mínima em `tests/.tmp-release-guard`) → sai ≠ 0 com `Há alterações por guardar no git`, e nenhum ficheiro de versão foi alterado.
- [ ] **Passo 2:** Correr; esperado FAIL.
- [ ] **Passo 3:** `release.mjs`: (a) primeiro passo = `git status --porcelain` vazio, senão erro `Há alterações por guardar no git — faz commit antes do release.`; (b) depois da suite, `node tools/verify-real-migration.mjs`; falha → pára; aviso "não encontrada" → guarda e imprime no fim `⚠ Migração não verificada com dados reais`; (c) após copiar para `outputs`: `git commit -am "release: vX.Y.Z"` (sobe de versão) e `git tag vX.Y.Z`. `prepare-release.mjs`: excluir `node_modules/`, `docs/`, `.git/`, `.prettierrc`, `.prettierignore`, `.gitignore`.
- [ ] **Passo 4:** Correr; esperado PASS.
- [ ] **Passo 5:** `tests/README.md` (PT-PT): como correr (`run-suite`, `--fast`, um teste isolado), pastas, regra dos testes de texto ("quando mexeres no código que um teste de texto verifica, apaga-o e passa o comportamento para um teste e2e ou de API"), limites de estrutura e como sair da lista de ficheiros antigos, `migration-expectations.json`.
- [ ] **Passo 6:** Commit `feat(release): exige git limpo, verifica migração real e cria tag`.

---

### Tarefa 10: Lançamento v0.52.0

- [ ] **Passo 1:** Parar a instância de revisão (porta 3190) se estiver a correr. `node tools/run-suite.mjs`; esperado: tudo PASS, incluindo e2e e estrutura.
- [ ] **Passo 2:** Criar `release-notes/v0.52.0.txt` com `Melhorias internas de fiabilidade; sem alterações visíveis.` e, por linha, cada correção `fix:` feita nas Tarefas 3–6 descrita para o utilizador. Commit `docs: notas da v0.52.0`.
- [ ] **Passo 3:** `git switch main && git merge --no-ff redesign/0-fundacoes`.
- [ ] **Passo 4:** `node tools/release.mjs 0.52.0`. Esperado: suite PASS, migração real ok (ou aviso visível), pacote validado, `.slupdate` + SHA256SUMS em `outputs/`, tag `v0.52.0`. Confirmar com `git tag` e `ls ../../../outputs | grep 0.52.0`.
- [ ] **Passo 5:** Confirmar que o pacote não contém `node_modules/`, `tests/` nem `docs/` (`node -e` a ler `files[].path`).
- [ ] **Passo 6:** Acrescentar ao `D:\CODEX\StandLogistics\ESTADO-PROJETO.md` a secção "### 26. Redesign — Subprojeto 0 (Fundações) e lançamento da v0.52.0" com: git (local, sem remoto, tags), testes e2e e varrimento, verificação da migração real (resultado), limites de estrutura, correções encontradas, pacote (ficheiros, bytes, SHA256), e o que fica para o subprojeto 1.
