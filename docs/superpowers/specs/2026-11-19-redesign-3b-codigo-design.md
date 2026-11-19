# Redesign — Subprojeto 3b: Código arrumado (v0.60.0)

Data: 19 de novembro de 2026 · Versão de partida: v0.59.0 · Versão de saída: v0.60.0

## 1. Enquadramento

Segunda etapa do subprojeto 3 (Transversais e limpeza, secção 31 do ESTADO-PROJETO; a 3a foi a v0.59). As áreas já têm modelos puros (`fair-status`, `money`, `people`, `transport`) e as páginas leem-nos. Falta a limpeza técnica.

O utilizador pediu para avançar sem paragens e rever no fim. As decisões marcadas **[decisão minha]** ficam para ele rever na entrega.

**Divisão do que falta do subprojeto 3 [decisão minha]:**
- **v0.60 (esta spec): código arrumado, sem mudar comportamento.** Formatação, ficheiros antigos partidos, testes de texto substituídos, `tests/structure-legacy.json` vazio. A prova é "os mesmos números, os mesmos ecrãs".
- **v0.61 (spec própria, depois): o que se vê.** CSS (estilos em linha → classes, `styles.css` partido, tema coerente), acessibilidade (separadores, foco, `aria-modal`), os pendentes "Para depois" das secções 33, 35 e 37, revisão geral do redesign com o utilizador e, se ele quiser, um Setup.exe.
- Razão: misturar uma reorganização que não pode mudar nada com mudanças visíveis tira a prova mais forte que esta etapa tem (comparar antes/depois). E fazer o CSS e a acessibilidade antes de partir os ficheiros obrigaria a mexer duas vezes no mesmo código.

### Problema (hoje, v0.59.0)

- **109 ficheiros antigos** em `tests/structure-legacy.json` estão isentos das regras de estrutura (módulo ≤ 800 linhas, linha ≤ 200 caracteres) e listados no `.prettierignore`. Muitos estão escritos em linhas muito compridas (ex.: `fair-project-ui.js` tem 407 linhas e 80 KB; `app/server.mjs` 307 linhas e 56 KB).
- Medido nesta sessão, formatando-os com o Prettier do projeto (`singleQuote`, `printWidth: 110`):
  - **36 ficam logo dentro das regras**;
  - sobram **442 linhas com mais de 200 caracteres**, quase todas HTML dentro de templates (`` `<div class=…>…` ``), que o Prettier não parte;
  - **7 ficam com mais de 800 linhas**: `app/server.mjs` (1989), `public/modules/fair-project-ui.js` (1888), `public/app.js` (1779), `public/modules/fair-quality-impact.js` (1074), `app/intelligence.mjs` (910), `app/operations.mjs` (867), `public/modules/procurement-ui.js` (815).
- **Muitos testes antigos verificam texto exato do código** (ex.: `app.includes('disposeUiPages();closeModal(false)')`, `src.includes("toggle.addEventListener('mousedown', e => e.preventDefault())")`). Partem com qualquer formatação ou mudança de sítio, e não provam comportamento.
- **O limite do JS de arranque** (`structure-budget-smoke`, regra 3) mede bytes do código-fonte: hoje 54 090 para um limite de 55 023. Só a formatação leva-o a 64 968 bytes, sem mudar uma linha de lógica. Em gzip passa de 17 338 para 18 593 (+7 %).

### Objetivo e critério de sucesso

1. **`tests/structure-legacy.json` fica com `files: {}`** e o `.prettierignore` deixa de listar código-fonte (`app/`, `desktop/`, `public/` JS, `tools/`, `tests/*.mjs`).
2. **Todo o código JS/MJS/CJS passa em `prettier --check`**, verificado por um teste novo (§5).
3. **Nenhum teste lê o código-fonte como texto para verificar comportamento**, exceto uma lista curta e explícita de testes de estrutura (§4), verificado por um teste novo.
4. **Nada muda para o utilizador:** mesmos ecrãs, mesmos números, mesmos alertas, mesmas APIs, mesmo formato de dados (§6).
5. Suite completa verde; sai por `.slupdate` com migração real verificada.

