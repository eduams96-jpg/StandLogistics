# Redesign 1 · v0.55.0 — Ficha da Feira por separadores de fase: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** A ficha da Feira passa a ter separadores Orçamentar · Preparar · Montar · Feira · Fechar · Ver tudo, abre na fase atual, guarda o separador por feira, o topo fica com Editar/Notas/Mais ▾ (Mais só com ações raras) e as secções saem de `fair-project-ui.js` para `public/modules/fair-page/sections/`. Sai como v0.55.0.

**Arquitetura:** Todas as secções continuam a ser desenhadas de uma vez (como hoje) e os separadores só mostram/escondem por CSS, a partir de `data-phases` em cada secção e de `data-tab` no contentor `.fair-page`. Assim, os `$('#id').onclick=…` existentes em `openFairDetail` continuam a funcionar sem mudanças, o "→" do painel encontra sempre o elemento, e Ctrl+F/impressões não mudam. O mapa fase → secções/ações é um módulo puro (`fair-page/phases.js`), testável em Node.

**Tecnologia:** JS ESM no browser, CSS em `public/styles/fair-page.css` (bundle via `node tools/build-css-bundle.mjs`), testes Node e e2e Playwright.

**Spec:** `docs/superpowers/specs/2026-11-12-redesign-1-esqueleto-design.md` §3, §5, §6 (v0.55.0), §7, §8.

Pasta de trabalho: `D:\CODEX\StandLogistics\work\followup\StandLogistics_Development`, branch `redesign/1-esqueleto` (igual ao `main` da v0.54.0).

**Input do utilizador (16/11/2026):** confirma que as feiras passam por fases bem definidas e que interessa sobretudo a fase atual; aprova a tabela de secções do §3 tal como está; ainda não testou a v0.53/v0.54 em uso real.

## Desvios à spec (decididos neste plano, a dizer ao utilizador)

1. **Secções não são carregadas por separador** (§5 dizia `lazy-ui` ao abrir o separador). São módulos separados, mas todos importados por `fair-project-ui.js` (que já é carregado só ao abrir a ficha) e desenhados de uma vez. Carregar por separador obrigaria a reescrever ~60 ligações `onclick` e o "→" teria de esperar pelo carregamento. O JS de arranque não muda.
2. **Topo fixo = cabeçalho + separadores**; o painel "O que falta" faz scroll com a ficha. Fixar o painel (até 5 linhas) ocuparia ~40% de um ecrã de 768 px.
3. **"Visão operacional / Ver tudo" (densidade) desaparece:** o separador "Ver tudo" substitui-o. Nos separadores de fase mostram-se também as secções vazias (com os seus botões de criar).
4. **Itens da tabela que são janelas e não secções** (Proposta ao cliente, Cotações, Painel de Terreno, Mala Offline, Ficha de Missão, Empilhadores/Time-slots, Danos de Carga, Notas, Faturas, Pós-Feira, Encerrar) aparecem numa **barra de ações da fase**, por baixo dos separadores.
5. **Timeline e Dados da Feira** (não estão na tabela) ficam em Orçamentar, junto do Contexto.

## Restrições globais

