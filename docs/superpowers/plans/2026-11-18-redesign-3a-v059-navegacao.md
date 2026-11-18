# Redesign 3a · v0.59.0 — Navegação e páginas sobre os modelos: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** Menu lateral pelas fases; uma página "💶 Dinheiro" (Financeiro + Compras & Faturas) com KPIs e "Por feira" de `fairMoney`; blocos "Por feira" nas Viagens e nos Transportes, tirados de `fairPeople`/`fairTransport`; alertas de viagens, alojamento, transporte e orçamento a ler os modelos. Sai como v0.59.0.

**Arquitetura:** O servidor corre os modelos por feira (`fairWorkspace` + `shared` uma vez) em dois módulos novos: `app/money-overview.mjs` e `app/area-overview.mjs`. A página Dinheiro é uma casca (`public/modules/money-page/`) que desenha o cabeçalho, os KPIs e os separadores. O corpo de cada separador vem dos desenhadores que já existem em `finance-ui.js`/`procurement-ui.js`, agora a desenhar dentro de um anfitrião. As regras de alerta por feira saem de `app/automations.mjs` para `app/automations-fair-rules.mjs`.

**Tecnologia:** JS ESM (browser + Node). CSS em `public/styles/*.css` + `node tools/build-css-bundle.mjs`. Testes Node `tests/*-smoke.mjs` (`node:assert/strict`) e e2e Playwright `tests/e2e/*.e2e.mjs` (helpers em `tests/e2e/helpers/`: `server.mjs`, `session.mjs`, `fixtures.mjs`).

**Spec:** `docs/superpowers/specs/2026-11-18-redesign-3a-navegacao-design.md` (ler §3–§6 e as decisões do §11; o §11 manda sobre o §6 original).

Pasta: `D:\CODEX\StandLogistics\work\followup\StandLogistics_Development`, branch `redesign/3a-navegacao`.

## Restrições globais

- Sem migração, sem campos novos nos registos.
- Ids de página: `money` é novo; `finance` e `procurement` deixam de estar no menu, mas `go`, `goScoped`, favoritos, recentes e pesquisa continuam a aceitá-los e abrem `money` no separador certo.
- Separadores da página Dinheiro (valor de `uiFilter('moneyTab')`): `fairs` (Por feira), `budget` (Orçamentos), `cost` (Custos), `rfq` (Pedidos & Propostas), `inv` (Faturas), `history` (Histórico de preços). Mapa dos antigos: `finTab` fairs/budget/cost → igual; `procTab` `flow` → `fairs`, `rfq`/`inv`/`history` → igual.
- KPIs (por esta ordem): Orçamento, Comprometido, Faturado, Pago, Por pagar, Saldo. Saldo = orçamento − comprometido, com a classe `bad` se < 0, senão `good`. As faturas sem feira contam no Faturado e no Pago. Os KPIs não reagem aos filtros.
- "Feira ativa" para o `/api/areas/overview`: o `activeFair` de `app/operations.mjs:14` **e** o fim (`dismantleEnd || eventEnd || eventStart`) ≥ hoje − 7 dias. Ordem: início (`buildStart || eventStart`) e depois nome.
- Os ids dos alertas mantêm-se, exceto os dois novos: `travel-return-missing` (partes: feira, pessoa) e `transport-unawarded` (partes: feira, perna). `travel-pending`, `truck-missing-data` e `budget-category` não mudam de regra.
- Os ficheiros de `tests/structure-legacy.json` (incluindo `public/app.js`, `finance-ui.js`, `procurement-ui.js`, `travel-ui.js`, `command-ui.js`, `app/automations.mjs`, `app/operations.mjs`, `app/server.mjs`) **não podem crescer em bytes**. O código novo vai para módulos novos. Quando um destes ficheiros encolher, baixar os `bytes` no `structure-legacy.json`. Os ficheiros novos ficam com 800 linhas no máximo, linhas até 200 caracteres, Prettier e sem estilos em linha.
- Os testes de texto antigos que falhem por código movido seguem a regra do `tests/README.md`: apagar a asserção e cobrir o comportamento num smoke ou num e2e.
- Textos em PT-PT. A máquina tem pouca memória: correr os e2e um de cada vez e não deixar processos `node`/`chrome-headless-shell` dos testes.