### Fora de âmbito [decisão minha]

- CSS e `public/styles/*.css` (ficam para a v0.61; o `.prettierignore` continua a ignorar os `.css` e o `styles.bundle.css`).
- Ficheiros de dados e documentos no `.prettierignore` (`docs/`, `tests/*.json`, `README.md`, `package.json`): ficam como estão.
- Qualquer correção de bug, mesmo pequena, encontrada durante a limpeza: fica anotada para a v0.61 (exceto se um teste já falhar por causa dela na v0.59 — não deve acontecer).
- `public/index.html` e `public/field.html`: só se forem precisos para o critério 1 (não são módulos JS; ficam no `.prettierignore`).

## 2. Abordagens consideradas

1. **Tudo numa v0.60** (código, CSS, acessibilidade, pendentes, revisão final). Demasiado para uma versão e mistura "nada muda" com "muda o ecrã" — rejeitada.
2. **Duas versões: código primeiro (v0.60), ecrã depois (v0.61)** — escolhida [decisão minha], pelas razões do §1.
3. **Ecrã primeiro, código depois.** Resultados visíveis mais cedo, mas o CSS e a acessibilidade seriam feitos dentro dos ficheiros que depois são partidos — rejeitada.

Dentro da v0.60, para as linhas longas:
- **(a) partir à mão cada template** em várias linhas/funções pequenas — escolhida;
- (b) relaxar a regra das 200 colunas para templates — rejeitada: o objetivo do redesign é a regra valer para todos;
- (c) passar o HTML para ficheiros `.html` com um motor de templates — rejeitada: muda a arquitetura e o arranque.

## 3. Formatação e ficheiros partidos

### 3.1 Ordem de trabalho

1. **Formatação mecânica primeiro, num commit só** (`style: prettier nos ficheiros antigos`), sem qualquer outra mudança de lógica: retirar do `.prettierignore` os ficheiros de código, correr `prettier --write` neles, e **regravar em `structure-legacy.json` os `lines`/`bytes` de cada ficheiro com os valores pós-formatação** (a referência "não pode crescer" passa a ser o ficheiro formatado; a lista de chaves continua a só poder diminuir) [decisão minha]. Este commit tem de ser 100 % mecânico, para se poder rever por amostragem.
- **Verde por tarefa, não por commit** [decisão minha]: dentro de uma tarefa do plano os commits podem deixar testes vermelhos (ex.: formatação num commit, testes corrigidos no seguinte), mas cada tarefa acaba com a suite `--fast` verde e os e2e da área tocada verdes.
2. **Corrigir os testes que partem com a formatação** (§4) — no mesmo passo ou logo a seguir, antes de partir ficheiros, para a suite voltar ao verde com o código só formatado.
3. **Re-baseline do arranque** (§3.4) sobre o código formatado.
4. **Partir as linhas longas** ficheiro a ficheiro (grupos de ficheiros por área).
5. **Partir os 7 ficheiros grandes** (§3.3).
6. Remover cada ficheiro de `structure-legacy.json` assim que cumprir as regras (o teste já avisa "já cumpre as regras — retira-o").

### 3.2 Linhas longas (templates HTML)

- Partir o HTML do template em várias linhas do próprio template literal, ou em pequenas funções `xxxHtml(...)` locais quando o bloco tem significado próprio (cabeçalho, linha de tabela, botão de ações).
- **O HTML gerado pode mudar só em espaços em branco entre etiquetas.** Não pode mudar texto, atributos, ordem de elementos, classes ou ids. Atenção a sítios onde o espaço conta: dentro de `<pre>`, `<textarea>`, texto corrido entre elementos em linha (`<b>a</b> <i>b</i>`) e HTML de e-mail/impressão — aí, partir a linha **fora** do texto visível (entre etiquetas de bloco) ou com concatenação (`'…' + '…'`).
- Strings não-HTML longas (mensagens, regex, listas de campos) partem-se por concatenação ou arrays.
- Linhas com `http(s)://` ou `data:` continuam isentas (regra existente).

