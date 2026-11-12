# Redesign 1 · v0.54.0 — Painel lateral em vez de janelas: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** As janelas da aplicação abrem num painel à direita (a ficha continua visível), as 6 grelhas grandes abrem em largura total com "← Voltar à ficha", abrir uma janela a partir de outra permite voltar atrás, e há um interruptor nas Definições para voltar às janelas centradas. Sai como v0.54.0.

**Arquitetura:** A lógica de `modal()`/`closeModal()` sai do `public/app.js` para `public/modules/modal-host.js` (`createModalHost`). As ~105 chamadas a `modal(html)` não mudam. O host decide o modo (lateral, largo ou janela clássica) e guarda uma pilha de conteúdos para "voltar". O contentor continua a ser `#modal > #modalContainer`, para que todos os seletores existentes funcionem.

**Tecnologia:** JS ESM no browser, CSS em `public/styles/side-panel.css` (bundle), testes e2e Playwright.

**Spec:** `docs/superpowers/specs/2026-11-12-redesign-1-esqueleto-design.md` §4 e §6 (v0.54.0)

Pasta de trabalho: `D:\CODEX\StandLogistics\work\followup\StandLogistics_Development`, branch `redesign/1-esqueleto` (já com o `main` da v0.53 integrado).

## Restrições globais

- Nenhuma das chamadas `modal(html)` existentes é reescrita; ids, `data-close` e botões dos formulários não mudam; o contentor continua `id="modal"` com `#modalContainer`.
- Ficheiros antigos (`public/app.js`, `public/modules/settings-ui.js`, …) não podem crescer em bytes; `app.js` deve encolher com a extração.
- JS de arranque ≤ 55 023 bytes (o `modal-host.js` é importado estaticamente pelo `app.js` e conta).
- Lateral: à direita, 45% da largura, mínimo 480 px; abaixo de 1024 px de janela ocupa a largura toda. A ficha por trás continua com scroll e clicável (sem bloquear o `body`, sem fundo escuro, sem prender o foco com Tab).
- Largo: cobre a área de conteúdo (sem tapar o menu lateral), com o botão "← Voltar à ficha" no topo (fecha o painel).
- Janelas largas reconhecidas pelo conteúdo, sem editar os módulos de origem: `#cpTruckSelect` (Plano LDM), `#credMatrixHost` (Matriz de credenciação), `#adjEmailPreview` (Quadro de adjudicação de transporte), `#tamHost` (Mapa de adjudicação de viagens), `#addQuoteBtn` (Comparador de cotações), `#rlModalHost` (Rooming List). Também aceita `modal(html, { wide: true })`.
- Um painel de cada vez: abrir outro com um painel aberto empilha o anterior (o DOM é guardado, com os valores dos campos) e mostra "← <título anterior>"; "←" repõe-no. Fechar (×, Esc, "Voltar à ficha", `data-close`, gravar) limpa a pilha.
- Alterações por gravar: se houve `input`/`change` no painel atual desde que abriu, Esc e × perguntam `confirm('Há alterações por gravar. Fechar mesmo assim?')`; os botões `data-close` "Cancelar"/"Fechar" dos formulários também. Fecho programático (`closeModal()` chamado pelo código depois de gravar) não pergunta.
- Interruptor "Janelas em painel lateral" (ligado por omissão) na página Definições, guardado em `localStorage.slLitePanelMode` (`'lateral'` | `'janela'`), como a densidade (`slLiteDensity`); desligado = comportamento da v0.53.
- Textos PT-PT; ficheiros novos com Prettier, ≤ 800 linhas, linhas ≤ 200 caracteres.

## Pontos de atenção na revisão

1. **Formulário que abre outro e depois grava** (ex.: Cotação → Adjudicar → grava e chama `closeModal()`): a pilha tem de ficar vazia e o `#modal` desaparecer. Teste na Tarefa 3.
2. **Janela aberta fora da ficha** (ex.: Nova Feira na página Feiras, Pesquisa global Ctrl+K): o painel lateral funciona igual; "Voltar à ficha" só aparece nas largas. Teste na Tarefa 2.
3. **Impressões que abrem janela nova do browser** (Imprimir do Apuramento, Rooming List): continuam a abrir janela nova; o painel não interfere. Coberto pelo e2e existente `cost-rubrics` (Tarefa 6).
4. **`ask-dialog.js` (askText) e confirm do próprio formulário** com o painel aberto: continuam por cima do painel. Teste na Tarefa 4.
5. **Ecrã 1024 px**: painel em largura total sem scroll horizontal. Coberto pelo varrimento (Tarefa 6).

---

### Tarefa 1: Extrair `modal-host.js` (comportamento igual ao atual)

**Ficheiros:** Criar `public/modules/modal-host.js`. Modificar `public/app.js` (`function modal`, `function closeModal`, teclado na linha ~104–106). Teste: `tests/modal-host-extraction-smoke.mjs`.