## Pontos de atenção na revisão

1. **Utilizador só de leitura** na página Dinheiro e nos blocos "Por feira": sem botões "+", sem rebentar (na v0.58 rebentou um `#fairAddTruck` sem guarda). Teste nas Tarefas 2 e 6.
2. **Favoritos e recentes antigos** (`slLiteFavoritePages` com `finance` e `procurement`): abrem Dinheiro, a estrela fica acesa em Dinheiro e não há entradas duplicadas. Teste na Tarefa 3.
3. **Base sem orçamento, ou só com faturas sem feira:** os KPIs não mostram `NaN` e o Saldo dá 0 €. Teste na Tarefa 1.
4. **Nenhuma feira ativa, ou feira sem datas:** o bloco "Por feira" não aparece e não há erro na consola. Uma feira sem datas não entra na lista. Teste nas Tarefas 5 e 6.
5. **Estado guardado de um alerta:** um `travel-missing` marcado como visto/resolvido continua assim depois da mudança (o id é o mesmo). Teste na Tarefa 7.

---

### Task 1 (Tarefa 1): Totais do dinheiro no servidor

**Ficheiros:**
- Criar `public/modules/money/totals.js`, `app/money-overview.mjs` e `tools/compare-money-page.mjs`.
- Modificar `app/operations.mjs` (`procurementLifecycleReport`: `totals` e `fairs` passam a vir de `moneyOverview`) e `app/server.mjs` (rota nova).
- Teste: `tests/money-totals-smoke.mjs`; alargar `tests/operations-smoke.mjs` se for ele que cobre `/api/procurement/overview` (confirmar com grep).

**Interfaces (produz):**
- `moneyTotals(perFair: FairMoney[], semFeira: { budgets, costs, invoices }) → { orcamentado, adjudicado, gasto, comprometido, faturado, pago, porPagar, saldo }`. Soma os `totais` de cada `fairMoney` e junta as linhas sem `fairId` com soma simples: orçamento = Σ `amount`; adjudicado/gasto pelo `costStage` (`'Adjudicado'` ou outro); faturado = Σ faturas; pago = Σ faturas `Paga`/`Pago`. Ignora `archived`. Valores arredondados a cêntimos.
- `moneyOverview({ today } = {}) → { totals, fairs: [{ fairId, name, date, money: FairMoney }] }` em `app/money-overview.mjs`. Usa `sharedWorkspaceLists()` uma vez e `fairWorkspace(fid, { shared })` para cada feira não arquivada com orçamento, custos ou faturas.
- `GET /api/money/overview` → `{ ok: true, ...moneyOverview() }` (autenticado). A spec §4.4 previa um campo em `/ui/workspace/finance`; um ponto de acesso próprio evita mexer nessa resposta [decisão do plano].
- `procurementLifecycleReport`: `totals.planned/awarded/invoiced/paid/remaining` = `orcamentado/adjudicado/faturado/pago/saldo` de `moneyTotals`. Cada linha de `fairs[]` tem os mesmos campos tirados do `fairMoney` da feira, e mantém `fairId`, `name`, `date` e `openRfqs`. `totals.spent` = `gasto`. `categories`, `suppliers` e `quoteHistory` ficam iguais.

- [ ] **Passo 1:** Escrever `tests/money-totals-smoke.mjs`:
  - duas feiras com `fairMoney` de teste (construir com `fairMoney(data)` a partir de registos mínimos) → `moneyTotals` dá a soma campo a campo;
  - um orçamento de 100 € e um custo `Gasto` de 40 € sem `fairId` → somam-se; uma fatura sem feira de 30 € `Paga` → `faturado` +30 e `pago` +30;
  - listas vazias → todos os campos a `0`, nenhum `NaN`;
  - os registos `archived` são ignorados;
  - `saldo === orcamentado - comprometido` e `porPagar === faturado - pago`.