### 3.3 Os 7 ficheiros grandes

Partir por responsabilidade em módulos com ≤ 800 linhas, mantendo os mesmos exports públicos onde outros ficheiros os importam (o ficheiro original pode ficar como fachada que reexporta, se isso evitar mexer em muitos importadores). Regras:
- **Sem dependências circulares** (a regra 4 já o verifica).
- **`public/app.js` e o arranque:** o código que sai de `app.js` para módulos importados estaticamente conta para o arranque como antes. Preferir mover para módulos já carregados à vez (`lazy-ui.js`) o que não é preciso ao arrancar, mas **sem mudar o momento em que algo aparece no ecrã** (ex.: nada que hoje está visível ao entrar pode passar a carregar depois).
- **`app/server.mjs`:** as rotas agrupam-se por área em `app/routes/*.mjs` (ex.: registos, ficheiros/anexos, cópias/restauro, atualizações, dinheiro/áreas, definições/utilizadores), cada um com uma função `registerXxxRoutes(ctx)` ou equivalente ao padrão que o servidor já usar. A ordem de registo das rotas e o tratamento de erros/permissões não podem mudar.
- **`app/operations.mjs`, `app/intelligence.mjs`:** partir por função exportada/grupo (ex.: `operations-command.mjs`, `operations-procurement.mjs`).
- **`fair-project-ui.js`, `fair-quality-impact.js`, `procurement-ui.js`:** seguir as pastas que o redesign já criou (`fair-page/`, `transport/`, `money-page/`, `people/`): formulários e janelas da ficha vão para `fair-page/forms/*.js` ou para a pasta da área a que pertencem.
- Nomes de ficheiros em inglês minúsculo com hífen, como os existentes.

### 3.4 Limite do JS de arranque [decisão minha]

- A regra 3 passa a medir **o tamanho em gzip** dos ficheiros do arranque (soma do gzip de cada ficheiro, nível por omissão do `zlib`), em vez dos bytes do código-fonte. Razão: os bytes do fonte mudam com espaços e quebras de linha sem mudar o que o browser faz; o gzip quase não muda.
- **Mede-se o gzip do conjunto** (os ficheiros do arranque concatenados por ordem de caminho e comprimidos de uma vez), não a soma do gzip de cada ficheiro — assim partir `app.js` em vários módulos estáticos não aumenta a medida artificialmente [decisão minha, da verificação do construtor].
- Nova referência = esse gzip **medido sobre o código já formatado** (passo 3 do §3.1), gravada em `structure-legacy.json` como `startupGzipBaseline` (o campo `startupBytesBaseline` sai). Limite = referência × 1,10, como antes.
- O teste mantém a mensagem em português e o mesmo formato.

## 4. Testes de texto

### 4.1 Regra

Um "teste de texto" é um teste que lê um ficheiro de `public/` ou `app/` (ou `desktop/`) com `readFileSync`/`readFile` e verifica **pedaços de código** (`includes`, `match`, regex). Os que leem **dados** que esses ficheiros produzem (HTML gerado por uma função importada, JSON de uma API, ficheiros de dados de teste) **não** são testes de texto.

Depois da v0.60, só podem ler código-fonte como texto os testes de **estrutura**: `structure-budget-smoke`, o novo `format-check-smoke` (§5), o novo `lazy-boundaries-smoke` (§4.2) e os que verificam que um ficheiro/CSS está ligado no `index.html` ou no bundle (ex.: `index.includes('/styles/flow-polish.css')`) — estes ficam numa lista explícita (§5).

### 4.2 O que fazer com cada asserção de texto

