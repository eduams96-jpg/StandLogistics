# Redesign 2a · v0.56.0 — Dinheiro: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** Um só cálculo do dinheiro de cada feira (`public/modules/money/fairMoney`) lido pela ficha, pelo "O que falta", pelo Financeiro e pela exportação; a secção "Apuramento de Custos" mostra as linhas de cada rubrica e as faturas sem abrir janela; faturas lançáveis a partir da ficha. Sai como v0.56.0.

**Arquitetura:** Módulo puro `money/` (como `fair-status/`), importável no browser e no servidor. As regras de dinheiro saem de `fair-quality-impact.js` para `money/`. A secção da ficha passa a desenhar a partir de `v.money`. O formulário de fatura sai de `procurement-ui.js` para `money/invoice-form.js`.

**Tecnologia:** JS ESM (browser + Node), CSS em `public/styles/money.css` (bundle `node tools/build-css-bundle.mjs`), testes Node e e2e Playwright.

**Spec:** `docs/superpowers/specs/2026-11-17-redesign-2a-dinheiro-design.md` (ler §3, §4, §5, §6 e as decisões do §10).

Pasta: `D:\CODEX\StandLogistics\work\followup\StandLogistics_Development`, branch `redesign/2a-dinheiro` (a partir do `main` da v0.55.0).

## Restrições globais

- Sem alteração ao formato dos dados guardados (nenhuma migração nova).
- As 8 rubricas oficiais, por esta ordem e com estas etiquetas: Camiões, Empilhador, Armazenamento, Antecipações, Porta Paletes Elétrico / Manual Lift, Hotel, Despesas de Mobilidade, Viagens. Rubrica extra: `Outras despesas`.
- `pago` = faturas com `status` "Paga" ou "Pago"; `porPagar = faturado − pago`; `saldo = orcamentado − comprometido`; `comprometido = adjudicado + gasto`; `adjudicado` = custos `costStage === 'Adjudicado'`, `gasto` = os restantes.
- Ids existentes mantêm-se: `fairSecFinance`, `fairPrintCostsBtn`, `fairExportCostsBtn`, `fairFinanceDetail` (passa a "Ver todas as linhas"), `fairOpenFinance`, `data-rubric-budget`, `data-rubric-cost`, `data-rubric-stands`.
- Ficheiros antigos em `tests/structure-legacy.json` (`fair-quality-impact.js`, `fair-project-ui.js`, `finance-ui.js`, `procurement-ui.js`, …) só podem encolher; baixar `bytes` quando encolherem. Ficheiros novos ≤ 800 linhas, linhas ≤ 200 caracteres, Prettier. Sem dependências circulares.
- Testes de texto antigos que falhem por código movido/removido: apagar a asserção (regra do `tests/README.md`), nunca reapontar; cobrir o comportamento num e2e.
- Textos PT-PT. A máquina tem pouca memória: correr os e2e um a um e não deixar processos `node`/`chrome-headless-shell` dos testes.

## Pontos de atenção na revisão

1. **Custo com várias faturas** (sinal + restante): a linha mostra "faturado parcialmente" e o Faturado da rubrica soma as duas. Teste na Tarefa 1 (modelo) e na Tarefa 5 (e2e).
2. **Gravar uma fatura "Paga" a partir da ficha passa o custo a Gasto com o valor da fatura** (`invoiceStatusPlan`), e a ficha redesenha com os valores novos (caminho "ops" de `fairData` incluído). Teste na Tarefa 5.
3. **Custo com categoria fora das 8 rubricas** (ex.: "Outros", importado): aparece em "Outras despesas" e a soma das linhas = total, na ficha e no Financeiro. Teste nas Tarefas 1 e 6.
4. **Escrever em "Adjudicado/Gasto" um valor menor do que as linhas ligadas**: grava 0 na linha direta e mostra o aviso. Teste na Tarefa 4.
5. **Feira sem orçamento nem custos**: secção mostra as 8 rubricas a "—", sem "Outras despesas", sem erros; Financeiro "Por feira" não divide por zero na barra de Execução. Testes nas Tarefas 4 e 6.

---

### Task 1 (Tarefa 1): Modelo `money/` (puro)

**Ficheiros:** Criar `public/modules/money/rubrics.js`, `public/modules/money/fair-money.js`. Teste: `tests/money-smoke.mjs`.