- [ ] **Passo 2:** `node tests/money-totals-smoke.mjs` → FAIL (o módulo não existe).
- [ ] **Passo 3:** Implementar `totals.js`, `money-overview.mjs`, a rota e a mudança em `procurementLifecycleReport`. `operations.mjs` não cresce: as contas por feira que saem dão lugar à chamada.
- [ ] **Passo 4:** Acrescentar ao smoke um caso de servidor (base temporária como nos smokes de API existentes; ver `tests/operations-smoke.mjs`). Uma feira com orçamento 1 000 €, um custo adjudicado de 600 € e uma fatura sem custo de 200 € → `/api/procurement/overview` `fairs[0].planned === 1000` e `awarded` igual ao `adjudicado` do `fairMoney` da ficha (`/api/fairs/:id/workspace` → `fairMoney`).
- [ ] **Passo 5:** `tools/compare-money-page.mjs [--data <pasta>]` abre uma cópia da base real, como o `tools/compare-transport.mjs`, e imprime:
  - os KPIs antigos (Financeiro: soma à mão; Compras: `procurementLifecycleReport` da v0.58, recalculado no script com a fórmula antiga);
  - os KPIs novos;
  - por feira, o `fairMoney` vs a linha nova.
- [ ] **Passo 6:** `node tests/money-totals-smoke.mjs`, `node tests/operations-smoke.mjs`, `node tests/money-smoke.mjs` e `node tests/structure-budget-smoke.mjs` → PASS. Correr `node tools/compare-money-page.mjs` e guardar a saída para as notas (Tarefa 8).
- [ ] **Passo 7:** Commit `feat(dinheiro): totais por fairMoney no servidor`.

---

### Task 2 (Tarefa 2): Página Dinheiro

**Ficheiros:**
- Criar `public/modules/money-page/shell.js`, `public/modules/money-page/routes.js` e `public/styles/money-page.css` (+ bundle).
- Modificar `public/modules/finance-ui.js` e `public/modules/procurement-ui.js`. Saem de lá o cabeçalho, os KPIs e a barra de separadores, e passam a desenhar dentro de um anfitrião. **Têm de encolher.**
- Modificar `public/app.js`: rota `money`, `titles.money = 'Dinheiro'`, os aliases e a ligação dos `edit*` ao redesenho da página Dinheiro. Também `public/modules/lazy-ui.js` (ou onde estiver o registo de `loadUiModule`/`getUiPage`), se for preciso registar o módulo novo.
- Teste: `tests/e2e/money-page.e2e.mjs`.

**Interfaces:**
- Consome `GET /api/money/overview` (Tarefa 1).
- `routes.js`:
  - `MONEY_TABS = ['fairs','budget','cost','rfq','inv','history']`;
  - `moneyRoute(page, uiFilter) → { tab } | null`. Devolve `null` se `page` não for `finance`/`procurement`/`money`. Para `finance`, usa `uiFilter('finTab')`; para `procurement`, `uiFilter('procTab')` com `flow → fairs`; para `money`, `uiFilter('moneyTab')`. Separador inválido → `fairs`.
  - `normalizePage(page) → 'money' | page`.
- `shell.js`: `createMoneyPage(ctx) → { renderMoney(scope) }`. Desenha em `#view`:
  - `.page-head` com o título "Dinheiro", a frase "Orçamento → Adjudicado → Gasto → Faturado → Pago, por feira." e os botões `#finCompareFairsBtn`, `#newBudget`, `#newCost`, `#newRfq` e `#newInvoice` (os quatro "+" só para quem não é `viewer`; os ids são os de hoje, para os e2e e para as ligações existentes);
  - `.kpis` com os 6 KPIs (Restrições globais), com os ids `moneyKpiBudget`, `moneyKpiCommitted`, `moneyKpiInvoiced`, `moneyKpiPaid`, `moneyKpiDue` e `moneyKpiBalance`;
  - `div.proc-tabs[role=tablist]` com os 6 botões `[data-money-tab]` (padrão WAI-ARIA: setas ← →, Home, End, `aria-selected`, `tabindex` 0 só no ativo; reaproveitar o que `fair-page/shell.js` faz para os separadores da ficha, se for exportável sem ciclo);
  - `#moneyTabHost`.
  - Ao mudar de separador: `setUiFilter('moneyTab', tab)` e chama o desenhador do separador com o anfitrião.
