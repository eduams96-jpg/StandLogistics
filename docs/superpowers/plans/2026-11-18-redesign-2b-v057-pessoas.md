# Redesign 2b · v0.57.0 — Pessoas & deslocações: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** Um modelo puro das pessoas de cada feira (`public/modules/people/fairPeople`) lido pela ficha e pelo "O que falta". A secção Equipa passa a **Quadro da equipa**: uma linha por pessoa com passe (editável), documentos, ida, volta e hotel·quarto, e cada falta abre o sítio certo para essa pessoa. Sai como v0.57.0.

**Arquitetura:** Módulo puro `people/`, como `money/`, importável no browser e no servidor. As contas de pessoas saem de `fair-status/derive.js` e de `fairReadiness`/`fairDocumentMissing` (`fair-project-ui.js`) para `people/`. A secção da ficha desenha a partir de `v.people`; as ligações ficam em `fair-page/sections/team-bind.js`, como `finance-bind.js`.

**Tecnologia:** JS ESM (browser + Node), CSS em `public/styles/people.css` (bundle `node tools/build-css-bundle.mjs`), testes Node (`tests/*-smoke.mjs`) e e2e Playwright (`tests/e2e/*.e2e.mjs`).

**Spec:** `docs/superpowers/specs/2026-11-18-redesign-2b-pessoas-design.md` (ler §3, §4, §5, §6 e as decisões do §10).

Pasta: `D:\CODEX\StandLogistics\work\followup\StandLogistics_Development`, branch `redesign/2b-pessoas` (a partir do `main` da v0.56.1).

## Restrições globais

- Sem alteração ao formato dos dados guardados (nenhuma migração nova).
- Estados de passe: `BADGE_STATUSES = ['Por pedir', 'Submetido no Portal', 'Emitido / Entregue', 'Não aplicável']`. Um passe conta como emitido se `/emitid|não aplic/i` (regra atual de `fair-status/areas/credenciacao.js`).
- Estados de passageiro concluídos: `TRAVEL_DONE = ['Confirmada', 'Emitida', 'Confirmada / Emitida']`; o estado por omissão é `'Por tratar'`.
- Os textos e as gravidades das pendências existentes não mudam; `fair-status-coverage-smoke` continua a passar.
- Ids mantidos: `fairSecTeam`, `fairTeamBulk`, `fairCredMatrixBtn`, `fairSecStaffing`, `fairStaffingEdit`, `fairSecStay`, `fairSecTravel`, `fairAddStay`, `fairAddTravel`, `data-fair-worker`, `data-fair-role`, `data-fair-travel`.
- Os ficheiros antigos de `tests/structure-legacy.json` (`fair-project-ui.js`, `fair-credentials-travel.js`, `travel-roundtrip.js`, …) só podem encolher; quando encolherem, baixar `bytes`. Ficheiros novos ≤ 800 linhas, linhas ≤ 200 caracteres, Prettier. Sem dependências circulares (`people/` não importa nada de `fair-status/` nem da ficha).
- Testes de texto antigos que falhem por código movido: apagar a asserção (regra do `tests/README.md`) e cobrir o comportamento num e2e.
- Textos em PT-PT. A máquina tem pouca memória: correr os e2e um de cada vez e não deixar processos `node`/`chrome-headless-shell` dos testes. Antes de `release.mjs`, o git tem de estar limpo, porque o script faz `git add -A`.

## Pontos de atenção na revisão

1. **Duas idas para a mesma pessoa** (voo cancelado e novo voo): a célula mostra a ida mais cedo; `bilhetesPorConfirmar` conta as duas viagens, como hoje. Teste na Tarefa 1.
2. **Viagem "Aluguer de Carro" ou sem data:** não é perna (não esconde o "+ volta"), mas conta nos bilhetes. Teste na Tarefa 1.
3. **Pessoa num quarto ou num voo sem estar na equipa:** aparece em "Fora da equipa", entra em `roomUnassigned`/bilhetes como hoje e gera a pendência `info`. Testes nas Tarefas 1, 2 e 5.
4. **Feira sem datas:** `identificacao` compara com hoje + 30 dias e a ida/volta vai toda para "ida" (sem `eventEnd`). O quadro não rebenta. Teste na Tarefa 1.
5. **Mudar o passe no quadro com o painel "O que falta" aberto:** grava, redesenha a ficha, desce a contagem de passes e mantém o separador e o scroll. Teste na Tarefa 5.