Para cada asserção que lê código-fonte, por ordem de preferência:
1. **Já está coberta** por outro teste de comportamento (e2e em `tests/e2e/`, API, função pura) → apagar a asserção e anotar no commit qual teste a cobre.
2. **A função é pura e exportada** → importar e chamar (como `ui-flow-polish-v03918-smoke` já faz para `fairReviewModel`).
3. **É comportamento de ecrã** → acrescentar o passo a um e2e existente da mesma área (preferível) ou criar um e2e novo pequeno.
4. **Garante que algo NÃO é carregado no arranque** (ex.: `ui-domain-lazy-*`, `ui-core-slim-*`, `ui-lazy-runtime-*`: "o módulo X só é importado à vez") → **não se apaga**: reescreve-se como verificação de estrutura sobre `tools/lib/import-graph.mjs` ("X não é alcançável estaticamente a partir de `public/app.js`"; "`lazy-ui.js` tem uma entrada para a página Y"), num teste de estrutura (pode ser um só, `tests/lazy-boundaries-smoke.mjs`, na lista `SOURCE_READERS`) [decisão minha, da verificação do construtor].
5. **Verifica um detalhe de implementação sem efeito visível** (ex.: "o nome da variável X existe", "a função usa `Map`") → apagar, anotando o porquê no commit.
- Não se pode perder a cobertura de um comportamento real sem a substituir.
- Um ficheiro de teste que fique sem asserções é apagado.
- **Testes de desempenho antigos** (`ui-*-performance*`, `ui-memory-payload*`, `render-window-perf*`) que verificam texto: se medem algo de verdade (tempos, tamanhos de payload de API), ficam com a parte medida; a parte de texto segue as regras acima.

### 4.3 Dimensão

Medido nesta sessão sobre uma cópia só formatada (suite `--fast`): ver §9. Esses testes partem já no passo 1; os restantes podem partir quando os ficheiros forem partidos (o código muda de ficheiro).

## 5. Testes novos [decisão minha]

- **`tests/format-check-smoke.mjs`:** corre o Prettier do projeto (`node_modules/prettier`, API `check`) sobre todos os `.js/.mjs/.cjs` de `app/`, `desktop/`, `public/`, `tools/` e `tests/` que não estejam no `.prettierignore`, e falha com a lista dos ficheiros por formatar. Deve correr em menos de ~30 s.
- A regra vale só para `tests/`. Os scripts de `tools/` que leem código (ex.: `tools/audit-source.mjs`, usado no lançamento) não são testes: ficam, mas têm de continuar a funcionar depois de os ficheiros serem partidos (ajustar caminhos/listas se preciso) [decisão minha].
- **`tests/no-source-text-tests-smoke.mjs`:** percorre `tests/*.mjs` e `tests/e2e/*.mjs`, e falha se algum teste fora de uma lista explícita (`SOURCE_READERS` no próprio teste) ler um ficheiro de `public/`, `app/` ou `desktop/` como texto (deteção simples: `readFileSync`/`readFile` com caminho que contém esses diretórios ou `path.join(root,'public'|'app'|'desktop',…)`). A lista começa com os testes de estrutura do §4.1.
- `structure-budget-smoke` passa a falhar (em vez de avisar) se `structure-legacy.json` ainda tiver ficheiros que já cumprem as regras — e, no fim da v0.60, verifica que `files` está vazio? **Não** [decisão minha]: o teste continua a aceitar a lista (para não partir nada se for preciso no futuro), mas a lista estar vazia é critério de aceitação do plano e a regra "só pode diminuir" impede que volte a crescer.

## 6. Prova de "nada muda"

Antes de começar (v0.59.0) e no fim (v0.60), sobre a mesma base:
- **Base real** (cópia de `%LOCALAPPDATA%\Stand Logistics\data`) e **base de stress de 3 anos**:
  - `tools/compare-alerts.mjs` (mesmos alertas, mesmos ids e textos);
  - `tools/compare-money-page.mjs` (mesmos números do Dinheiro);
  - `tests/e2e/same-numbers` (já existente) verde;
  - respostas das APIs principais iguais (`/api/money/overview`, `/api/areas/overview`, `/api/operations/command-center`, `/api/operations/today`, `/api/operations/snapshot`, `/api/procurement/overview`, `/api/automations/evaluate` em modo leitura se existir, `/api/search` com 2–3 termos): guardar JSON antes/depois e comparar (pode ser um script novo em `tools/compare-api.mjs`, fora da suite).