- `finance-ui.js`: `renderFinance(scope, { host, tab })`, com `tab ∈ fairs|budget|cost`. Desenha no `host` a toolbar, o bloco de atenção, "Por feira", as tabelas e os botões de estado Adjudicado/Gasto (os antigos `[data-fin-stage-filter]`, que continuam a filtrar), e mostra só o separador pedido. Os ids internos (`finFair`, `finStage`, `finQ`, `finGrid`, `budgetTable`, `costTable`, …) mantêm-se.
- `procurement-ui.js`: `renderProcurement(scope, { host, tab })`, com `tab ∈ rfq|inv|history`. O separador `flow` deixa de existir. Antes de o apagar, ver o que ele mostra além da tabela "Por Feira". O que for informação que não existe noutro sítio (por exemplo, categorias ou fornecedores) passa a ser exportado como `renderProcurementExtras(host)` e a página Dinheiro desenha-o por baixo de "Por feira". O que já existe noutro lado apaga-se. Registar a escolha na mensagem do commit.
- Os blocos de atenção (Financeiro) e de foco (Compras) ficam dentro dos separadores da sua página antiga [decisão do plano: cada um diz respeito às suas tabelas].
- `app.js`:
  - `go(page)` começa por `const r=moneyRoute(page,uiFilter);if(r){setUiFilter('moneyTab',r.tab);page='money'}`;
  - `favoritePages()` e os recentes mapeiam `finance`/`procurement` → `money`, sem duplicados;
  - `goScoped('finance'|'procurement', fid)` mantém os filtros que já põe e põe também `moneyTab` (`cost` para finance; `rfq` para procurement);
  - os saltos `x.type==='invoice'` → `inv`, `rfq` → `rfq` e `budget` → `budget`;
  - depois de gravar, `editBudget`/`editCost`/`editRfq`/`editInvoice`/`awardRfqRecord` redesenham com `renderMoney` se `current==='money'`. Ver nos dois ficheiros onde hoje chamam `renderFinance()`/`renderProcurement()` sem argumentos e passar a chamar um `ctx.rerender()` dado pela casca.
- Outros sítios que saltam para `finance`/`procurement` (`today-ui.js`, `execution-polish.js`, `activity-ui.js`, `data-reports-ui.js`, `fair-project-ui.js`, `command-ui.js`, e confirmar com `grep -rn "'finance'\|'procurement'\|\"finance\"\|\"procurement\"" public`): continuam a funcionar pelo alias. Só mudar os que escrevem o texto "Financeiro" ou "Compras & Faturas" como nome de página para o utilizador, que passa a ser "Dinheiro".

- [ ] **Passo 1:** Escrever `tests/e2e/money-page.e2e.mjs` (padrão dos e2e existentes, por exemplo `money-section.e2e.mjs`). Fixture: duas feiras com orçamento, custos e faturas. Casos:
  - abrir `money` → 6 separadores, "Por feira" ativo, KPI `#moneyKpiCommitted` = soma do Comprometido das duas fichas (ler pela API `/api/money/overview`, e também a linha de cada feira no "Por feira" = `fairMoney` da ficha);
  - setas → no separador ativo mudam de separador e o foco acompanha;
  - clicar numa linha de "Por feira" abre Custos com `#finFair` dessa feira;
  - `go('procurement')` com `procTab=inv` guardado abre Dinheiro em Faturas;
  - criar um custo por `#newCost` → o KPI Comprometido muda depois de gravar;
  - `goScoped('procurement', fid)` (chamar pelo `window` se estiver exposto, senão pelo botão que o usa na ficha) abre Pedidos com `#rfqFair` = fid;
  - utilizador `viewer` (há sessão de viewer nos helpers? se não houver, criar o utilizador pela API) → sem `#newCost`/`#newRfq`, página sem erros na consola.
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar. Procurar os testes de texto que leiam os pedaços removidos (`grep -rln "finCompareFairsBtn\|data-fin-tab\|data-proc-tab\|Compras & Faturas" tests`) e aplicar a regra do `tests/README.md`.
- [ ] **Passo 4:** Correr `money-page`, `money-section`, `cost-rubrics`, `same-numbers` (um de cada vez), `node tests/structure-budget-smoke.mjs` (baixar os `bytes` de `finance-ui.js`, `procurement-ui.js` e `app.js`) e `node tools/run-suite.mjs --fast` → PASS.
- [ ] **Passo 5:** Commit `feat(dinheiro): página Dinheiro junta Financeiro e Compras`.

---

### Task 3 (Tarefa 3): Menu lateral por fases