**Interfaces:**
- Produz `createModalHost({ $, enhanceView, markForm }) → { modal(html, opts = {}), closeModal(restore = true), back(), mode(): 'lateral'|'janela', setMode(m), isOpen(): boolean, requestClose(): boolean }`.
  - Nesta tarefa `mode()` devolve sempre `'janela'` e `modal`/`closeModal` reproduzem exatamente o código atual (classe `modal`, `modal-box`, `aria-*`, `enhanceView(box,{page:'modal',label})`, `markForm(box)`, `data-close`, clique no fundo fecha, foco inicial, `body.modal-open`, devolução do foco).
  - `requestClose()` = fecho pedido pelo utilizador (Esc/×); nesta tarefa = `closeModal()` e devolve `true`.
- `app.js`: `const modalHost=createModalHost({$,enhanceView,markForm:b=>import('./modules/form-ux.js').then(x=>x.mark(b))});function modal(h,o){return modalHost.modal(h,o)}function closeModal(r){return modalHost.closeModal(r)}`; o Esc passa a `modalHost.requestClose()`; o Tab só prende o foco quando `modalHost.mode()==='janela'`.

- [ ] **Passo 1:** `tests/modal-host-extraction-smoke.mjs`: (a) `public/app.js` importa `createModalHost` de `./modules/modal-host.js` e já não contém `m.className='modal'`; (b) tamanho de `public/app.js` < 41 690 bytes. (Teste de estrutura da extração; o comportamento fica provado pelos e2e existentes no passo 4.)
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar e ajustar `app.js`.
- [ ] **Passo 4:** `node tests/modal-host-extraction-smoke.mjs` → PASS; e2e `create-fair`, `truck-adjudication`, `freight-quote`, `fair-status-panel` → PASS; `structure-budget-smoke` → PASS (baixar o `bytes` de `app.js` em `structure-legacy.json` para o novo tamanho).
- [ ] **Passo 5:** Commit `refactor: janelas passam a ser geridas por modal-host.js`.

---

### Tarefa 2: Modo lateral e modo largo

**Ficheiros:** Modificar `public/modules/modal-host.js`. Criar `public/styles/side-panel.css` (+ `tools/build-css-bundle.mjs`, comentário de fontes em `public/index.html`). Teste: `tests/e2e/side-panel.e2e.mjs`.

**Interfaces:**
- `mode()` lê `localStorage.slLitePanelMode` (omissão `'lateral'`, `try/catch`).
- Em `'lateral'`: `#modal` recebe a classe `side`; `body` recebe `side-open` (não `modal-open`); o clique fora não fecha. Se o HTML contiver um dos 6 seletores largos (ou `opts.wide`), a classe é `side wide` e é inserido no topo de `#modalContainer` `<button type="button" class="btn side-back-main" data-side-back-main>← Voltar à ficha</button>` (fecha com `requestClose`).
- CSS: `.modal.side` fixo à direita, `width:max(480px,45vw)`, altura total abaixo do cabeçalho, sem fundo escuro, sombra à esquerda, `.modal-box` sem `max-height:90vh` (scroll interno); `.modal.side.wide` cobre a área de conteúdo (à direita do menu lateral); `@media (max-width:1024px)` `.modal.side` largura 100%.

- [ ] **Passo 1:** `side-panel.e2e.mjs` com três casos: (a) na ficha da feira de demonstração, "+ Camião" abre `#modal.side`, o painel ocupa ≥ 45% e ≤ 50% da largura a 1366 px (ou ≥ 480 px), `#fairStatusPanel` continua visível e com `boundingBox().x + width` ≤ x do painel, e a ficha faz scroll com o painel aberto (`window.scrollBy` muda `scrollY`); (b) "💶 Cotações Frete" abre `#modal.side.wide` com `[data-side-back-main]` visível, e clicar nele remove `#modal`; (c) na página Feiras, "+ Nova Feira" abre `#modal.side` sem `[data-side-back-main]` (ponto de atenção 2).
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar modos e CSS; `node tools/build-css-bundle.mjs`.
- [ ] **Passo 4:** Correr → PASS; e2e existentes de formulários (`create-fair`, `trip`, `rooming-grid`, `clone-fair`) → PASS.
- [ ] **Passo 5:** Commit `feat: janelas em painel lateral e grelhas grandes em largura total`.

---

### Tarefa 3: Voltar atrás entre painéis

**Ficheiros:** Modificar `public/modules/modal-host.js`. Teste: acrescentar a `tests/e2e/side-panel.e2e.mjs`.

**Interfaces:**
- `modal(html)` com um painel aberto (modo lateral): o `#modalContainer` atual é retirado do DOM e guardado numa pilha `{ box, title }` (title = texto do `h3`); o novo mostra no topo `<button type="button" class="btn side-back" data-side-back>← <title></button>`. `back()` repõe o último da pilha (mesmo nó, com valores e handlers). `closeModal()` esvazia a pilha.
- Em modo `'janela'` mantém o comportamento atual (substitui sem pilha).