**Interfaces (produz):**
- `rubrics.js`: `RUBRICS` (array `{ id, label, short?, hint }` — copiar `QI_COST_RUBRICS` de `fair-quality-impact.js:5-14`), `RUBRIC_BY_KEY` (`trucks→Camiões, forklift→Empilhador, storage→Armazenamento, anticipation→Antecipações, pallet_lift→Porta Paletes Elétrico / Manual Lift, hotel→Hotel, mobility→Despesas de Mobilidade, flights→Viagens, travel→Viagens`), `OTHER = 'Outras despesas'`, `rubricOf(record) → string` (etiqueta oficial ou `OTHER`).
- `fair-money.js`: `fairMoney(data, { today }) → FairMoney` com a forma do §3 da spec, alterada pelo §10.1: `Linha.faturas: Fatura[]` (não `fatura`) e `Linha.estadoFatura: 'sem'|'parcial'|'faturado'`. `Fatura = { id, numero, valor, estado, pago, vencimento, vencida }`. Lê `data.fair`, `budget`, `cost`, `invoice`, `project`, `supplier` ou `suppliers`, `truck`, `accommodation`, `travel`, `fair_transport_doc`; ignora `archived`. Origem/nome conforme §3 e §10.5. Faturas por `invoice.fairId` (se presente) e `costId` (§10.3).

- [ ] **Passo 1:** `tests/money-smoke.mjs` com `node:assert`:
  - feira vazia → 8 rubricas pela ordem oficial, todas a 0, sem `Outras despesas`, totais a 0;
  - custo `{category:'Outros', amount:100}` → rubrica `Outras despesas` com 100; `totais.comprometido === soma(rubricas.comprometido)`;
  - custos Camiões 1000 `Adjudicado` + 200 sem estado → `adjudicado 1000`, `gasto 200`, `comprometido 1200`;
  - custo `linkedEntityType:'truck', linkedEntityId:t1` com `truck` `{id:t1, company:'Transportes Ribeirão'}` → `origem 'camiao'`, `origemNome 'Transportes Ribeirão'`; `isDirectRubricEntry` → `origem 'direto'`; cotação (`linkedEntityType:'freight_quote'`, `fair_transport_doc` com `docType:'freight_quote'`) → `cotacao_frete`;
  - custo 1000 com faturas 400 (`status:'Paga'`) + 300 (`status:'Recebida'`, `dueDate` < today) → `faturado 700`, `pago 400`, `porPagar 300`, `estadoFatura 'parcial'`, a de 300 em `vencidas`;
  - fatura `fairId` da feira sem `costId` → `faturasSemCusto`, conta em `totais.faturado`;
  - fatura com `costId` de custo de outra feira → `faturasSemCusto`;
  - registos `archived:true` ignorados; `semFatura` = custos com valor > 0 sem faturas;
  - orçamento: duas linhas Hotel (uma `isStandBudget`) → `orcamentado` soma; `saldo = orcamentado − comprometido`.
- [ ] **Passo 2:** `node tests/money-smoke.mjs` → FAIL (módulo não existe).
- [ ] **Passo 3:** Implementar.
- [ ] **Passo 4:** Correr → PASS; `node tests/structure-budget-smoke.mjs` → PASS; Prettier.
- [ ] **Passo 5:** Commit `feat(dinheiro): modelo único fairMoney`.

---

### Task 2 (Tarefa 2): Regras de dinheiro saem de `fair-quality-impact.js`

Refactor: o comportamento não muda.

**Ficheiros:** Criar `public/modules/money/direct-amount.js`, `public/modules/money/adjudication.js`, `public/modules/capa-tasks.js`. Modificar `public/modules/fair-quality-impact.js`, `fair-project-ui.js`, `freight-quotes-ui.js`, `travel-roundtrip.js`, `travel-ui.js`, `trip-adjudication-map.js`, `finance-ui.js`, `tests/structure-legacy.json`.

**Interfaces:**
- Consome `RUBRICS`, `RUBRIC_BY_KEY` (Tarefa 1).
- Produz: `money/direct-amount.js` → `saveDirectRubricAmount(opts)` (mesma assinatura/efeito de `fair-quality-impact.js:125`) e `rubricStandLines(budgets, fairId, rubric)`; `money/adjudication.js` → `syncEntityAdjudicationCost(opts)` (mesma assinatura/efeito de `:159`); `capa-tasks.js` → `completeCapaItem`, `ensurePlateReminder`, `plateReminderTitle` (movidas de `:232-256`, sem importar nada de `fair-quality-impact.js`).
- `fair-quality-impact.js` passa a importar o que precisa destes módulos (incluindo `RUBRICS` no lugar de `QI_COST_RUBRICS` nos usos internos, ex. linhas ~188, ~999, ~1059, ~1203, ~1227) e deixa de exportar as funções movidas; todos os importadores externos passam a importar dos módulos novos.

