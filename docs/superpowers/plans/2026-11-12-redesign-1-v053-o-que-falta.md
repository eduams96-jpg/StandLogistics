# Redesign 1 · v0.53.0 — Modelo único "O que falta": Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** Um só cálculo de "o que falta" (`fair-status/`) lido pela ficha da Feira, pelo Hoje e pelo resumo semanal, com o painel "O que falta" no topo da ficha. Sai como v0.53.0.

**Arquitetura:** Módulo puro `public/modules/fair-status/` (sem DOM nem `fetch`), que recebe o objeto da API `/fairs/:id/workspace` e devolve pendências, áreas, semáforo, preparação e prazos. O servidor passa a montar esse mesmo objeto numa função própria (`app/fair-workspace.mjs`) e usa-o no Hoje e no resumo semanal. A ficha substitui a Preparação, o Mapa de Controlo e a lista de problemas pelo painel "O que falta". As funções antigas só são removidas depois de o utilizador aprovar as diferenças na Preparação %.

**Tecnologia:** Node 24 ESM, testes em scripts `tests/*.mjs` (código ≠ 0 em falha) e e2e Playwright em `tests/e2e/`.

**Spec:** `docs/superpowers/specs/2026-11-12-redesign-1-esqueleto-design.md` (§2, §3 "Topo", §6 v0.53.0, §7, §8)

Pasta de trabalho: `D:\CODEX\StandLogistics\work\followup\StandLogistics_Development`, branch `redesign/1-esqueleto`.

## Restrições globais

- Sem migração de dados nem campos novos guardados.
- `fair-status/` não importa nada que toque em `document`, `window` ou `fetch`; o servidor importa-o diretamente.
- O objeto de entrada traz registos arquivados (`{archived:'all'}`): todas as regras ignoram `x.archived`.
- Ficheiros novos: ≤ 800 linhas, linhas ≤ 200 caracteres, formatados com Prettier.
- `fair-project-ui.js` está na lista de ficheiros antigos: não pode crescer em bytes (nesta etapa deve encolher).
- JS de arranque ≤ 55 023 bytes; `fair-status/` só é carregado pela ficha (lazy) ou pelo servidor.
- Textos PT-PT com plurais reais via `pl(n, singular, plural)` de `fair-status/text.js`; nunca "(s)".
- Pesos da Preparação (v0.50.1): Início 3, Fim 2, Montagem 5, Projetos 10, Equipa 25, Tarefas e requisitos 15, Viagens 12, Alojamento 12, Orçamento 10, Ficheiros 6; Equipa sem necessidades por função conta 50%.
- Paragem obrigatória: a Tarefa 7 mostra ao utilizador as diferenças da Preparação % nos dados reais e espera aprovação antes da Tarefa 8.

## Pontos de atenção na revisão

1. **Feira sem datas** (só nome) → fase `orcamentar`, nenhuma regra rebenta com datas vazias, painel mostra "Define as datas da feira". Teste na Tarefa 1.
2. **Registos arquivados** (camião apagado, tarefa arquivada) não contam como pendência. Teste na Tarefa 2.
3. **Alojamento marcado "não aplicável"** em `fair.preparationApplicability.accommodation === false` → área `alojamento` sem pendências e fora do total da preparação. Teste na Tarefa 2.
4. **Pendência cujo `abrir.acao` não existe na ficha** (botão escondido no "Mais ▾" ou secção vazia escondida) → o "→" ainda leva à secção e abre a ação. Teste e2e na Tarefa 6.
5. **Muitas feiras no Hoje** (servidor monta o workspace de cada feira) → Hoje continua a responder em < 2 s com 30 feiras. Teste na Tarefa 5.

---

### Tarefa 1: Núcleo de `fair-status` (fase, texto, agregação)

**Ficheiros:**
- Criar: `public/modules/fair-status/index.js`, `phase.js`, `text.js`, `areas/index.js`
- Teste: `tests/fair-status-smoke.mjs`