- Nenhum id de botão, secção ou campo muda; ids novos só nas secções que não tinham: `fairSecContext`, `fairSecTimeline`, `fairSecData`, `fairSecProjects`, `fairSecContacts`, `fairSecOccurrences`.
- Fases e rótulos (copiar): `orcamentar` "Orçamentar", `preparar` "Preparar", `montar` "Montar", `feira` "Feira", `fechar` "Fechar", e o separador `tudo` "Ver tudo".
- Separador guardado em `sessionStorage` com a chave `slFairTab:<fairId>`; sem valor válido, abre em `fairStatus(...).fase`.
- O número em cada separador = pendências com `p.fase === fase`; em "Ver tudo" = total de pendências. Sem pendências, não mostra número.
- "Mais ▾" fica só com: `fairCloneQuick` (Duplicar Edição), `fairSaveTemplate` (Guardar modelo), `fairBulk` (Operações em massa), `fairDossier` (Dossier / PDF), e `fairClose`/`fairReopen` depois do `<hr>`.
- Topo: `fairBack`, estado, nome, local/datas, **fase atual em destaque** (`<span class="tag fair-phase-tag" data-fair-phase="<fase>">Fase: <Rótulo></span>`), e os botões `fairNotesBtn`, `fairEdit`, Mais ▾. "＋ Criar" continua no painel "O que falta" (`#cmQuickBtn`).
- `fair-project-ui.js` não pode crescer; no fim, o `bytes` em `tests/structure-legacy.json` desce para o novo tamanho. Ficheiros novos ≤ 800 linhas, linhas ≤ 200 caracteres, Prettier.
- Textos PT-PT.
- Testes de texto antigos que falhem por código movido: apagar a asserção (ou o ficheiro, se só tiver verificações de texto) e garantir o comportamento no catálogo de ids do e2e da Tarefa 3 (regra do `tests/README.md`). Nunca reescrever a asserção para o ficheiro novo.

## Pontos de atenção na revisão

1. **Gravar numa janela redesenha a ficha** (`openFairDetail(fid)` depois de cada gravação): o separador ativo tem de se manter. Teste na Tarefa 3.
2. **"→" para uma secção noutro separador** (ex.: separador Feira ativo, pendência de Viagens): muda para o separador da fase da pendência se a secção estiver lá, senão para o primeiro separador onde a secção existe, e faz scroll. Teste na Tarefa 5.
3. **Ação que já não existe nesta feira** (proxy "Encerrar Feira" numa feira já encerrada; botão que só aparece com dados): o botão-atalho da barra fica escondido, sem erro. Teste na Tarefa 4.
4. **Feira sem datas** (fase `orcamentar`) e **feira encerrada há meses** (fase `fechar`): abre no separador certo e as secções de criar estão visíveis. Teste na Tarefa 3.
5. **Ecrã 1024 px com muitos separadores e barra de ações**: sem scroll horizontal, cabeçalho fixo não tapa o painel lateral (`#modal.side`). Coberto pelo varrimento (Tarefa 6).

---

### Task 1 (Tarefa 1): Mapa de fases (`fair-page/phases.js`, puro)

**Ficheiros:** Criar `public/modules/fair-page/phases.js`. Teste: `tests/fair-page-phases-smoke.mjs`.

**Interfaces (produz):**
- `PHASES = ['orcamentar','preparar','montar','feira','fechar']`, `TABS = [...PHASES, 'tudo']`, `TAB_LABELS = { orcamentar:'Orçamentar', …, tudo:'Ver tudo' }`.
- `SECTION_PHASES` — id da secção → fases (ordem = ordem da ficha atual):

| id | fases |
|---|---|
| `fairSecContext`, `fairSecTimeline`, `fairSecData`, `fairSecProjects` | orcamentar |
| `fairSecStaffing`, `fairSecTeam`, `fairSecTasks`, `fairSecDocs`, `fairSecStayTravel`, `fairSecTravel` | preparar |
| `fairSecContacts`, `fairSecOccurrences` | feira |
| `fairSecTransport` | preparar, fechar |
| `fairSecAttendance` | montar, feira |
| `fairSecFinance` | orcamentar, fechar |
| `fairSecCloseout` | fechar |