---

### Task 1 (Tarefa 1): Modelo `people/` (puro)

**Ficheiros:** Criar `public/modules/people/badges.js`, `public/modules/people/legs.js`, `public/modules/people/documents.js` e `public/modules/people/fair-people.js`. Teste: `tests/people-smoke.mjs`.

**Interfaces (produz):**
- `badges.js`: `BADGE_STATUSES` (os 4 da lista acima), `badgeDone(status) → boolean`.
- `legs.js`: `TRAVEL_DONE`, `passengerStatus(travel, workerId) → string`, `isLeg(travel) → boolean` (o `type` vazio ou que corresponda a `/voo|flight/i`, e com `date`), `legOf(travel, fair) → 'ida'|'volta'` ("Voo Ida"/"Voo Volta" mandam; senão `!fair.eventEnd || day(date) <= day(eventEnd)` → ida).
- `documents.js`: `documentMissing(data, teamIds) → { workerId, type }[]`, movida de `fair-status/derive.js:12-40` sem mudar a regra (todas as regras da feira; validade até `dismantleEnd || eventEnd || eventStart`); `fairEnd(fair) → 'AAAA-MM-DD'|''`.
- `fair-people.js`: `fairPeople(data, { today }) → FairPeople`, com a forma do §3 da spec e as regras do §10.1–10.3. Importa `buildFairStaffingPlan` de `../staffing-planning.js` e `accommodationIds`, `accommodationRooms` e `accommodationRoomStats` de `../operational-runtime.js` (já são puros, como em `derive.js`). `FairPeople` inclui também, para a Tarefa 2, `team` (registos `fair_team` ativos da feira), `teamIds`, `stays`, `pendingFlights` (viagens com algum passageiro por confirmar), `roomed` (Set), `missingStay`, `roomUnassigned` e `docMissing`. São os mesmos valores que `derive.js` calcula hoje e o `alojamentoAplicavel` aplica-se como lá.
- `Pessoa.identificacao`: `'ok'` se `ccNumber` e `ccExpiry ≥ fim`, ou `passportNumber` e `passportExpiry ≥ fim` (fim = `fairEnd(fair)`); sem fim, usa `today + 30 dias`.

- [ ] **Passo 1:** Escrever `tests/people-smoke.mjs` com `node:assert/strict` e `today = '2026-03-01'`. A feira tem `eventStart 2026-03-12`, `eventEnd 2026-03-15`, `dismantleEnd 2026-03-16` e 3 trabalhadores na equipa (João, Ana, Rui), mais Pedro, que está fora dela.
  - Feira sem `fair_team` → `pessoas.length === 0` e todos os totais a 0.
  - João com "Voo Ida" a 2026-03-11 (Emitida) e voo sem tipo a 2026-03-18 (Por tratar) → `ida.confirmada === true` e `volta.data === '2026-03-18'` com `confirmada === false`.
  - Ana com duas idas (03-10 e 03-11) → `ida.data === '2026-03-10'`; `bilhetesPorConfirmar` conta as duas se ambas estiverem "Por tratar".
  - Rui só com "Aluguer de Carro" (03-11, Por tratar) → `ida === null`; conta em `semIda` e `semVolta`; `bilhetesPorConfirmar` inclui-o.
  - Pedro num voo da feira → `foraDaEquipa` com `{ nome: 'Pedro', onde: 'viagem' }`; conta em `bilhetesPorConfirmar`.
  - Alojamento com João num quarto e Ana coberta sem quarto → João `alojamento.quarto !== ''`, Ana `quarto === ''`; `semQuarto`/`roomUnassigned` com Ana; Rui em `semAlojamento`; com `preparationApplicability.accommodation:false` e sem alojamentos, `alojamentoAplicavel === false` e `semAlojamento === 0`.
  - Passes: `'Não aplicável'` e `'Emitido / Entregue'` contam como emitidos; `''` passa a `'Por pedir'` e conta em `passesPorEmitir`.
  - Documentos: com a regra `{ types: ['CC ou Passaporte', 'A1'] }`, o CC do João expira a 2026-03-14 (antes de `dismantleEnd`) → João tem `documentosEmFalta` com `'CC ou Passaporte'` e `'A1'`, e `identificacao === 'atencao'`.
  - Feira sem datas → todas as viagens são ida e `identificacao` usa hoje + 30.
  - Registos `archived:true` (equipa, viagem, alojamento, documento) são ignorados.
  - Presenças: 2 registos do João com 8 h e 9,5 h → `presencas { dias: 2, horas: 17.5 }`.
  - **Mesmos números que a v0.56.1:** para os mesmos dados, `fairPeople` dá os valores que `derive()` dá hoje (correr o `derive` atual antes de mexer nele e copiar os números para o teste como constantes): `bilhetesPorConfirmar === d.pendingTravel`, `viajantes === d.travelPeople`, `semAlojamento === d.missingStay.length`, `semQuarto === d.roomUnassigned.length`, `alojamentosPorAdjudicar === d.stayOpen`, `documentosEmFalta === d.docMissing.length`.