**Interfaces:**
- Produz:
  - `currentPhase(fair, today: 'AAAA-MM-DD', { hasAwardedCost: boolean }) → 'orcamentar'|'preparar'|'montar'|'feira'|'fechar'` — tabela da spec §2 por esta ordem: sem `eventStart` → orcamentar; sem custo adjudicado e `today < (buildStart||eventStart) − 30 dias` → orcamentar; `today < (buildStart||eventStart)` → preparar; `buildStart ≤ today < eventStart` → montar; `eventStart ≤ today ≤ (eventEnd||eventStart)` → feira; senão fechar.
  - `pl(n, singular, plural) → string` ("1 bilhete", "2 bilhetes"); `addDays(iso, n) → iso`.
  - `AREAS = ['equipa','transportes','credenciacao','viagens','alojamento','capa','orcamento','documentos','presencas','encerramento']` e `AREA_LABELS` (Equipa, Transportes, Credenciação, Viagens, Alojamento, Capa & Tarefas, Orçamento, Documentação, Presenças, Encerramento).
  - `fairStatus(data, { today }) → { fase, pendencias, areas, semaforo, preparacao, prazos }` (forma da spec §2). Nesta tarefa `areas/index.js` exporta `RULES = {}` (vazio) e `preparacao`/`prazos` vêm vazios; as Tarefas 2–3 preenchem.
  - Ordenação de `pendencias`: atrasadas (`prazo < today`) por prazo; depois `fase === fase atual` por prazo (sem prazo no fim); depois as restantes por ordem de `AREAS`.
  - `areas[a].estado`: `critico`→`bad`, `atencao`→`warn`, só `info`/nenhuma→`ok`. `semaforo = { estado: pior, label: 'Em dia'|'Atenção'|'Crítico', ok: nº áreas ok, total: 10 }`.

- [ ] **Passo 1:** Escrever `tests/fair-status-smoke.mjs` com os casos: `currentPhase` para cada linha da tabela (6 casos, incluindo feira só com nome e `eventEnd` vazio); `pl(1,'bilhete','bilhetes') === '1 bilhete'` e `pl(2,…) === '2 bilhetes'`; `fairStatus({fair:{name:'X'}}, {today:'2026-11-12'})` devolve `fase:'orcamentar'`, `semaforo.total === 10`, sem lançar erro; ordenação com 3 pendências injetadas por uma regra de teste (`RULES` aceita registo via `registerRule(area, fn)` exportado só para testes).
- [ ] **Passo 2:** `node tests/fair-status-smoke.mjs` → FAIL (módulo não existe).
- [ ] **Passo 3:** Implementar os 4 ficheiros.
- [ ] **Passo 4:** `node tests/fair-status-smoke.mjs` → PASS; `node tests/structure-budget-smoke.mjs` → PASS.
- [ ] **Passo 5:** Commit `feat(fair-status): núcleo — fase, agregação e ordenação`.

---

### Tarefa 2: Regras das 10 áreas

**Ficheiros:**
- Criar: `public/modules/fair-status/areas/<area>.js` (10 ficheiros), `public/modules/fair-status/derive.js`
- Modificar: `public/modules/fair-status/areas/index.js`
- Teste: `tests/fair-status-areas-smoke.mjs`

**Interfaces:**
- Consome: `pl`, `addDays`, `AREAS` (Tarefa 1); `buildFairStaffingPlan`, `normalizeStaffingNeeds` de `public/modules/staffing-planning.js`; `accommodationIds`, `accommodationRooms`, `accommodationRoomStats` de `public/modules/operational-runtime.js`; `QI_CAPA_ITEMS` de `public/modules/fair-quality-impact.js` (se importar este ficheiro puxar DOM, mover `QI_CAPA_ITEMS` para `fair-status/capa-items.js` e reexportá-lo de `fair-quality-impact.js`).
- Produz: `derive(data) → { team, teamIds, staffingPlan, pendingTravel, travelPeople, missingStay, roomUnassigned, stayOpen, docMissing, budget, committed, capa, openPoints, attendance, closeout, accommodationApplicable }` — tudo sem arquivados; `docMissing` é a lógica de `fairDocumentMissing` (`fair-project-ui.js:29`) movida para aqui. Cada `areas/<area>.js` exporta `default (data, ctx) → Pendencia[]` com `ctx = { today, fase, d: derive(data) }`.

Regras (texto exato; `fase` e `abrir` por área):