- `phaseAttr(sectionId: string) → string` — `data-phases="preparar fechar"`; lança `Error` se o id não estiver no mapa (apanha secções esquecidas).
- `PHASE_ACTIONS` — por fase, lista de `{ id, label, title?, kind: 'move'|'proxy' }`. `move` = o próprio botão (id original) passa a viver na barra; `proxy` = botão `data-phase-click="<id>"` que clica no original:
  - orcamentar: proxy `fairStandProposalBtn` "Proposta ao cliente"; proxy `fairFreightQuotesBtn` "💶 Cotações de frete"; proxy `fairTripAdjMap` "✈️ Voos e hotel em cotação".
  - preparar: move `fairCapaBtn` "📋 Capa da Feira"; proxy `fairCredMatrixBtn` "Credenciação"; move `fairConflictsBtn` "📅 Conflitos".
  - montar: move `fairFieldDashboardBtn` "👷 Painel de Terreno"; move `fairOfflineBriefcase` "💼 Mala Offline"; move `fairMission` "Ficha de Missão"; move `fairProcessDeliveryBtn` "📝 Entrega Processo"; proxy `fairVenueHandlingBtn` "🏗️ Empilhadores / Time-slots"; proxy `fairCargoClaimsBtn` "⚠️ Danos de carga".
  - feira: proxy `fairNotesBtn` "📝 Notas"; proxy `fairAddOccurrence` "+ Ocorrência".
  - fechar: move `fairCloseoutBtn` "📋 Pós-Feira"; proxy `fairFinanceDetail` "Faturas e custos"; proxy `fairClose` "Encerrar Feira".
  - Os `title` dos botões `move` copiam-se do HTML atual do topo/Mais (linha 56 de `fair-project-ui.js`).
- `truckLeg(truck, fair) → 'ida'|'volta'` — `volta` se `truck.date` > `fair.eventEnd` (o mesmo campo que `fair-status/phase.js` usa); sem data ou sem `eventEnd` → `ida`. Comparar só `AAAA-MM-DD`.
- `tabCounts(status) → { [tab]: number }` — por fase e `tudo`.
- `initialTab(saved, status) → tab` — `saved` se estiver em `TABS`, senão `status.fase`.

- [ ] **Passo 1:** Escrever `tests/fair-page-phases-smoke.mjs`: cada linha da tabela do §3 da spec tem as suas secções (ex.: `phaseAttr('fairSecAttendance') === 'data-phases="montar feira"'`); `phaseAttr('x')` lança; todos os ids de `PHASE_ACTIONS` são únicos; `truckLeg({date:'2026-05-12'},{eventEnd:'2026-05-10'}) === 'volta'`, `truckLeg({date:'2026-05-10'},{eventEnd:'2026-05-10'}) === 'ida'`, `truckLeg({},{eventEnd:'2026-05-10'}) === 'ida'`, com hora `'2026-05-12T08:00'` → `volta`; `tabCounts` com pendências de fases `preparar`,`preparar`,`fechar` → `{preparar:2, fechar:1, orcamentar:0, montar:0, feira:0, tudo:3}`; `initialTab('montar', {fase:'preparar'}) === 'montar'`, `initialTab('xpto', {fase:'preparar'}) === 'preparar'`, `initialTab(null, …)` idem.
- [ ] **Passo 2:** `node tests/fair-page-phases-smoke.mjs` → FAIL (módulo não existe).
- [ ] **Passo 3:** Implementar `phases.js`.
- [ ] **Passo 4:** Correr → PASS; `npx prettier --write` nos dois ficheiros.
- [ ] **Passo 5:** Commit `feat(ficha): mapa fase → secções e ações`.

---

### Task 2 (Tarefa 2): Secções saem para `fair-page/sections/` (sem mudar o que se vê)

Refactor puro: o HTML gerado fica igual (exceto os 6 ids novos e `data-phases` em cada secção).

**Ficheiros:** Criar `public/modules/fair-page/sections/{context,projects,team,tasks,contacts,documents,occurrences,transport,attendance,stay-travel,finance,closeout}.js` e `public/modules/fair-page/sections/index.js`. Modificar `public/modules/fair-project-ui.js` (template das linhas 60–75 de `openFairDetail`), `tests/structure-legacy.json`. Testes: os existentes; apagar asserções de texto que falhem (restrição global).