- [ ] **Passo 2:** `node tests/people-smoke.mjs` → FAIL (o módulo não existe).
- [ ] **Passo 3:** Implementar os quatro ficheiros.
- [ ] **Passo 4:** `node tests/people-smoke.mjs` → PASS. `node tests/structure-budget-smoke.mjs` → PASS. Correr o Prettier nos ficheiros novos.
- [ ] **Passo 5:** Commit `feat(pessoas): modelo único fairPeople`.

---

### Task 2 (Tarefa 2): "O que falta", preparação e encerramento leem `fairPeople`

**Ficheiros:**
- Modificar `public/modules/fair-status/derive.js`: tira as contas de pessoas e a `documentMissing`, chama `fairPeople` e expõe `d.people`. Os campos antigos mantêm os nomes do §3 da spec.
- Modificar `public/modules/fair-status/areas/viagens.js` e `public/modules/fair-status/areas/equipa.js` para as pendências novas.
- Modificar `public/modules/fair-project-ui.js`: `fairReadiness` e `fairDocumentMissing` passam a ler `fairPeople`, e `fairDocumentMissing` desaparece se deixar de ter quem a use.
- Modificar `public/modules/fair-credentials-travel.js`: importa `BADGE_STATUSES` de `people/badges.js` e deixa de o definir; os importadores são atualizados.
- Testes: `tests/fair-status-areas-smoke.mjs` e `tests/fair-status-coverage-smoke.mjs` (se o inventário listar textos).

**Interfaces:**
- Consome: `fairPeople`, `documentMissing` e `BADGE_STATUSES` (Tarefa 1).
- Produz: `derive(data, { today }).people` (`FairPeople`) e duas pendências novas:
  - `viagens`: `"N pessoas sem voo de volta"` (texto feito com `pl(n, 'pessoa', 'pessoas')`), gravidade `atencao`, fase `preparar`, `abrir { seccao: 'fairSecTeam' }`. Só aparece se `semVolta > 0` e existir pelo menos uma ida registada (alguma `Pessoa.ida`).
  - `equipa`: `"N pessoas fora da equipa com viagem ou quarto"`, gravidade `info`, fase `preparar`, `abrir { seccao: 'fairSecTeam' }`.