| Área | fase | Condição → texto (gravidade) | abrir |
|---|---|---|---|
| equipa | preparar | sem equipa → "Sem equipa atribuída" (atencao); plano com vagas → "`pl(n,'vaga','vagas')` em falta" (critico); equipa sem plano → "Necessidades por função por definir" (atencao) | `{seccao:'fairSecStaffing', acao:'fairStaffingEdit'}` |
| transportes | preparar | sem camiões → "Sem camiões" (atencao); não adjudicados → "`pl(n,'camião','camiões')` por adjudicar" (atencao); adjudicados sem `plate` → "`pl(n,'camião','camiões')` sem matrícula", prazo = data do camião − 2 (atencao) | `{seccao:'fairSecTransport', acao:'fairFreightQuotesBtn'}` |
| credenciacao | preparar | membros com `badgeStatus` sem "emitid" → "`pl(n,'passe','passes')` por emitir", prazo = montagem − 3 (atencao) | `{seccao:'fairSecTeam', acao:'fairCredMatrixBtn'}` |
| viagens | preparar | equipa e nenhuma viagem → "Sem viagens registadas" (atencao); `pendingTravel` → "`pl(n,'bilhete','bilhetes')` por confirmar", prazo = data do 1.º voo pendente (atencao) | `{seccao:'fairSecTravel', acao:'fairTripAdjMap'}` |
| alojamento | preparar | só se `accommodationApplicable`: sem alojamento e com equipa → "Sem alojamento" (atencao); `missingStay` → "`pl(n,'pessoa','pessoas')` sem alojamento"; `roomUnassigned` → "… sem quarto"; `stayOpen` → "`pl(n,'alojamento','alojamentos')` por adjudicar" (atencao) | `{seccao:'fairSecStay'}` |
| capa | preparar | cada alínea da Capa por concluir (não "Concluído"/"Não aplicável", não em `fair.removedCapaIds`) → texto = rótulo + (" · Cliente" se `handledBy==='Cliente'`), prazo = `due`; cada tarefa/requisito aberto não-Capa → título, prazo = `due`. Gravidade: atrasada → critico, senão atencao | `{seccao:'fairSecTasks', acao:'fairCapaBtn'}` |
| orcamento | orcamentar | sem `eventStart` → "Define as datas da feira" (atencao, abrir `{seccao:'fairStatusPanel', acao:'fairEdit'}`); sem orçamento → "Sem orçamento" (atencao); `committed > budget` → "Orçamento ultrapassado em <euro>" (critico) | `{seccao:'fairSecFinance', acao:'fairFinanceDetail'}` |
| documentos | preparar | `docMissing` → "`pl(n,'documento obrigatório','documentos obrigatórios')` em falta" (critico); sem ficheiros, custos, RFQ nem faturas → "Sem ficheiros nem custos registados" (atencao) | `{seccao:'fairSecDocs'}` |
| presencas | montar | `today ≥ montagem` e sem registos → "Sem registos de presença" (atencao); antes da montagem nada | `{seccao:'fairSecAttendance'}` |
| encerramento | fechar | `today > eventEnd` e sem `fair_closeout` → "Relatório pós-feira em falta" (atencao); antes nada | `{seccao:'fairSecCloseout'}` |

- [ ] **Passo 1:** Escrever `tests/fair-status-areas-smoke.mjs`: para cada área um caso que gera a pendência com o texto exato da tabela e um que não gera; caso "arquivados não contam" (camião `archived:true` → transportes sem pendência "por adjudicar"); caso "alojamento não aplicável" (`preparationApplicability:{accommodation:false}` → zero pendências de alojamento); feira de demonstração (`tests/e2e/helpers/demo-fair.mjs` reproduzida como objeto literal no teste) → `semaforo.estado` e contagem por área fixados.
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar `derive.js` e as 10 regras; registar em `areas/index.js`.
- [ ] **Passo 4:** Correr → PASS; `fair-status-smoke` continua PASS.
- [ ] **Passo 5:** Commit `feat(fair-status): regras das 10 áreas`.

---

### Tarefa 3: Preparação % e prazos

**Ficheiros:**
- Criar: `public/modules/fair-status/preparation.js`, `public/modules/fair-status/deadlines.js`
- Modificar: `public/modules/fair-status/index.js`
- Teste: acrescentar a `tests/fair-status-areas-smoke.mjs`