**Interfaces:**
- Consome `phaseAttr` (Tarefa 1).
- Cada ficheiro exporta uma função `xxxSectionHtml(v) → string` (ex.: `contextSectionHtml`, que devolve Contexto + Timeline + Dados; `teamSectionHtml` devolve Cobertura + Equipa; `staySectionHtml` devolve o par Alojamento + Viagens). Cada secção de topo leva o seu `id` e `${phaseAttr(id)}`; no par Alojamento, o `data-phases` vai no `#fairSecStayTravel` (o `#fairSecStay` fica dentro).
- Produz `sectionsHtml(v) → string` em `sections/index.js` (ordem atual da ficha).
- `v` é um objeto montado em `openFairDetail` imediatamente antes do template com **todas** as variáveis locais e funções do `ctx` que as linhas 60–75 usam (ex.: `d, f, r, b, fst, capaRows, esc, fmtDate, euro, attendances, closeout, transportDocs, truckHasDocs, …`). Os módulos de secção não importam nada do browser além de `phases.js` e de funções puras já existentes.
- Nos camiões, cada `.mini-row` de camião e as linhas de documentos desse camião levam `data-leg="${truckLeg(x, f)}"` (usado na Tarefa 5).

- [ ] **Passo 1:** Correr `node tools/run-suite.mjs --fast` e guardar a lista de resultados (linha de base).
- [ ] **Passo 2:** Extrair as secções, uma por ficheiro; `openFairDetail` passa a ter `${sectionsHtml(v)}` no lugar das linhas 60–75.
- [ ] **Passo 3:** `node tools/run-suite.mjs --fast`: qualquer falha nova tem de ser um teste de texto sobre código movido → aplicar a restrição global (anotar no commit os ids que deixaram de ser verificados por texto, para o catálogo da Tarefa 3). Falhas de comportamento → corrigir o código.
- [ ] **Passo 4:** e2e `fair-status-panel`, `cost-rubrics`, `rooming-grid`, `truck-adjudication`, `trip` → PASS. `structure-budget-smoke` → PASS depois de baixar `bytes` de `public/modules/fair-project-ui.js` em `structure-legacy.json` para o novo tamanho.
- [ ] **Passo 5:** Commit `refactor(ficha): secções em fair-page/sections/`.

---

### Task 3 (Tarefa 3): Separadores de fase

**Ficheiros:** Criar `public/modules/fair-page/shell.js`, `public/styles/fair-page.css` (+ `tools/build-css-bundle.mjs` e o comentário de fontes em `public/index.html`). Modificar `public/modules/fair-project-ui.js`, `tests/e2e/helpers/session.mjs`, e2e existentes. Teste: `tests/e2e/fair-tabs.e2e.mjs`.

**Interfaces:**
- Consome `TABS`, `TAB_LABELS`, `tabCounts`, `initialTab` (Tarefa 1); `sectionsHtml` (Tarefa 2).
- Produz em `shell.js`:
  - `fairTabsHtml(status, active) → string` — `<nav class="fair-tabs" role="tablist">` com `<button role="tab" data-fair-tab="<tab>" aria-selected>` `Rótulo <span class="fair-tab-count">n</span>`.
  - `showFairTab(page: HTMLElement, tab, fairId)` — `page.dataset.tab = tab`, atualiza `aria-selected`, grava `sessionStorage['slFairTab:'+fairId]` (em `try`).
  - `bindFairTabs(page, fairId)` — clique em `[data-fair-tab]` → `showFairTab`.
  - `savedTab(fairId) → string|null` (lê `sessionStorage`, em `try`).