- [ ] **Passo 1:** Em `fair-status-areas-smoke.mjs`, acrescentar casos. (a) Feira com 2 pessoas, ambas com ida e uma sem volta → existe a pendência "1 pessoa sem voo de volta" com `gravidade 'atencao'`. (b) Sem nenhuma ida → não existe. (c) Pedro só num quarto → "1 pessoa fora da equipa com viagem ou quarto" com `gravidade 'info'`. (d) Os textos antigos ("N bilhetes por confirmar", "N pessoas sem alojamento", "N passes por emitir") continuam iguais para a fixture atual.
- [ ] **Passo 2:** Correr → FAIL nos casos (a) e (c).
- [ ] **Passo 3:** Implementar. `fairReadiness` passa a ler `pendingTravel`, `missingStay`, `roomUnassigned` e `docMissing` de `fairPeople(d, { today })`, e a assinatura não muda. Os documentos em falta do Encerrar/Dossier passam a usar todas as regras (spec §10.5).
- [ ] **Passo 4:** `node tests/fair-status-areas-smoke.mjs`, `node tests/fair-status-coverage-smoke.mjs`, `node tests/fair-status-preparation-smoke.mjs`, `node tests/fair-status-preparation-rules-smoke.mjs` e `node tests/people-smoke.mjs` → PASS. O e2e `same-numbers` também tem de passar: correr só esse, sozinho.
- [ ] **Passo 5:** Baixar `bytes` de `fair-project-ui.js` e `fair-credentials-travel.js` em `structure-legacy.json` se tiverem encolhido. Commit `refactor(pessoas): O que falta e encerramento leem fairPeople`.

---

### Task 3 (Tarefa 3): Quadro da equipa (HTML puro + CSS)

**Ficheiros:**
- Criar `public/modules/fair-page/sections/people-board.js`.
- Modificar `public/modules/fair-page/sections/team.js` (o `membersHtml` passa a ser o quadro), `public/modules/fair-page/phases.js` (`fairSecTeam: ['preparar', 'montar']`), `public/modules/fair-page/sections/stay-travel.js` (nomes dos passageiros na linha da viagem, spec §5) e `public/modules/fair-project-ui.js` (`v.people = fairPeople(d, { today })`; `stayPeople` passa a vir de `people.pessoas` + `foraDaEquipa` com `onde: 'alojamento'`, mantendo a ordem por nome).
- Criar `public/styles/people.css` (registado no bundle como os outros; correr `node tools/build-css-bundle.mjs`).
- Teste: `tests/people-board-smoke.mjs`.

**Interfaces:**
- Consome: `FairPeople` (Tarefa 1).
- Produz: `peopleBoardHtml(v) → string`, com `v` = `{ people, esc, fmtDate, canEdit }`. Marcadores para a Tarefa 4:
  - `data-people-badge="<teamId>"` no `<select>` do passe;
  - `data-people-leg="ida|volta"` e `data-people-worker="<workerId>"` no "+ ida"/"+ volta";
  - `data-fair-travel="<travelId>"` na célula com viagem;
  - `data-people-stay="<workerId>"` no "+ alojamento";
  - `data-people-room="<stayId>"` em "sem quarto";
  - `data-people-add="<workerId>"` em "Adicionar à equipa";
  - linhas `tr[data-people-row="<workerId>"]`;
  - resumo em `[data-people-summary]`.
  - nome e célula Docs com `data-fair-worker="<workerId>"` (o clique já abre a ficha do trabalhador), ✎ com `data-fair-role`;
  - `Pessoa.impacto` não vazio → etiqueta "⚠ conflito" junto ao nome, com o texto no `title`.
- O título fica "Equipa · N pessoas" e o resumo junta só os totais diferentes de zero: "· N passes por emitir · N sem volta · N sem alojamento".

- [ ] **Passo 1:** `tests/people-board-smoke.mjs` (Node, sem DOM: verifica o HTML com regex) usando a fixture da Tarefa 1.
  - Uma `tr[data-people-row]` por pessoa da equipa, por ordem de nome.
  - O `<select data-people-badge>` do João tem `selected` em "Emitido / Entregue".
  - A Ana tem "⚠ 1" na coluna Docs, com o tipo no `title`.
  - O Rui tem `data-people-leg="ida"` e `data-people-leg="volta"`.
  - A volta do João mostra "18/03" e ⏳.
  - Existe a linha "Fora da equipa" com `data-people-add` do Pedro.
  - Com `alojamentoAplicavel:false`, a coluna Hotel mostra "—" e não tem `data-people-stay`.
  - Com `canEdit:false`, não aparece `<select>` (só o texto do estado) nem botões "+".
  - Com `impacto: 'Noutra feira'` no Rui, a linha tem "⚠ conflito" com `title="Noutra feira"`.
  - A secção mantém `id="fairSecTeam"`, `data-phases="preparar montar"`, `#fairTeamBulk` e `#fairCredMatrixBtn`.
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar. Em `people.css`, a tabela tem `width: 100%`. Abaixo de 1100 px esconde-se a coluna Função (`.people-col-role`). As células não partem datas (`white-space: nowrap` só nas datas). A página não pode ganhar scroll horizontal a 1024 px. Não usar estilos em linha.
- [ ] **Passo 4:** `node tests/people-board-smoke.mjs`, `node tests/fair-page-phases-smoke.mjs` e `node tests/structure-budget-smoke.mjs` → PASS. O e2e `fair-tabs` (o catálogo de ids passa a ter `fairSecTeam` também em Montar) → PASS: atualizar o catálogo no próprio teste.
- [ ] **Passo 5:** Commit `feat(pessoas): quadro da equipa na ficha`.