**Interfaces:**
- Consome: `derive(data)` (Tarefa 2).
- Produz:
  - `preparation(data, d) → { pct: 0..100 inteiro, criterios: [{ key, label, peso, completo: 0..1, aplicavel }], configurada: boolean }` — mesmos critérios, pesos e aplicabilidades de `fairPreparation` (`public/modules/fair-preparation.js`), lidos de `d`.
  - `deadlines(data, d, { today, days = 14 }) → [{ data, texto, abrir, atrasado }]` — mesmas fontes de `upcomingDeadlines` (`control-map.js:31`): fases da feira, tarefas, voos/hotel por adjudicar, camiões sem matrícula, passes 3 dias antes da montagem.
- Regra de coerência: área `ok` ⇒ critério correspondente com `completo === 1` (equipa↔team, viagens↔travel, alojamento↔accommodation, capa↔points, orcamento↔budget, documentos↔evidence).

- [ ] **Passo 1:** Testes: (a) para 6 cenários fixos, `preparation(...).pct === fairPreparation(...).score` (a função antiga ainda existe e é importada no teste); (b) coerência área↔critério nos mesmos 6 cenários; (c) `deadlines` com um voo por adjudicar daqui a 3 dias e uma tarefa atrasada → 2 entradas, a atrasada primeiro com `atrasado:true`.
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar e ligar em `index.js` (`preparacao`, `prazos`).
- [ ] **Passo 4:** Correr → PASS.
- [ ] **Passo 5:** Commit `feat(fair-status): preparação e prazos`.

---

### Tarefa 4: Referência dos indicadores antigos

**Ficheiros:**
- Criar: `tools/capture-legacy-indicators.mjs`, `tests/fixtures/legacy-indicators.json`, `tests/fair-status-coverage-smoke.mjs`

**Interfaces:**
- Consome: helpers e2e (`startServer`, `apiClient`, `openApp`, `seedDemoFair`), `fairStatus`.
- Produz: `legacy-indicators.json` = `[{ cenario, preparacao: n, mapa: [{ area, estado, texto }], hoje: { readiness, score }, falta: [texto] }]` para 4 cenários: feira só com nome; feira de demonstração; demonstração + 2 bilhetes por confirmar + orçamento ultrapassado; feira já terminada sem relatório.

- [ ] **Passo 1:** Escrever `tools/capture-legacy-indicators.mjs` que, com o código atual (antes da Tarefa 6), cria os 4 cenários pela API, lê na ficha o Mapa de Controlo (texto e classe de cada quadrado) e a Preparação %, lê `GET /api/operations/command-center` (linha da feira) e `GET /api/automations/weekly-preview` (linha "Falta:"), e grava o JSON. Correr uma vez e fazer commit do JSON.
- [ ] **Passo 2:** Escrever `tests/fair-status-coverage-smoke.mjs`: para cada cenário, reconstrói o objeto de workspace pela API e confirma que **cada** quadrado `warn`/`bad` do mapa antigo tem a área correspondente `warn`/`bad` em `fairStatus`, exceto as diferenças aceites listadas no próprio teste com o motivo: `presencas` antes da montagem passa de `warn` a `ok`; `encerramento` antes do fim passa de `warn` a `ok`. Cada texto de `falta` tem uma pendência com o mesmo número.
- [ ] **Passo 3:** Correr → PASS (se falhar, corrigir a regra da Tarefa 2, nunca o JSON).
- [ ] **Passo 4:** Commit `test(fair-status): referência dos indicadores antigos e cobertura`.

---

### Tarefa 5: Servidor — workspace partilhado, Hoje e resumo semanal

**Ficheiros:**
- Criar: `app/fair-workspace.mjs`
- Modificar: `app/server.mjs` (handler `/fairs/:id/workspace`, ~linha 253; `weeklyContent`, ~linha 59), `app/operations.mjs` (`operationalCommandCenter`), `app/weekly-summary.mjs`
- Teste: `tests/e2e/same-numbers.e2e.mjs` (parte API), `tests/today-performance-smoke.mjs`