- [ ] **Passo 1:** Casos: (d) Cotações → "✓ Adjudicar" de uma cotação → aparece `[data-side-back]` com "← 💶 Comparador de Cotações…"; clicar → volta a ver `#addQuoteBtn` e a cotação na tabela; (e) Cotações → Adjudicar → "✓ Adjudicar e abrir e-mail" (aceitar o confirm, intercetar `mailto:`) → depois do gravar, `closeModal()` do código ou "Voltar à ficha" deixa `#modal` inexistente e, ao abrir "+ Camião" a seguir, não há `[data-side-back]` (pilha vazia — ponto de atenção 1); (f) formulário com texto escrito → abrir outro a partir dele → voltar → o texto continua no campo.
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar a pilha.
- [ ] **Passo 4:** Correr → PASS.
- [ ] **Passo 5:** Commit `feat: voltar ao painel anterior`.

---

### Tarefa 4: Confirmar antes de fechar com alterações por gravar

**Ficheiros:** Modificar `public/modules/modal-host.js`. Teste: acrescentar a `tests/e2e/side-panel.e2e.mjs`.

**Interfaces:**
- O host marca o painel como alterado no primeiro `input`/`change` dentro do `#modalContainer` atual (cada entrada da pilha tem o seu estado).
- `requestClose()` (Esc, × do topo, "Voltar à ficha", botões `[data-close]` do formulário): se alterado, `confirm('Há alterações por gravar. Fechar mesmo assim?')`; se o utilizador cancelar, não fecha e devolve `false`.
- Gravar com sucesso não pergunta (o código chama `closeModal()` diretamente).
- Em modo `'janela'` aplica-se a mesma pergunta (o risco de perder dados é igual).

- [ ] **Passo 1:** Casos: (g) "+ Camião", escrever na Referência, Esc → aparece o diálogo; recusar → `#modal` continua; Esc + aceitar → fecha; (h) "+ Camião" sem escrever, Esc → fecha sem diálogo; (i) "+ Camião", preencher e Guardar → fecha sem diálogo; (j) com o painel aberto, uma ação que usa `askText` (ex.: "Guardar modelo" no "Mais ▾") mostra o diálogo por cima e o painel mantém-se (ponto de atenção 4).
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar.
- [ ] **Passo 4:** Correr → PASS.
- [ ] **Passo 5:** Commit `feat: confirmar antes de fechar com alterações por gravar`.

---

### Tarefa 5: Interruptor nas Definições

**Ficheiros:** Modificar `public/modules/modal-host.js` (exporta `panelModeSettingHtml()` e `bindPanelModeSetting(root, host)`), `public/app.js` (depois de a página `settings` renderizar, insere o cartão no início de `#view`). Teste: acrescentar a `tests/e2e/side-panel.e2e.mjs`.

**Interfaces:**
- Cartão `<section class="card" id="panelModeSetting"><h4>Janelas</h4><label><input type="checkbox" id="panelModeToggle"> Janelas em painel lateral</label><small>Desligado: as janelas abrem ao centro, como antes.</small></section>`; o checkbox reflete `mode()` e `change` chama `setMode('lateral'|'janela')` e mostra `toast('Preferência guardada')`.

- [ ] **Passo 1:** Caso (k): Definições → desligar → voltar à ficha → "+ Camião" abre `#modal` sem a classe `side` (janela centrada) e o Tab prende o foco como antes; recarregar a página mantém desligado; voltar a ligar → `#modal.side`.
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar; confirmar que `app.js` continua abaixo do limite.
- [ ] **Passo 4:** Correr → PASS.
- [ ] **Passo 5:** Commit `feat: interruptor "Janelas em painel lateral" nas Definições`.

---

### Tarefa 6: Varrimento e suite

**Ficheiros:** Modificar `tests/e2e/screens-sweep.e2e.mjs`.

- [ ] **Passo 1:** O varrimento passa a, em cada janela da ficha, verificar também: `#modal` tem a classe `side`; as 6 janelas largas têm `wide` e `[data-side-back-main]`; o painel não sai do ecrã (`getBoundingClientRect().right ≤ innerWidth`). Corre-se com o modo lateral (omissão).
- [ ] **Passo 2:** `node tests/e2e/screens-sweep.e2e.mjs` → PASS a 1366 e 1024 px; `node tools/run-suite.mjs` → tudo PASS.
- [ ] **Passo 3:** Verificação visual (capturas da ficha com o painel aberto a 1366 e 1024 px e de uma janela larga) antes de fechar a tarefa.
- [ ] **Passo 4:** Commit `test: varrimento com painel lateral`.

---

### Tarefa 7: Lançamento v0.54.0

- [ ] **Passo 1:** Revisão final do branch (revisor independente) e correções.
- [ ] **Passo 2:** `release-notes/v0.54.0.txt` (linguagem do utilizador: janelas ao lado da ficha; grelhas grandes em ecrã largo com "Voltar à ficha"; "←" para voltar à janela anterior; aviso antes de fechar com alterações por gravar; interruptor nas Definições). Commit.
- [ ] **Passo 2b:** Pedir ao utilizador autorização para lançar.
- [ ] **Passo 3:** Merge `redesign/1-esqueleto` → `main` (--no-ff) e `node tools/release.mjs 0.54.0`.
- [ ] **Passo 4:** Secção 28 no `ESTADO-PROJETO.md`; memória do projeto atualizada.