---

### Task 4 (Tarefa 4): Ações do quadro (`team-bind.js`)

**Ficheiros:**
- Criar `public/modules/fair-page/sections/team-bind.js`.
- Modificar `public/modules/fair-project-ui.js`: chama `bindPeopleBoard(fid, ctx, d, openFairDetail)` ao lado de `bindMoneySection`. A `fairQuickStay(fid, { onlyWorkerIds })` passa a aceitar a opção (as outras pessoas aparecem desmarcadas). O formulário pode sair para `team-bind.js` se isso encolher o ficheiro.
- Modificar `public/modules/travel-roundtrip.js`: `openRoundTripTravelModal(fid, ctx, { onlyWorkerIds } = {})`. As linhas das pessoas fora da lista ficam com `data-rt-on` desmarcado.

**Interfaces:**
- Consome: os marcadores da Tarefa 3, a `fairQuickTravel`/`openRoundTripTravelModal` e a `fairQuickStay`.
- Produz: `bindPeopleBoard(fairId, ctx, d, reopen)`, com `ctx` = `{ api, toast, modal, closeModal, openTravel, openQuickStay, openQuickTravel, revealFairElement }`. O `fair-project-ui.js` passa as funções que já tem. As ações:
  - **Passe:** `change` no select → grava `badgeStatus` no registo `fair_team` com o mesmo método e rota que a Matriz usa hoje (ver `openCredentialsMatrixModal` em `fair-credentials-travel.js`), depois `toast('Passe atualizado')` e `reopen(fairId)`. Se falhar: `toast` com o erro e repõe o valor anterior do select.
  - **"+ ida"/"+ volta"** → `openQuickTravel(fairId, { onlyWorkerIds: [workerId] })`.
  - **"+ alojamento"**:
    - sem alojamentos → `openQuickStay(fairId, { onlyWorkerIds: [workerId] })`;
    - com alojamentos → menu (`<details>`/lista como o Mais ▾ da ficha) com uma entrada "Juntar a <hotel>" por alojamento e "Novo alojamento…". Juntar → grava o alojamento com o `workerId` acrescentado a `workerIds` (rota igual à do quadro de quartos em `rooming-grid.js` `bindRoomingGrid`), `reopen` e depois `revealFairElement` desse quadro.
  - **"sem quarto"** → `revealFairElement` + scroll ao quadro de quartos desse `stayId` (o elemento do quadro em `#fairRoomingGrids`).
  - **"Adicionar à equipa"** → `POST /records/fair_team` `{ fairId, workerId }` (os mesmos campos que "Gerir equipa" grava para um membro novo) e depois `reopen`.

- [ ] **Passo 1:** Escrever o e2e `tests/e2e/people-board.e2e.mjs` (ver a Tarefa 5 para o resto) só com os casos destas ações:
  - mudar o passe da Ana para "Emitido / Entregue" → o registo `fair_team` fica com esse `badgeStatus` (via `api.call`) e o select continua com esse valor depois do redesenho;
  - "+ volta" do Rui → abre `#rtForm`, a linha do Rui tem `[data-rt-on]` marcado e as outras desmarcadas;
  - "+ alojamento" do Rui com um hotel existente → "Juntar a Ibis" grava o Rui no alojamento e a linha passa a "Ibis · sem quarto";
  - "Adicionar à equipa" do Pedro → o Pedro passa a ter linha no quadro.