**Ficheiros:**
- Modificar `public/index.html` (o menu, exatamente o desenho do §3 da spec) e, se for preciso, `public/styles/*.css` (rótulos sem texto no topo: nenhum; os três primeiros botões vêm antes do primeiro `.nav-label`).
- Teste: `tests/e2e/nav-phases.e2e.mjs`.

**Interfaces:** consome `money` (Tarefa 2).

- [ ] **Passo 1:** Escrever o e2e:
  - a ordem dos `#nav [data-page]` é `today, fairs, alerts, projects, money, suppliers, planning, team, capacity, travel, fleet, documents, communications, activity, reports, archive, data, settings`;
  - os rótulos `.nav-label` são "Orçamentar", "Preparar", "Acompanhar & fechar" e "Sistema";
  - não há `[data-page=finance]` nem `[data-page=procurement]`;
  - `#automationNavBadge` continua dentro do botão `alerts`;
  - `#navCollapse` recolhe e expande;
  - com `localStorage.slLiteFavoritePages = ["finance","procurement"]` antes do arranque, abrir o favorito → Dinheiro, `#favoritePage` mostra ★ e a lista de favoritos (onde for mostrada, ver `command-ui.js`/`favoritePages`) tem uma só entrada "Dinheiro".
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar. Atualizar `tests/e2e/screens-sweep.e2e.mjs` se tiver a lista de páginas (trocar `finance`/`procurement` por `money`). Ver também os testes antigos que leem o `index.html` (`grep -rln "data-page=\\\"finance\|Pessoas & logística" tests`).
- [ ] **Passo 4:** `nav-phases`, `screens-sweep` e `node tools/run-suite.mjs --fast` → PASS.
- [ ] **Passo 5:** Commit `feat(menu): menu lateral pelas fases`.

---

### Task 4 (Tarefa 4): Texto de estado de uma perna, partilhado

Uma mudança pequena que prepara a Tarefa 6.

**Ficheiros:**
- Ver em `public/modules/fair-page/sections/transport.js` como se escreve o estado de uma perna ("Cotações N (desde X €)", "✓ <transportadora> <valor>", "Sem transporte", "volta incluída"). Se for só HTML da ficha, extrair o texto curto para `public/modules/transport/leg-text.js`, e a secção da ficha passa a usá-lo.
- Teste: `tests/transport-section-smoke.mjs` (alargar).

**Interfaces (produz):** `legSummaryText(perna: Perna, { euro }) → string`, com as saídas:
- `sem_transporte` → "Sem transporte";
- `em_cotacao` → "Em cotação (N)", ou "Em cotação" se N = 0 e só houver camiões;
- `adjudicado`/`pronto` → "✓ <transportadora> <valor>", e "✓ <transportadora> (incluída)" quando o valor é 0 e `via: 'cotacao'`;
- `aplicavel: false` → "—".

- [ ] **Passo 1:** Casos no smoke para cada saída (usar `fairTransport` com as fixtures já existentes no `transport-smoke`, incluindo a da Exporiva: ida "✓ teste 1 750,00 €", volta "✓ teste (incluída)").
- [ ] **Passo 2:** FAIL → implementar → `node tests/transport-section-smoke.mjs`, `node tests/transport-smoke.mjs` e o e2e `transport-panel` → PASS.
- [ ] **Passo 3:** Commit `refactor(transporte): texto curto do estado de uma perna`.

---

### Task 5 (Tarefa 5): `/api/areas/overview`

**Ficheiros:**
- Criar `app/area-overview.mjs`. Modificar `app/server.mjs` (só a rota).
- Teste: `tests/area-overview-smoke.mjs`.

**Interfaces (produz):** `areaOverview({ today = localDay() } = {}) → { today, fairs: FairResumo[] }` e `GET /api/areas/overview` → `{ ok: true, ...areaOverview() }` (autenticado).

```
FairResumo = { id, name, start, end, fase,
  people:    { pessoas, semIda, semVolta, semAlojamento, semQuarto, passesPorEmitir, documentosEmFalta, foraDaEquipa },
  transport: { ida: LegResumo, volta: LegResumo, semMatricula, semDocumento, custoADobrar, danosAbertos } }
LegResumo = { aplicavel, estado, data, transportadora, valor, via, cotacoes, texto /* legSummaryText com euro pt-PT */ }
```