- `openFairDetail`: o conteúdo de `#view` fica dentro de `<div class="fair-page" data-tab="${initialTab(savedTab(fid), fst)}">`; separadores logo a seguir ao painel "O que falta"; a grelha fica sempre com a classe `all`; saem `renderFairViewSwitch(...)`, o ramo `b.dataset.fairView` do `click` e a `.fair-jump-nav` (os separadores substituem-na); sai também o ramo `fairJump`/`fairAttentionJump` do `click` (nenhum módulo desenha já `data-fair-attention-jump`).
- CSS: para cada fase `X`, `.fair-page[data-tab="X"] [data-phases]:not([data-phases~="X"]){display:none}`; em `tudo` nada é escondido; nos separadores de fase `.fair-empty-section` e `.fair-secondary` ficam visíveis. Cabeçalho (`.fair-detail-head`) + `.fair-tabs` fixos ao fazer scroll (`position: sticky`, fundo opaco, por baixo de `#modal.side` em `z-index`).
- `tests/e2e/helpers/session.mjs`: `export async function showFairTab(page, tab)` — clica `[data-fair-tab="<tab>"]` e espera `.fair-page[data-tab="<tab>"]`.

- [ ] **Passo 1:** `tests/e2e/fair-tabs.e2e.mjs`:
  - (a) Feira de demonstração (montagem daqui a 27 dias, com custo adjudicado → fase `preparar`): abre com `.fair-page[data-tab="preparar"]`; o separador Preparar mostra o número = pendências do modelo com `fase === 'preparar'`; `#fairSecTeam`, `#fairSecTravel`, `#fairSecTasks` visíveis; `#fairSecProjects`, `#fairSecContacts`, `#fairSecCloseout` (se existir) escondidos.
  - (b) Para cada separador, as secções visíveis são exatamente as de `SECTION_PHASES` para essa fase (importar de `phases.js`; considerar só ids presentes no DOM); "Ver tudo" mostra todas.
  - (c) Escolher Montar, gravar algo que redesenha a ficha (ex.: "+ Contacto" → gravar) → continua em Montar (ponto de atenção 1); ir a Feiras e voltar à mesma feira → Montar; outra feira abre na sua fase.
  - (d) Feira sem datas → abre em Orçamentar, `#fairSecProjects` visível com "+ Projeto" (`#fairAddProject`); feira com `eventEnd` há 60 dias → abre em Fechar (ponto de atenção 4).
  - (e) Catálogo de ids: em "Ver tudo", todos estes existem no DOM: `fairAddProject, fairStandProposalBtn, fairStaffingEdit, fairCredMatrixBtn, fairTeamBulk, fairOpenCapaSection, fairAddPoint, fairCompleteBulk, fairAddContact, fairAddFile, fairAddOccurrence, fairSecAdjudicationBtn, fairCargoClaimsBtn, fairFleetTimelineBtn, fairFreightQuotesBtn, fairCargoPlannerBtn, fairVenueHandlingBtn, fairAddTruck, fairAddTransportDoc, fairSubTimesheetBtn, fairRoomingList, fairAddStay, fairSupportVansBtn, fairTravelAgencyBtn, fairTripAdjMap, fairAddTravel, fairTravelBulk, fairPrintCostsBtn, fairExportCostsBtn, fairFinanceDetail, fairOpenFinance, fairNotesBtn, fairEdit` + os ids anotados na Tarefa 2.
  - (f) Depois de scroll até ao fim, `.fair-tabs` continua com `getBoundingClientRect().top >= 0` e visível.
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar `shell.js`, CSS e a ligação em `openFairDetail`; reconstruir o bundle CSS.
- [ ] **Passo 4:** Correr → PASS. Atualizar os e2e existentes que clicam botões das secções (`freight-quote`, `side-panel`, `cost-rubrics`, `truck-adjudication`, `rooming-grid`, `trip`, `clone-fair`, `fair-status-panel`, `same-numbers`, `screens-sweep`) para chamar `showFairTab(page, 'tudo')` logo depois de abrir a ficha, salvo onde o teste é sobre o separador; todos → PASS. `node tools/run-suite.mjs --fast` → PASS (testes de texto sobre `fairView`/`fair-jump-nav`: restrição global).
- [ ] **Passo 5:** Commit `feat(ficha): separadores por fase`.

---

### Task 4 (Tarefa 4): Topo e "Mais ▾" reduzidos; barra de ações da fase