- **Ecrãs:** o `screens-sweep` (e2e) verde; e uma comparação de HTML de cada página principal antes/depois, normalizando espaços entre etiquetas (script em `tools/`, fora da suite) — só diferenças de espaço são aceites.
- **Pacote:** a migração real verificada pelo `release.mjs` (57 registos, sem perdas).

## 7. Restrições

- `core.autocrlf=false`: manter o fim de linha de cada ficheiro (os 109 antigos são todos LF; confirmado nesta sessão). Se aparecer um ficheiro CRLF, o Prettier usa `endOfLine: "auto"` só para ele — ou acrescentar `"endOfLine": "auto"` ao `.prettierrc` [decisão minha: acrescentar].
- Electron sem `window.prompt` (usar `askText`), sem dependências novas, sem build step novo: o browser continua a carregar os módulos ES tal como estão no disco.
- Os ficheiros novos seguem as regras (≤ 800 linhas, ≤ 200 caracteres) desde o início.
- A suite completa demora ~7 min com e2e; a máquina falha com menos de ~3 GB de memória virtual livre — correr e2e um de cada vez durante o trabalho e a suite completa só antes de fundir.
- O `.slupdate` vai levar quase todos os ficheiros (todos mudam). O pacote atual leva ~213 ficheiros; não há limite de tamanho conhecido, mas o validador do `prepare-release` tem de passar.

## 8. O que fica para o construtor

- A divisão exata de cada ficheiro grande em módulos (nomes, fronteiras), dentro das regras do §3.3.
- A forma de partir cada template (inline vs. função), dentro das regras do §3.2.
- Para cada teste de texto, qual das saídas do §4.2 se aplica.
- Os scripts de comparação do §6 (forma e local em `tools/`).
- A ordem dos grupos de ficheiros nas tarefas do plano.

## 9. Medições desta sessão

- Ponto de partida: a v0.59.0 foi lançada com a suite completa verde (159/159); não há testes vermelhos conhecidos.

- Formatação simulada numa cópia (git worktree em pasta temporária) de `main` = v0.59.0: 109 ficheiros, +29 507 / −6 165 linhas.
- Suite `--fast` sobre a cópia só formatada: **107 passam, 33 falham**. Um é o `structure-budget-smoke` (limite do arranque, §3.4, esperado); os outros 32 são testes de texto:
  `fair-corrections-v0401`, `feedback-ronda-geral`, `feedback-round3-v050`, `feedback-round4-v051`, `mission-sheet`, `modal-host-extraction`, `money`, `request-consolidation-v03928`, `review-fixes-v048`, `review-round2-v049`, `runtime-batch-v03929`, `runtime-workspaces-v03930`, `smart-alerts`, `ui-core-slim-v03926`, `ui-domain-lazy-v03923`, `ui-domain-lazy-v03924`, `ui-execution-polish-v03917`, `ui-experience-v03935`, `ui-final-performance-v03934`, `ui-foundation-v040`, `ui-lazy-runtime-v03921`, `ui-lifecycle-lazy-v03925`, `ui-memory-payload-v03931`, `ui-operational-runtime-v03927`, `ui-planning-team-v0398`, `ui-procurement-v0397`, `ui-render-window-v03932`, `ui-search-v03920`, `ui-session-performance-v03933`, `ui-staffing-v03910`, `updater-fallback-v03919`, `ux-review-v047` (todos `*-smoke.mjs`).
- Outros testes leem código-fonte e passaram só por acaso (o texto procurado não mudou com a formatação); vão partir quando os ficheiros forem partidos. O `no-source-text-tests-smoke` (§5) apanha-os todos.