- [ ] **Passo 2:** `node tests/e2e/people-board.e2e.mjs` → FAIL.
- [ ] **Passo 3:** Implementar.
- [ ] **Passo 4:** Correr `people-board` e depois `trip` e `rooming-grid`, um de cada vez → PASS.
- [ ] **Passo 5:** Baixar `bytes` em `structure-legacy.json` para os ficheiros antigos que encolheram. Commit `feat(pessoas): ações do quadro (passe, deslocação, alojamento, equipa)`.

---

### Task 5 (Tarefa 5): e2e de ponta a ponta e mesmos números

**Ficheiros:** `tests/e2e/people-board.e2e.mjs` (acabar), `tests/e2e/same-numbers.e2e.mjs` (alargar) e `tests/e2e/screens-sweep.e2e.mjs` (só se aparecer um problema novo do quadro).

- [ ] **Passo 1:** Em `people-board.e2e.mjs`, acrescentar:
  - **Quadro a 1366 e a 1024 px:** uma linha por pessoa; `document.documentElement.scrollWidth <= innerWidth` a 1024 px.
  - **Passe e "O que falta":** com o separador Preparar ativo, mudar o passe → o texto "N passes por emitir" do `#fairStatusPanel` desce 1 (ou a pendência desaparece), o separador continua em Preparar e `window.scrollY` não volta a 0.
  - **Separador Montar:** mostra `#fairSecTeam`.
  - **Sem erros de consola.**
- [ ] **Passo 2:** Em `same-numbers.e2e.mjs`, acrescentar um caso para a feira de demonstração (`seedDemoFair`): os números do `[data-people-summary]` (passes por emitir, sem alojamento) são iguais aos das pendências correspondentes de `fairStatus(ws, { today })`, e `fairPeople(ws, { today }).totais.bilhetesPorConfirmar` é igual ao número da pendência "bilhetes por confirmar".
- [ ] **Passo 3:** Correr `people-board`, `same-numbers`, `fair-status-panel`, `fair-tabs` e `screens-sweep`, um de cada vez → PASS.
- [ ] **Passo 4:** Commit `test(pessoas): quadro da equipa de ponta a ponta e mesmos números`.

---

### Task 6 (Tarefa 6): Comparação com dados reais, notas e preparação do lançamento

**Ficheiros:** Criar `tools/compare-people.mjs` (como o `tools/compare-money.mjs`, com os helpers de `tools/lib/real-copy.mjs`) e `release-notes/v0.57.0.txt`.

- [ ] **Passo 1:** `tools/compare-people.mjs`:
  - Para cada feira de uma cópia dos dados reais, compara o `derive` da tag `v0.56.1` (carregado com `git show v0.56.1:public/modules/fair-status/derive.js` e as dependências dele para uma pasta temporária, ou com um `git worktree` temporário; escolher a forma mais simples que funcione) com o `derive` atual nos campos `pendingTravel`, `travelPeople`, `missingStay.length`, `roomUnassigned.length`, `stayOpen`, `docMissing.length` e `teamIds.length`.
  - Imprime uma tabela com as diferenças e termina com código 0 mesmo havendo diferenças.
- [ ] **Passo 2:** `node tools/compare-people.mjs` → registar o resultado na mensagem de commit. É esperado não haver diferenças; se houver, explicá-las.
- [ ] **Passo 3:** `release-notes/v0.57.0.txt`, uma linha por novidade, em PT-PT, para o utilizador final:
  - Quadro da equipa (o que mostra por pessoa);
  - passe mudado no quadro;
  - "+ ida", "+ volta" e "+ alojamento" só para essa pessoa, com "Juntar a <hotel>";
  - "Fora da equipa";
  - as duas pendências novas;
  - viagens com nomes dos passageiros;
  - documentos do Encerrar/Dossier com todas as regras da feira.
- [ ] **Passo 4:** `node tools/run-suite.mjs --fast` → PASS.
- [ ] **Passo 5:** Commit `chore(pessoas): comparação com dados reais e notas da v0.57.0`.

O lançamento (`node tools/release.mjs 0.57.0`, depois do merge no `main` e de verificar a memória livre) e a revisão final do branch ficam fora das tarefas: fá-los o coordenador.