**Ficheiros:** Modificar `public/modules/fair-page/shell.js`, `public/modules/fair-project-ui.js` (linha 56, topo), `public/styles/fair-page.css`. Teste: acrescentar a `tests/e2e/fair-tabs.e2e.mjs`.

**Interfaces:**
- Consome `PHASE_ACTIONS`, `TAB_LABELS` (Tarefa 1).
- Produz `phaseBarsHtml(fairActive: boolean) → string` — um `<div class="fair-phase-bar" data-phases="<fase>"><span class="fair-phase-bar-label">Rótulo</span>…</div>` por fase; `move` → `<button class="btn" id="<id>" title="…">label</button>`; `proxy` → `<button class="btn" data-phase-click="<id>">label</button>`. O proxy `fairClose` só é desenhado se `fairActive`. A etiqueta da fase só se vê em "Ver tudo" (onde aparecem as 5 barras).
- `bindPhaseBars(page, { toast })` — esconde (`hidden`) cada `[data-phase-click]` cujo alvo não existe; clique num proxy → `document.getElementById(id).click()`.
- Topo (restrição global): saem do topo `fairCapaBtn`, `fairFieldDashboardBtn`, `fairOfflineBriefcase`; saem do Mais `fairProcessDeliveryBtn`, `fairConflictsBtn`, `fairMission`, `fairCloseoutBtn` (todos vão para as barras como `move`, mesmo id). Entra a etiqueta da fase atual.

- [ ] **Passo 1:** Casos novos: (g) o menu Mais tem exatamente os botões `fairCloneQuick, fairSaveTemplate, fairBulk, fairDossier` + `fairClose` ou `fairReopen`; (h) cada id `move` existe uma só vez no DOM e está dentro de `.fair-phase-bar[data-phases="<a sua fase>"]`; (i) no separador Montar, "👷 Painel de Terreno" abre a janela do painel de terreno (`#modal` visível) e, no Orçamentar, o proxy "💶 Cotações de frete" abre o Comparador (`#addQuoteBtn`) sem mudar de separador; (j) numa feira encerrada (`fairReopen` visível) não há proxy `fairClose` e nenhum proxy visível tem alvo inexistente (ponto de atenção 3); (k) `[data-fair-phase]` no topo mostra "Fase: Preparar" na feira de demonstração.
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar.
- [ ] **Passo 4:** Correr `fair-tabs` → PASS; e2e e `--fast` que mexam nesses botões → PASS (texto: restrição global).
- [ ] **Passo 5:** Commit `feat(ficha): topo e Mais reduzidos, ações por fase`.

---

### Task 5 (Tarefa 5): "→" muda de separador; Transportes ida/volta

**Ficheiros:** Modificar `public/modules/fair-page/shell.js`, `public/modules/fair-status-panel.js` (`openPendencia`, `bindStatusPanel`), `public/styles/fair-page.css`. Teste: acrescentar a `tests/e2e/fair-tabs.e2e.mjs`.

**Interfaces:**
- Produz em `shell.js`: `revealFairElement(el, prefer?: phase) → void` — sobe a `el.closest('[data-phases]')` e `el.closest('.fair-page')`; se o separador ativo for `tudo` ou estiver nas fases do elemento, não faz nada; senão chama `showFairTab` com `prefer` se estiver nas fases do elemento, senão a primeira fase do elemento. Se o elemento estiver num `[data-leg]` escondido no separador ativo, muda para `fechar` (volta) ou `preparar` (ida).
- `openPendencia(abrir, { toast, fase })` passa a chamar `revealFairElement(sec, fase)` antes do scroll e, quando há `acao`, `revealFairElement(btn, fase)` antes do clique. `bindStatusPanel` passa `fase: p.fase`. `fair-status-panel.js` importa `revealFairElement` de `./fair-page/shell.js` (sem ciclo: `shell.js` não importa `fair-status-panel.js`).
- Primeira abertura com crítico (`slFairOpened:`): só faz scroll se a secção estiver visível no separador inicial; nunca muda de separador.
- CSS: `.fair-page[data-tab="preparar"] [data-leg="volta"], .fair-page[data-tab="fechar"] [data-leg="ida"]{display:none}`; quando um separador esconde todos os camiões, a secção mostra `<div class="empty" data-leg-empty>` "Sem transportes de ida." / "Sem transportes de volta." (desenhado sempre, escondido por CSS quando há camiões dessa perna).