- `people.*` vem de `fairPeople(ws,{today}).totais`: `pessoas = totais.equipa`, `semIda`, `semVolta`, `semAlojamento`, `semQuarto`, `passesPorEmitir`, `documentosEmFalta = totais.pessoasComDocumentosEmFalta` e `foraDaEquipa = foraDaEquipa.length`. **`semVolta` só conta se alguma pessoa tiver ida** (a mesma condição de `fair-status/areas/viagens.js`); senão fica 0.
- `fase` vem de `fair-status/phase.js` (a função que a ficha usa para a fase atual).
- O `euro` do servidor: `toLocaleString('pt-PT',{style:'currency',currency:'EUR'})`.
- As feiras seguem a regra das Restrições globais. Uma feira sem `buildStart`/`eventStart` não entra.

- [ ] **Passo 1:** Smoke com uma base temporária (padrão dos smokes de API). Casos:
  - feira ativa com 2 pessoas, uma com ida e sem volta → `semIda 1`, `semVolta 1`;
  - nenhuma ida → `semVolta 0`;
  - uma feira encerrada (`isClosed`), uma que acabou há 10 dias e uma sem datas → não aparecem;
  - uma que acabou há 5 dias → aparece;
  - ordem pelo início;
  - fixture Exporiva (copiar do `transport-smoke`) → `transport.ida.texto` "✓ teste 1 750,00 €", `semMatricula 1`;
  - sem feiras → `fairs: []`.
- [ ] **Passo 2:** FAIL → implementar → PASS. Medir com a base de stress (`TESTAR-STRESS-3-ANOS.bat`, ou o gerador que ele usa em `tools/`) o tempo de `areaOverview()`. Se passar de 1 s, guardar o resultado por `(fairId, versão dos dados)` se já houver um mecanismo; senão, registar o número na mensagem do commit e seguir.
- [ ] **Passo 3:** `node tests/structure-budget-smoke.mjs` → PASS. Commit `feat(áreas): resumo por feira de pessoas e transporte`.

---

### Task 6 (Tarefa 6): Blocos "Por feira" nas Viagens e nos Transportes

**Ficheiros:**
- Criar `public/modules/area-overview/open-fair.js`, `public/modules/area-overview/travel-block.js`, `public/modules/area-overview/transport-block.js` e `public/styles/area-overview.css` (+ bundle).
- Modificar `public/modules/travel-ui.js` e `public/modules/command-ui.js` (`renderFleet`). Em cada um entram só um `<div id="areaOverviewHost"></div>` no topo e uma chamada. Estes ficheiros não podem crescer: compensar os bytes movendo para o módulo novo um pedaço já existente (por exemplo, os estilos em linha da toolbar do `renderFleet` passam para classes em `area-overview.css`).
- Teste: `tests/e2e/area-overview.e2e.mjs`.

**Interfaces:**
- Consome `/api/areas/overview` (Tarefa 5) e `openPendencia` de `fair-status-panel.js`.
- `openFairAt(ctx, fairId, { fase, seccao }) → Promise<void>`: `await ctx.openFairDetail(fairId)` e depois `openPendencia({ seccao }, { fase })`. Ver como o Hoje abre uma feira (`today-ui.js`) e usar o mesmo caminho, se o `openFairDetail` precisar de `go('fairs')` antes.
- `renderTravelOverview(host, ctx, { selectedFairId }) → Promise<void>` e `renderTransportOverview(host, ctx, { selectedFairId }) → Promise<void>`:
  - um pedido (`ctx.api('/areas/overview')`);
  - tabela `.area-overview` com `[data-area-fair="<id>"]` por linha;
  - zeros como "·";
  - linha destacada (`.is-selected`) se `id === selectedFairId`;
  - sem feiras → `host` vazio;
  - cabeçalho "Por feira" com um botão de recolher (`aria-expanded`), cujo estado fica em `localStorage['slAreaOverviewCollapsed:<travel|fleet>']`, com try/catch.