- [ ] **Passo 1:** Lista de usos: `grep -rn "QI_COST_RUBRICS\|saveDirectRubricAmount\|syncEntityAdjudicationCost\|rubricStandLines\|completeCapaItem\|ensurePlateReminder\|plateReminderTitle" public app tests tools` — guardar no relatório.
- [ ] **Passo 2:** Mover e atualizar importadores.
- [ ] **Passo 3:** `node tools/run-suite.mjs --fast` → PASS (asserções de texto sobre código movido: restrição global); e2e `truck-adjudication`, `trip`, `freight-quote`, `rooming-grid`, `cost-rubrics` → PASS; `structure-budget-smoke` → PASS (sem ciclos; `bytes` de `fair-quality-impact.js` baixado).
- [ ] **Passo 4:** Commit `refactor(dinheiro): regras de custos em money/ e capa-tasks.js`.

---

### Task 3 (Tarefa 3): Mesmos totais no "O que falta" e na ficha

**Ficheiros:** Modificar `public/modules/fair-status/derive.js`, `public/modules/fair-status/areas/orcamento.js`, `public/modules/fair-project-ui.js` (`adj`/`spent`, `fairContextMetrics({budget, committed})`, objeto `v`). Teste: `tests/fair-status-areas-smoke.mjs` (acrescentar casos), `tests/money-smoke.mjs`.

**Interfaces:**
- Consome `fairMoney` (Tarefa 1).
- `derive.js`: `budget` e `committed` = `fairMoney(data,{today}).totais.orcamentado` / `.comprometido`; expõe também `money` no objeto derivado (`d.money`).
- `orcamento.js`: novas pendências (texto exato, plurais reais):
  - `${n} ${n===1?'fatura vencida':'faturas vencidas'} por pagar` — `critico`, fase `fechar`, prazo = vencimento mais antigo, `abrir {seccao:'fairSecFinance', acao:'fairFinanceDetail'}`;
  - `${n} ${n===1?'custo adjudicado':'custos adjudicados'} sem fatura` — `info`, fase `fechar`, só se `today > fair.eventEnd`, mesmo `abrir`.
- `openFairDetail`: calcula `const money = fairMoney(d, { today })` uma vez e passa `v.money`; `adj`, `spent`, `budget`, `committed` usados no contexto e no resumo passam a vir de `money.totais`.

- [ ] **Passo 1:** Casos novos em `fair-status-areas-smoke`: fatura vencida não paga → pendência crítica com o texto exato e prazo; duas → plural; paga não conta; custo adjudicado sem fatura antes do fim → nada, depois do fim → pendência `info`; custo "Outros" conta para "Orçamento ultrapassado".
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar.
- [ ] **Passo 4:** `fair-status-*` smoke (incluindo `fair-status-coverage-smoke`) → PASS; e2e `same-numbers`, `fair-status-panel` → PASS; `--fast` → PASS.
- [ ] **Passo 5:** Commit `feat(dinheiro): O que falta e ficha leem fairMoney; faturas vencidas e sem fatura`.

---

### Task 4 (Tarefa 4): Secção "Apuramento de Custos" com linhas e faturas

**Ficheiros:** Modificar `public/modules/fair-page/sections/finance.js`, `public/modules/fair-project-ui.js` (remover `showFairFinanceDetail` e o seu botão; ligações novas), criar `public/styles/money.css` (+ bundle e comentário de fontes em `public/index.html`). Teste: `tests/e2e/money-section.e2e.mjs`.

**Interfaces:**
- Consome `v.money` (Tarefa 3), `rubricOf`, `OTHER` (Tarefa 1).
- Desenho conforme §4 da spec: resumo com 5 valores (Orçamento, Comprometido, Faturado, Por pagar, Saldo); tabela Rubrica | Orçamentado | Adjudicado/Gasto | Faturado | Saldo; cada rubrica com `data-money-toggle="<rubrica>"` e um bloco `[data-money-lines="<rubrica>"]` com as linhas (descrição, origem/nome, fornecedor como `data-fin-supplier`, estado, valor, faturas ou "sem fatura", botão `data-money-invoice-new="<costId>"` — ligado na Tarefa 5); "Outras despesas" só quando existir, sem inputs.
- `#fairFinanceDetail` = "Ver todas as linhas" (abre/fecha todas). Rubricas abertas em `sessionStorage['slMoneyOpen:<fairId>']` (JSON array, em `try`).
- Aviso ao editar `data-rubric-cost` abaixo das linhas ligadas (texto exato): `As linhas ligadas já somam ${euro(x)}; a linha direta fica a 0 €.` (toast).
- `data-fin-supplier` abre o perfil do fornecedor (`supplierProfile`, como na janela removida).