- [ ] **Passo 1:** Casos novos: (l) separador Feira ativo, "→" numa pendência de `viagens` → separador passa a Preparar e `#fairSecTravel` fica no ecrã (ponto de atenção 2); (m) pendência de `encerramento` (feira passada) com Montar ativo → Fechar; (n) feira com um camião de data ≤ `eventEnd` e outro depois: Preparar mostra só o primeiro, Fechar só o segundo, Ver tudo os dois; feira só com camião de ida → Fechar mostra "Sem transportes de volta."; (o) os casos do `fair-status-panel.e2e.mjs` continuam a passar sem `showFairTab('tudo')` antes dos "→" (remover essa chamada nesse teste).
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar.
- [ ] **Passo 4:** Correr `fair-tabs` e `fair-status-panel` → PASS.
- [ ] **Passo 5:** Commit `feat(ficha): "→" abre o separador certo; transportes de ida e de volta`.

---

### Task 6 (Tarefa 6): Varrimento, suite e revisão visual

**Ficheiros:** Modificar `tests/e2e/screens-sweep.e2e.mjs`.

- [ ] **Passo 1:** O varrimento abre cada um dos 6 separadores da feira de demonstração a 1366 e 1024 px e verifica: sem scroll horizontal (`document.documentElement.scrollWidth <= innerWidth`), `.fair-tabs` e `.fair-phase-bar` visível dentro do ecrã; com o painel lateral aberto (ex.: "+ Camião"), `#modal.side` fica por cima do cabeçalho fixo (o ponto central do botão × do painel é o próprio botão, `elementFromPoint`).
- [ ] **Passo 2:** `node tests/e2e/screens-sweep.e2e.mjs` → PASS; `node tools/run-suite.mjs` → tudo PASS (parar antes a instância de revisão na porta 3190).
- [ ] **Passo 3:** Verificação visual na instância de revisão (`.claude/launch.json` "stand-logistics-review"): capturas de Preparar, Montar e Ver tudo a 1366 px e de Preparar a 1024 px; confirmar que nada parece partido antes de fechar a tarefa.
- [ ] **Passo 4:** Commit `test: varrimento dos separadores da ficha`.

---

### Task 7 (Tarefa 7): Lançamento v0.55.0

- [ ] **Passo 1:** Revisão final do branch (revisor independente) e correções com teste.
- [ ] **Passo 2:** Se `fair-project-ui.js` já cumprir ≤ 800 linhas e linhas ≤ 200 caracteres, retirá-lo de `structure-legacy.json` e de `.prettierignore` (Prettier); senão, deixar o `bytes` no novo tamanho e anotar o que falta.
- [ ] **Passo 3:** `release-notes/v0.55.0.txt` (linguagem do utilizador: a ficha abre na fase em que a feira está; separadores Orçamentar/Preparar/Montar/Feira/Fechar com o número de pendências; "Ver tudo" mostra a ficha completa; o separador escolhido fica lembrado; ações de cada fase por baixo dos separadores; "Mais ▾" só com ações raras; Transportes separa ida e volta; "→" do painel muda para o separador certo). Commit.
- [ ] **Passo 4:** Pedir ao utilizador autorização para lançar.
- [ ] **Passo 5:** Merge `redesign/1-esqueleto` → `main` (--no-ff) e `node tools/release.mjs 0.55.0`.
- [ ] **Passo 6:** Secção 29 no `ESTADO-PROJETO.md` (incluir os desvios à spec deste plano); memória do projeto atualizada. Próximo: subprojeto 2 (Áreas) — pedir input do uso real da v0.53–v0.55 antes da spec.