**Interfaces:**
- Produz: `fairWorkspace(fairId, { baseOps = false }) → objeto` igual ao que o handler devolve hoje (mesmas chaves: `fair, suppliers, contact, occurrence, rfq, invoice, fair_doc_rule, fair_checklist, fair_attendance, fair_closeout, fair_transport_doc, files, allFairs, allTeam, availability, workers, documents, fair_team, project, travel, accommodation, truck, requirement, task, budget, cost`). O handler passa a ser `jsonRes(res,200,{ok:true,mode,...fairWorkspace(id,{baseOps})})`.
- `operationalCommandCenter` mantém o formato de cada linha (`fairs[]`), mas `score`, `readiness`, `preparation`, `openPoints`, `pendingTravel`, `missingStay`, `missingRoom`, `capaDone`, `capaTotal` passam a vir de `fairStatus(fairWorkspace(id), {today})`. Acrescenta `status: { semaforo, pendencias: n, fase }`. `readiness`: `bad`→`critical`, `warn`→`attention`, `ok`→`ready`; feira sem `preparacao.configurada` → `setup`.
- `weeklySummaryContent` usa `fairStatus` por feira: linha "Falta:" = textos das pendências `critico`/`atencao` (máx. 6, "e mais N"); prazos de `prazos`. `fairMissing` deixa de ser usado.

- [ ] **Passo 1:** Escrever `tests/e2e/same-numbers.e2e.mjs` (só API nesta tarefa): feira de demonstração → `command-center` linha `status.semaforo.estado` e `status.pendencias` iguais a `fairStatus(workspace)` calculado no próprio teste; `weekly-preview` contém cada texto `critico`/`atencao`. Escrever `tests/today-performance-smoke.mjs`: 30 feiras com equipa, voos e quartos criadas pela API → `GET /api/operations/command-center` responde em < 2000 ms.
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar `fair-workspace.mjs` e ligar os três consumidores.
- [ ] **Passo 4:** Correr os dois testes → PASS; `node tests/e2e/weekly-summary.e2e.mjs` → PASS; `node tools/run-suite.mjs --fast` → tudo PASS (ajustar testes de texto que verificavam as linhas removidas, segundo `tests/README.md`).
- [ ] **Passo 5:** Commit `feat(servidor): Hoje e resumo semanal usam o modelo fair-status`.

---

### Tarefa 6: Painel "O que falta" na ficha

**Ficheiros:**
- Criar: `public/modules/fair-status-panel.js`, `public/styles/fair-status-panel.css`
- Modificar: `public/modules/fair-project-ui.js` (cálculo de `r`/`preparation` em ~linhas 38–44, Mapa de Controlo em ~linha 80, explicação da preparação), `public/modules/control-map.js` (fica só com `bindControlMap`/`openQuickAdd` e o menu "＋ Criar"), `public/index.html` (fonte CSS no comentário do bundle)
- Teste: `tests/e2e/fair-status-panel.e2e.mjs`; acrescentar a `tests/e2e/same-numbers.e2e.mjs`

**Interfaces:**
- Consome: `fairStatus` (Tarefas 1–3), `AREA_LABELS`.
- Produz: `statusPanelHtml(status, { esc, fmtDate }) → string` (raiz `<section id="fairStatusPanel">`) e `bindStatusPanel(root, { openSection(seccao), clickAction(acao) })`.
  - Topo: semáforo + "n/10 áreas em dia" + "Preparação N%" + fase atual; até 5 pendências (ordem de `pendencias`), cada uma com `data-status-go="<índice>"` e "→"; botão "Ver tudo" (`data-status-all`) que mostra todas agrupadas por área e a grelha das 10 áreas (`data-status-area="<area>"`, classes `ok|warn|bad`).
  - Feira sem pendências: "Tudo em dia nesta fase."
  - "→": `openSection(seccao)` faz scroll até `#<seccao>` (mostrando-a mesmo que esteja escondida como secção vazia) e, se `acao` existir, clica `#<acao>`; se o botão estiver dentro do "Mais ▾", abre o menu primeiro.
- O painel substitui na ficha: a caixa "Preparação …%", a lista "Ainda por configurar"/problemas e a secção "Mapa de Controlo" (a grelha passa para o "Ver tudo"; "📋 Copiar resumo" e "＋ Criar" mantêm-se no painel com os mesmos ids `cmCopySummary`, `cmQuickBtn`).