- [ ] **Passo 1:** `money-section.e2e.mjs` (feira de demonstração + um custo "Outros" 120 € + orçamento Hotel 3000 via API): (a) resumo mostra os 5 valores de `fairMoney` (importar o modelo e comparar com o workspace); (b) clicar `[data-money-toggle="Camiões"]` mostra a linha do camião adjudicado com "Transportes"/empresa e "sem fatura"; (c) "Ver todas as linhas" abre todas; "Outras despesas" visível com 120 €; (d) editar Orçamentado de Hotel → depois do redesenho Hotel continua aberto e o valor é o novo; (e) escrever em Adjudicado/Gasto de Camiões 100 (linhas ligadas 2650) → toast com o texto exato; (f) feira sem orçamento nem custos → 8 rubricas com "—", sem "Outras despesas", sem erros na consola; (g) `#modal` não abre ao clicar `#fairFinanceDetail`.
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar.
- [ ] **Passo 4:** `money-section`, `cost-rubrics`, `fair-tabs`, `fair-status-panel` → PASS; `--fast` → PASS (texto: restrição global).
- [ ] **Passo 5:** Commit `feat(dinheiro): apuramento com linhas por rubrica e faturas na ficha`.

---

### Task 5 (Tarefa 5): Faturas a partir da ficha

**Ficheiros:** Criar `public/modules/money/invoice-form.js`. Modificar `public/modules/procurement-ui.js` (usa o módulo), `public/modules/fair-project-ui.js` (ligações `data-money-invoice-new`, `data-money-invoice`). Teste: acrescentar a `tests/e2e/money-section.e2e.mjs`.

**Interfaces:**
- Produz `openInvoiceForm({ id = '', prefill = {}, costs, fairs, suppliers, ctx, onSaved })` — o formulário atual de `procurement-ui.js:66-72` (`editInvoice`), mesmos campos/ids (`#invoiceForm`, `#iCost`, `#iNumber`, `#iDate`, `#iDue`, `#iAmount`, `#iStatus`, `#iNotes`), mesmo `invoiceStatusPlan`; `prefill` = `{ costId, fairId, supplierId, amount }`; `onSaved(saved)` chamado depois de gravar.
- Ficha: `[data-money-invoice-new="<costId>"]` abre `openInvoiceForm` com o custo e a feira; `[data-money-invoice="<invoiceId>"]` abre para editar; `onSaved` → `openFairDetail(fid)`; a ficha tem de refletir o custo alterado por `invoiceStatusPlan` também no caminho "ops" de `fairData` (invalidar/atualizar a cache usada por `peekOpsData` ou forçar o workspace completo depois de gravar).
- Compras & Faturas passa a chamar `openInvoiceForm` (comportamento igual).

- [ ] **Passo 1:** Casos: (h) "+ Fatura" na linha do camião (2650 €) → formulário com custo selecionado e valor 2650; gravar nº "FT 1/2026", estado "Recebida", vencimento ontem → a linha mostra "FT 1/2026", a rubrica Camiões mostra Faturado 2 650 €, o painel "O que falta" mostra "1 fatura vencida por pagar"; (i) editar essa fatura para "Paga" → Por pagar volta a 0 e o custo passa a "Gasto" (valor 2650); (j) segunda fatura 1000 num custo de 2650 com uma de 1000 já → "faturado parcialmente"; (k) em Compras & Faturas, "Nova fatura" continua a abrir `#invoiceForm` e grava.
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar.
- [ ] **Passo 4:** `money-section` → PASS; testes de compras existentes (`--fast`) → PASS.
- [ ] **Passo 5:** Commit `feat(dinheiro): lançar e editar faturas a partir da ficha`.

---

### Task 6 (Tarefa 6): Financeiro "Por feira", exportação e comparativo