- Colunas das Viagens: Feira, Datas, Pessoas, Sem ida, Sem volta, Sem alojamento, Sem quarto. Clicar no nome → `openFairAt(..., { fase: 'preparar' })`; clicar numa célula > 0 → `{ fase: 'preparar', seccao: 'fairSecTeam' }`.
- Colunas dos Transportes: Feira, Ida (`texto` + " · carga dd/mm" se houver data), Volta (`texto` + " · recolha dd/mm"), Sem matrícula, Avisos ("Custo a dobrar", "N danos em aberto", ou "—"). Clicar numa perna, em Sem matrícula ou em Avisos → `{ fase: perna === 'volta' ? 'fechar' : 'preparar', seccao: 'fairSecTransport' }`.
- Mudar o filtro `#travelFair` ou o seletor `#transportFairSelect` volta a marcar a linha destacada, sem novo pedido.

- [ ] **Passo 1:** e2e com duas feiras ativas, uma com uma pessoa sem volta e outra com a fixture da Exporiva. Casos:
  - Viagens: 2 linhas, "Sem volta" = 1 na feira A, e é o mesmo número que a ficha mostra no "O que falta" ("1 pessoa sem voo de volta");
  - clicar nessa célula → a ficha da feira A está aberta no separador Preparar e `#fairSecTeam` está visível no ecrã;
  - Transportes: a linha da Exporiva tem a Ida "✓ teste" e Sem matrícula 1; clicar na Volta → ficha no separador Fechar com `#fairSecTransport` visível;
  - recolher, recarregar → continua recolhido;
  - base sem feiras ativas → `#areaOverviewHost` vazio e nenhum erro na consola;
  - utilizador `viewer` → os blocos aparecem e não há erros.
- [ ] **Passo 2:** FAIL → implementar → `area-overview`, `trip` e `transport-panel` (um de cada vez), `node tests/structure-budget-smoke.mjs` → PASS.
- [ ] **Passo 3:** Commit `feat(áreas): blocos por feira nas Viagens e nos Transportes`.

---

### Task 7 (Tarefa 7): Alertas sobre os modelos

**Ficheiros:**
- Criar `app/automations-fair-rules.mjs` e `tools/compare-alerts.mjs`.
- Modificar `app/automations.mjs`: as regras por feira de viagens, alojamento e orçamento total saem para o módulo novo. O ficheiro tem de encolher.
- Teste: `tests/automations-models-smoke.mjs`.

**Interfaces (produz):** `fairModelAlerts({ fair, ws, today, fd, rules, wm, eventId, workerLabel, fairLabel, start }) → Event[]`, que devolve os eventos com a mesma forma que `add(...)` recebe hoje. `ws = fairWorkspace(f.id, { shared })` (com `shared` calculado uma vez por verificação, em `automations.mjs`).

As regras são as da tabela do §6 da spec, revista pelo §11:
- **`travel-missing`** (partes `f.id, wid`): título "Sem voo de ida · <pessoa>", para cada pessoa de `fairPeople(ws).pessoas` sem `ida`. Mesmo horizonte, severidade e `meta` de hoje.
- **`travel-return-missing`** (partes `f.id, wid`): título "Sem voo de volta · <pessoa>", para cada pessoa sem `volta`, só se alguma pessoa da feira tiver `ida`. Mesmo horizonte e severidade do `travel-missing`.
- **`travel-pending`**: o código atual, movido sem mudanças.
- **`stay-missing`** / **`room-missing`**: os mesmos títulos e ids, mas as pessoas vêm de `fairPeople` (sem alojamento / sem quarto; ver os campos em `people/fair-people.js`: `missingStay`/`roomUnassigned` ou os campos por pessoa). Respeitam `alojamentoAplicavel`.
- **`transport-unawarded`** (partes `f.id, perna`): para cada perna de `fairTransport(ws).pernas` com `aplicavel` e estado `sem_transporte` ou `em_cotacao`, quando a data de referência fica a ≤ 14 dias e ≥ −2:
  - título "Sem transporte de ida · <feira>" / "Transporte de volta por adjudicar · <feira>";
  - data de referência = `perna.data`; se estiver vazia, a ida usa `start` e a volta usa `dismantleStart || eventEnd || end`;
  - severidade `high` a ≤ 7 dias, senão `medium`; `type:'travel'`, `entityType:'fair'`; categoria `rules.categories.travel`.