- [ ] **Passo 1:** Escrever `tests/e2e/fair-status-panel.e2e.mjs`: (a) feira de demonstração → painel visível no topo com o semáforo e "n/10" iguais a `fairStatus` calculado no teste a partir do workspace; (b) clicar "→" da pendência de transportes abre o Comparador de Cotações (`#addQuoteBtn` visível); (c) pendência cuja ação está no "Mais ▾" (forçar uma de capa com `acao:'fairCapaBtn'`) → abre; (d) "Ver tudo" mostra 10 quadrados; (e) feira só com nome → primeira pendência "Define as datas da feira" e "→" abre `#fairForm`. Acrescentar a `same-numbers.e2e.mjs`: ficha, Hoje (cartão da feira) e `weekly-preview` mostram o mesmo número de pendências e o mesmo semáforo.
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar o painel, ligar na ficha e retirar os blocos substituídos; `fair-project-ui.js` deve ficar mais pequeno em bytes (confirmar com `node tests/structure-budget-smoke.mjs`; atualizar o seu `bytes` em `structure-legacy.json` para o valor novo, que é menor). Regenerar o CSS: `node tools/build-css-bundle.mjs`.
- [ ] **Passo 4:** Correr os e2e novos, `screens-sweep.e2e.mjs` e `run-suite --fast` → PASS.
- [ ] **Passo 5:** Commit `feat(ficha): painel "O que falta" no topo, ligado ao modelo único`.

---

### Tarefa 7: Comparar a Preparação % nos dados reais — PARAGEM

**Ficheiros:** Criar `tools/compare-preparation.mjs`

**Interfaces:** Consome `fairPreparation` (ainda presente), `fairStatus`, `fairWorkspace`, `tools/lib/real-data-dir.mjs`, `tools/lib/spawn-server.mjs` (mesmo método de cópia de `verify-real-migration.mjs`).

- [ ] **Passo 1:** O script copia a base real (backup), arranca o servidor sobre a cópia com admin temporário, e para cada feira imprime `nome | fase | antiga % | nova % | semáforo antigo | novo | diferença` e as pendências novas. A cópia é apagada no fim.
- [ ] **Passo 2:** Correr nos dados reais e **mostrar a tabela ao utilizador**. Parar até ele aprovar. Se pedir ajustes, voltar à Tarefa 2/3 com testes novos.
- [ ] **Passo 3:** Commit `feat(ferramentas): comparação da preparação antiga/nova`.

---

### Tarefa 8: Remover o que foi substituído

**Ficheiros:**
- Remover: `public/modules/fair-preparation.js` (exceto `preparationExplanationHtml`, que passa para `fair-status-panel.js` lendo `preparacao.criterios`); `overallHealth`, `upcomingDeadlines`, `controlSummaryText`, `controlMapSectionHtml` de `control-map.js` (o resumo "Copiar resumo" passa a `statusSummaryText(status)` em `fair-status-panel.js`); `fairMissing` de `app/weekly-summary.mjs`; regras de "falta"/`fairPreparation` em `app/operations.mjs`.
- Modificar: testes que importam as funções removidas — apagar o teste de texto e garantir que o comportamento está coberto por `fair-status-*-smoke` ou e2e (regra do `tests/README.md`); a Tarefa 3 (a) deixa de comparar com `fairPreparation` e passa a comparar com os valores fixados em `tests/fixtures/legacy-indicators.json`.

- [ ] **Passo 1:** `grep -rn "fairPreparation\|overallHealth\|upcomingDeadlines\|fairMissing\|controlMapSectionHtml" app public tests` → lista de sítios a tratar.
- [ ] **Passo 2:** Remover, ajustar e correr `node tools/run-suite.mjs --fast` → PASS; `grep` do passo 1 só encontra os ficheiros de histórico/fixtures.
- [ ] **Passo 3:** Commit `refactor: remove os indicadores antigos substituídos por fair-status`.

---

### Tarefa 9: Lançamento v0.53.0

- [ ] **Passo 1:** `node tools/run-suite.mjs` (completa) → tudo PASS; varrimento sem `KNOWN`.
- [ ] **Passo 2:** Revisão final do branch (executing-plans: revisor independente) e correções.
- [ ] **Passo 3:** `release-notes/v0.53.0.txt`, em linguagem do utilizador: painel "O que falta" no topo da ficha; números iguais na ficha, no Hoje e no resumo semanal; o que mudou na Preparação % (resumo da Tarefa 7). Commit.
- [ ] **Passo 4:** Merge `redesign/1-esqueleto` → `main` (--no-ff) e `node tools/release.mjs 0.53.0`. O branch continua para a v0.54.
- [ ] **Passo 5:** Secção 27 no `ESTADO-PROJETO.md` (o que mudou, comparação da preparação, pacote: ficheiros, bytes, SHA256).