**Ficheiros:** Criar `public/modules/money/export.js`. Modificar `public/modules/finance-ui.js`, `public/modules/fair-quality-impact.js` (exportação/impressão/comparativo passam a usar `money/export.js`; `buildCostRubricsTable` sai), `fair-project-ui.js` (passa `invoice` à exportação). Teste: `tests/money-smoke.mjs` (export), `tests/e2e/same-numbers.e2e.mjs`, `tests/e2e/cost-rubrics.e2e.mjs`.

**Interfaces:**
- Produz `moneyRowsForExport(fm) → [{ rubrica, orcamentado, comprometido, faturado, saldo }]` (8 rubricas + "Outras despesas" se existir) e `comparisonRows(fairs, { budgets, costs, invoices }) → [{ fair, porRubrica: {label: comprometido}, outras, total }]`.
- CSV da feira: colunas atuais pela mesma ordem + "Faturado" no fim; linha "Outras despesas" quando existir. Impressão idem. Comparativo: coluna "Outras despesas" antes do total.
- Financeiro › Por feira: colunas Orçamento, Adjudicado, Gasto, Faturado, Saldo e barra de Execução (comprometido/orçamento; 0 se orçamento 0); totais de `fairMoney` com os registos da feira (incluindo faturas — a página passa a carregar `invoice`), ignorando os filtros de estado/pesquisa; linha "Sem feira" com a soma simples atual.

- [ ] **Passo 1:** `money-smoke`: `moneyRowsForExport` com custo "Outros" inclui a linha; `comparisonRows` coloca "Outros" em `outras`. e2e `same-numbers`: para a feira de demonstração com custo "Outros" 120 € e uma fatura, Comprometido e Saldo iguais na ficha (`#fairSecFinance`), no Financeiro "Por feira" e no `fairStatus` (via API); filtro de estado "Gasto" ativo não muda a linha "Por feira". e2e `cost-rubrics`: o CSV tem "Faturado" como última coluna e a linha "Outras despesas".
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar.
- [ ] **Passo 4:** `money-smoke`, `same-numbers`, `cost-rubrics` → PASS; `--fast` → PASS.
- [ ] **Passo 5:** Commit `feat(dinheiro): Financeiro, exportação e comparativo com fairMoney`.

---

### Task 7 (Tarefa 7): Varrimento, comparação com dados reais, suite

**Ficheiros:** Modificar `tests/e2e/screens-sweep.e2e.mjs` (abrir rubricas). Criar `tools/compare-money.mjs`.

- [ ] **Passo 1:** O varrimento, no separador "Ver tudo", clica "Ver todas as linhas" e verifica sem scroll horizontal a 1366 e 1024 px; abre "+ Fatura" de uma linha (janela no painel lateral, sem sair do ecrã).
- [ ] **Passo 2:** `tools/compare-money.mjs`: copia a base real como `tools/verify-real-migration.mjs` (reutilizar as funções de cópia/arranque de `tools/lib/`), abre o workspace de cada feira e escreve em `tests/CURRENT-MONEY-COMPARE.json` e no ecrã, por feira: orçamento e comprometido antigos (soma simples, como v0.55) e novos (`fairMoney`), valor em "Outras despesas", faturado, n.º de vencidas. Correr e anexar o resumo ao relatório.
- [ ] **Passo 3:** `node tests/e2e/screens-sweep.e2e.mjs` → PASS; confirmar memória livre (`FreeVirtualMemory` > 3 GB) e porta 3190 livre; `node tools/run-suite.mjs` → tudo PASS.
- [ ] **Passo 4:** Commit `test: varrimento do apuramento e comparação do dinheiro com dados reais`.

---

### Task 8 (Tarefa 8): Lançamento v0.56.0

- [ ] **Passo 1:** Revisão final do branch e correções.
- [ ] **Passo 2:** `release-notes/v0.56.0.txt` (linguagem do utilizador: linhas de cada rubrica e faturas na ficha sem abrir janela; Faturado e Por pagar; "Outras despesas"; "+ Fatura" a partir da ficha; avisos de faturas vencidas e custos sem fatura; mesmos totais na ficha, Financeiro e exportação). Commit.
- [ ] **Passo 3:** Pedir ao utilizador autorização para lançar (com a lista de decisões e a comparação com dados reais). Depois: merge `redesign/2a-dinheiro` → `main` (--no-ff) e `node tools/release.mjs 0.56.0`.
- [ ] **Passo 4:** Secção 30 no `ESTADO-PROJETO.md` (decisões minhas do §10 da spec, comparação com dados reais, pendentes); memória do projeto.