- **`budget`**: `pct = round(comprometido / orcamentado × 100)` de `fairMoney(ws).totais`, com o mesmo limiar `rules.budgetWarningPct`, os mesmos títulos e a mesma `meta` (com os valores novos).
- **`truck-missing-data`**, **`budget-category`**, **`checklist-pending`** e as regras de disponibilidade e sobreposição ficam onde estão, sem mudanças.

- [ ] **Passo 1:** Smoke com uma base temporária e o motor real (ver como os smokes atuais de automações o chamam: `grep -rln "automation" tests`). Casos:
  - pessoa com uma viagem de carro e sem voo → `travel-missing` com o título "Sem voo de ida";
  - pessoa com ida e sem volta → `travel-return-missing`;
  - ninguém com ida → nenhum `travel-return-missing`;
  - o id de `travel-missing` para (feira, pessoa) é igual ao `eventId('travel-missing', fid, wid)` de hoje (comparar com o valor calculado à mão pela função `eventId`);
  - marcar esse alerta como visto pela API de estados → depois de uma nova verificação continua visto;
  - perna de volta aplicável sem nada, com a data a 10 dias → `transport-unawarded` "Sem transporte de volta"; a 20 dias → nenhum;
  - perna adjudicada → nenhum;
  - custos sem fatura e faturas sem custo: o alerta `budget` usa `comprometido`, por isso uma fatura sem custo não conta (confirmar com o `fairMoney` da ficha);
  - **nunca** sai um alerta de viagem, alojamento ou transporte para uma pessoa ou perna que `fairPeople`/`fairTransport` dão como tratadas (percorrer os eventos e verificar contra os modelos).
- [ ] **Passo 2:** FAIL → implementar → PASS. Medir a verificação completa na base de stress. O critério é ~1 s; se passar, registar o número e avisar o revisor.
- [ ] **Passo 3:** `tools/compare-alerts.mjs [--data <pasta>]`: numa cópia da base real, corre o motor da v0.58 (`git show v0.58.0:app/automations.mjs` para uma pasta temporária, com os imports corrigidos, ou o mesmo padrão do `compare-transport.mjs`) e o novo, e imprime os ids acrescentados e retirados, com o título. Correr e guardar a saída para as notas.
- [ ] **Passo 4:** Correr os smokes de automações já existentes, `node tests/structure-budget-smoke.mjs` (baixar os `bytes` de `automations.mjs`) e `node tools/run-suite.mjs --fast` → PASS.
- [ ] **Passo 5:** Commit `feat(alertas): viagens, alojamento, transporte e orçamento lidos dos modelos`.

---

### Task 8 (Tarefa 8): Mesmos números, varrimento e notas

**Ficheiros:**
- Modificar `tests/e2e/same-numbers.e2e.mjs` e `tests/e2e/screens-sweep.e2e.mjs` (página `money`, com os 6 separadores, e os blocos novos a 1366 e 1024 px).
- Criar `release-notes/v0.59.0.txt` (uma nota por linha, como as anteriores).

- [ ] **Passo 1:** Alargar o `same-numbers`:
  - a linha da feira no "Por feira" da página Dinheiro = o Comprometido, o Faturado e o Pago da ficha;
  - com uma só feira com dados, os KPIs = a ficha;
  - "Sem volta" do bloco Viagens = o número da pendência "sem voo de volta" do "O que falta";
  - o texto da Ida no bloco Transportes = `legSummaryText` da perna da ficha.
- [ ] **Passo 2:** Correr `same-numbers` e `screens-sweep` (um de cada vez) → PASS. Qualquer achado novo do varrimento é corrigido ou vai para a lista `KNOWN` com uma razão.
- [ ] **Passo 3:** Escrever `release-notes/v0.59.0.txt` em PT-PT simples para o utilizador:
  - menu por fases;
  - página Dinheiro (onde estão agora os separadores antigos);
  - blocos "Por feira";
  - alertas que mudam de texto ou aparecem de novo ("Sem voo de ida", "Sem voo de volta", "Sem transporte / por adjudicar"), com as diferenças vistas nos dados reais (saídas do `compare-money-page` e do `compare-alerts`).
- [ ] **Passo 4:** `node tools/run-suite.mjs` (suite completa; antes, verificar que a memória virtual livre é ≥ 3 GB) → PASS.
- [ ] **Passo 5:** Commit `chore(3a): mesmos números, varrimento e notas da v0.59.0`.
