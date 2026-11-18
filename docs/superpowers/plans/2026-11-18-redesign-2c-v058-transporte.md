# Redesign 2c · v0.58.0 — Transporte & carga: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** Um modelo puro do transporte de cada feira (`public/modules/transport/fairTransport`) organizado por perna (ida = Exportação, volta = Importação: cotações → adjudicação → camião → documentos), lido pela ficha e pelo "O que falta". A secção Transportes passa a mostrar uma linha por perna. Um painel "Transporte" junta cotações, adjudicação (quadro + e-mail) e camiões. Uma cotação adjudicada conta como adjudicação das pernas que cobre, sem um segundo custo. Sai como v0.58.0.

**Arquitetura:** Módulo puro `transport/`, como `money/` e `people/`. Entra por `fair-status/derive.js` (`d.transport`). O código de adjudicação sai de `fair-quality-impact.js` e o das cotações sai de `freight-quotes-ui.js`, ambos para `transport/`. A secção desenha a partir de `v.transport`. As ligações ficam em `fair-page/sections/transport-bind.js` e os formulários de camião/documento em `transport/truck-form.js`.

**Tecnologia:** JS ESM (browser + Node). CSS em `public/styles/transport.css` (com `node tools/build-css-bundle.mjs`). Testes Node `tests/*-smoke.mjs` e e2e Playwright `tests/e2e/*.e2e.mjs` (helpers em `tests/e2e/helpers/`).

**Spec:** `docs/superpowers/specs/2026-11-18-redesign-2c-transporte-design.md` (ler §3, §4, §5, §6 e as decisões do §8).

Pasta: `D:\CODEX\StandLogistics\work\followup\StandLogistics_Development`, branch `redesign/2c-transporte` (a partir do `main` da v0.57.0).

## Restrições globais

- Sem migração. Só se acrescentam campos opcionais: `truck.quoteId`, `truck.leg` ('ida'|'volta') e `freight_quote.includesReturn` (boolean).
- Perna de um camião: `truck.leg` se existir; senão `ida`, a menos que `day(truck.date) > day(fair.eventEnd)`, e então `volta` (a regra atual de `truckLeg`).
- Uma cotação cobre a `ida` se `exportPrice > 0` ou se não tiver preço por perna (só `priceBase`/`amount`). Cobre a `volta` se `importPrice > 0` ou se `voltaIncluida(q)`. `voltaIncluida(q)` = `q.includesReturn`, quando o campo existe; senão `importPrice == 0 && exportPrice > 0 && /import/i.test(route)`.
- Cotação ativa = não `archived` e estado diferente de `Recusada`/`Expirada`. Camião adjudicado = `status === 'Adjudicado'`.
- Dano aberto = o estado tem `/Pendente|Enviada/` (a regra de `buildCargoClaimsModel`).
- Ids que se mantêm no DOM: `fairSecTransport`, `fairSecAdjudicationBtn`, `fairFreightQuotesBtn`, `fairCargoPlannerBtn`, `fairVenueHandlingBtn`, `fairCargoClaimsBtn`, `fairFleetTimelineBtn`, `fairAddTruck`, `fairAddTransportDoc`, `data-fair-truck`, `data-truck-adjudicate`, `data-truck-cargo`, `data-truck-claim`, `data-truck-add-doc`, `data-transport-doc-edit`, `data-leg`, `data-leg-empty`. Id novo: `fairTransportPanelBtn`.
- O texto do e-mail de adjudicação, o quadro e a assinatura não mudam. Os testes atuais (`feedback-round3-v050-smoke`, `feedback-round4-v051-smoke`, `feedback-ronda-geral-smoke`) dão os mesmos resultados, só com os imports novos.
- `transport/` não importa nada de `fair-status/`, da ficha nem de `fair-quality-impact.js`.
- Os ficheiros de `tests/structure-legacy.json` só podem encolher; quando encolherem, baixar os `bytes`. Ficheiros novos: no máximo 800 linhas, linhas de no máximo 200 caracteres, Prettier, sem estilos em linha nos ficheiros novos de HTML.
- Testes de texto antigos que falhem por código movido: apagar a asserção (regra do `tests/README.md`) e cobrir o comportamento num smoke ou e2e.
- Textos em PT-PT. A máquina tem pouca memória: correr os e2e um de cada vez e não deixar processos `node`/`chrome-headless-shell` dos testes.

## Pontos de atenção na revisão

1. **Feira real (Exporiva):** cotação "teste" adjudicada (exportação 1 750 €, importação 0 €, rota "… (Exportação e Importação)") e um camião vazio sem data. Esperado: ida e volta adjudicadas pela cotação, o camião na ida com "✓ Adjudicado (cotação)", sem "por adjudicar", e a pendência "1 camião sem matrícula". O custo na rubrica Camiões fica 1 750 €. Fixture na Tarefa 1 e comparação na Tarefa 8.
2. **Volta por outra transportadora:** a cotação A só de exportação está adjudicada e a cotação B só de importação é adjudicada depois. A continua `Adjudicada`, o custo de A mantém-se e os dois custos somam. Teste na Tarefa 3.
3. **Camião antigo já adjudicado com custo próprio numa perna coberta por uma cotação adjudicada:** não se apaga nenhum custo; aparece "Transporte com custo a dobrar". Testes nas Tarefas 1, 3 e 4.
4. **Painel no modo janela (`slLitePanelMode = 'janela'`):** abrir o editor de cotação e gravar volta ao painel no passo Cotações. Fechar o painel redesenha a ficha. Teste na Tarefa 7.
5. **Camião criado sem data no passo 3 da volta:** fica na volta (`leg: 'volta'`) e não passa para a ida. Testes nas Tarefas 1 e 7.

---

### Task 1 (Tarefa 1): Modelo `transport/` (puro)

**Ficheiros:**
- Criar `public/modules/transport/quotes.js`, para onde se move `buildFreightQuotesModel`, `FREIGHT_VEHICLE_TYPES` e `FREIGHT_QUOTE_STATUSES` (vêm de `freight-quotes-ui.js`, que passa a importá-los de lá; sem reexportar).
- Criar `public/modules/transport/legs.js` e `public/modules/transport/fair-transport.js`.
- Modificar `public/modules/fair-page/phases.js`: `truckLeg` passa a ser importado de `transport/legs.js` e reexportado (`export { truckLeg }`), porque a ficha o importa de lá.
- Teste: `tests/transport-smoke.mjs`.

**Interfaces (produz):**
- `quotes.js`: `buildFreightQuotesModel(...)` igual ao atual, mas cada cotação ganha `pernas: ('ida'|'volta')[]`, `voltaIncluida: boolean` e `precoPerna: { ida, volta }` (com sobretaxa; uma volta incluída vale 0). Também `quoteLegs(doc) → ('ida'|'volta')[]` e `voltaIncluida(doc) → boolean`.
- `legs.js`: `truckLeg(truck, fair) → 'ida'|'volta'` e `transportDocKind(doc) → 'cotacao'|'carrinha'|'dano'|'recinto'|'documento'`. `freight_quote` dá `cotacao`, `support_van` dá `carrinha`, `cargo_damage_claim` dá `dano` e as regras do §8.6 da spec dão `recinto`.
- `fair-transport.js`: `fairTransport(data, { today }) → FairTransport`, com a forma do §3 da spec. Regras:
  - adjudicação: cotação primeiro; um camião com `quoteId` de uma cotação ativa nunca conta `via: 'camiao'` (§8.4);
  - `Camiao.viaCotacao`;
  - `custoADobrar` (§3.3);
  - `totais = { camioes, porAdjudicar /* pernas aplicáveis em em_cotacao */, semMatricula /* camiões em pernas adjudicadas sem plate */, semDocumento, cotacoesSemDecisao /* ativas e não Adjudicada */ }`.
  - `Perna.data`: a data do primeiro camião da perna que tenha data; senão, da linha do `fair.adjudicationTable` do serviço da perna (`loadDate` para Exportação, `loadDate` para Importação); senão `''`.

- [ ] **Passo 1:** Escrever `tests/transport-smoke.mjs` com `node:assert/strict`. Feira: `eventEnd 2026-03-15`, `dismantleEnd 2026-03-16`; `today = '2026-03-01'`. Casos:
  - Sem nada → `pernas.ida.estado === 'sem_transporte'`, `pernas.volta.aplicavel === true` e todos os `totais` a 0.
  - Feira sem `dismantleStart`/`dismantleEnd`, sem cotações e sem camiões → `pernas.volta.aplicavel === false`.
  - `quoteLegs`:
    - `{exportPrice:1000}` → `['ida']`;
    - `{exportPrice:1000, importPrice:900}` → `['ida','volta']`;
    - `{priceBase:500}` → `['ida']`;
    - `{exportPrice:1750, importPrice:0, route:'Riva (Exportação e Importação)'}` → `['ida','volta']` com `voltaIncluida === true`;
    - a mesma, com `includesReturn:false` → `['ida']`.
  - Duas cotações `Recebida` (1 850 € e 1 750 €) → `pernas.ida.estado === 'em_cotacao'`, `cotacoes === 2`, `melhorPreco === 1750` e `totais.porAdjudicar === 2` (ida e volta).
  - **Fixture Exporiva** (os registos reais da spec §1, com camião sem data nem matrícula) → ida `adjudicado`, `adjudicacao.via === 'cotacao'`, `adjudicacao.valor === 1750`, volta `adjudicado` com `valor === 0`, o camião com `viaCotacao === true`, `totais.porAdjudicar === 0` e `totais.semMatricula === 1`.
  - Camião `Adjudicado`, sem cotação, com `costAmount 2650` e `plate` → ida `pronto`, `via: 'camiao'` e `valor === 2650`.
  - Camião `{ leg: 'volta' }` sem data → está em `pernas.volta.camioes`.
  - `custoADobrar`: cotação adjudicada na ida, mais um custo `freight_quote` e um custo `truck` de um camião da ida → `true`. Sem o custo `truck` → `false`.
  - Documentos:
    - um CMR com `truckId` do camião → `camioes[0].documentos.length === 1`;
    - um "Passe / Autorização de Pavilhão" sem `truckId` → `documentosGerais.length === 1`;
    - um CMR com `truckId` de um camião arquivado → vai para `documentosGerais`;
    - `support_van`, `cargo_damage_claim`, cotação e `{docType:'Time-Slot Cais'}` não são documentos;
    - `totais.semDocumento` conta os camiões adjudicados sem documento.
  - Danos: dois `cargo_damage_claim`, um "Pendente / Em Peritagem" e um "Sinistro Encerrado" → `danos { total: 2, abertos: 1 }`.
  - Arquivados: camião, cotação e documento `archived:true` são ignorados.
- [ ] **Passo 2:** `node tests/transport-smoke.mjs` → FAIL (o módulo não existe).
- [ ] **Passo 3:** Implementar. `freight-quotes-ui.js` importa de `transport/quotes.js`. Procurar com grep outros importadores de `buildFreightQuotesModel`/`FREIGHT_*` (em `public`, `app`, `tests` e `tools`) e atualizá-los.
- [ ] **Passo 4:** `node tests/transport-smoke.mjs`, `node tests/fair-page-phases-smoke.mjs` e `node tests/structure-budget-smoke.mjs` → PASS. Correr o Prettier nos ficheiros novos.
- [ ] **Passo 5:** Commit `feat(transporte): modelo único fairTransport`.

---

### Task 2 (Tarefa 2): Adjudicação (quadro + e-mail) sai de `fair-quality-impact.js`

Mudança de lugar sem mudança de comportamento.

**Ficheiros:**
- Criar `public/modules/email-signature.js`, com `DEFAULT_EMAIL_SIGNATURE`, `readEmailSignature` e `signatureHtml` movidos sem mudanças.
- Criar `public/modules/transport/adjudication-email.js`, com `generateTransportAdjudicationEmail`, `defaultAdjudicationRows`, `adjudicationTotal`, `adjudicationTableHtml`, `adjudicationTableText`, `adjudicationEmailSubject`, `ADJUDICATION_NOTES`, `adjudicationEmailHtml` e os seus auxiliares. `QI_DEFAULT_ADDRESS` fica em `fair-quality-impact.js` ou passa para aqui, e quem a usa importa-a do sítio onde ficar: escolher o lado que não cria import circular.
- Criar `public/modules/transport/adjudication-editor.js`:
  - `renderAdjudicationEditor(container, { fair, quotes, quote, to, onConfirm, ctx }) → { save(): Promise, read(): rows }` desenha o quadro + e-mail **dentro de `container`**, com os mesmos ids (`adjTo`, `adjSubject`, `adjEmailPreview`, `adjSignature`, `adjPrintBtn`, `adjSaveBtn`, `adjCopyBtn`, `adjMailBtn`, `adjTotal`), as mesmas classes e o mesmo comportamento de `openAdjudicationEmailModal` hoje;
  - `openAdjudicationEmailModal(fair, trucks, ctx, quotes, opts)` fica como invólucro: abre `ctx.modal` com o cabeçalho atual e chama `renderAdjudicationEditor` no corpo.
- Modificar `public/modules/fair-quality-impact.js`: remover o que saiu e `openFairTransportHubModal`; sem reexportar.
- Modificar os importadores: `fair-printables.js` (assinatura), `fair-project-ui.js` (`fairSecAdjudicationBtn`), `freight-quotes-ui.js` e os três testes `feedback-*`.

**Interfaces:**
- Produz `renderAdjudicationEditor` (usado pela Tarefa 7) e os módulos acima.

- [ ] **Passo 1:** Atualizar os imports dos três testes `feedback-*` para os módulos novos (assinatura de `../public/modules/email-signature.js`; o resto de `../public/modules/transport/adjudication-email.js`).
- [ ] **Passo 2:** Correr os três → FAIL (os módulos não existem).
- [ ] **Passo 3:** Mover. Confirmar com `grep -rn "openFairTransportHubModal\|adjudicationEmailHtml\|readEmailSignature\|signatureHtml\|defaultAdjudicationRows" public app tests tools` que não fica nenhum import antigo.
- [ ] **Passo 4:** Correr os três `feedback-*`, `node tests/structure-budget-smoke.mjs` (baixar `bytes` de `fair-quality-impact.js`) e os e2e `freight-quote` e `truck-adjudication` → PASS.
- [ ] **Passo 5:** Commit `refactor(transporte): adjudicação e assinatura saem de fair-quality-impact`.

---

### Task 3 (Tarefa 3): Adjudicar por perna e ligar camiões

**Ficheiros:**
- Modificar `public/modules/money/adjudication.js`: `syncEntityAdjudicationCost` aceita `replaceQuoteIds?: string[]`.
  - Com a opção, só apaga os custos `freight_quote` cujo `linkedEntityId` esteja na lista.
  - Sem a opção, comporta-se como hoje.
- Criar `public/modules/transport/award.js`.
- Criar `public/modules/transport/quote-form.js`: o editor de cotação (`openQuoteEditor`), os desvios (`openExtraCostsEditor`) e o WhatsApp saem de `freight-quotes-ui.js`. Junta a caixa "Volta incluída no preço" (`#fqIncludesReturn`), pré-marcada com `voltaIncluida(quote)` e gravada em `includesReturn`.
- Modificar `public/modules/freight-quotes-ui.js`: o "✓ Adjudicar" usa `awardQuote`.
- Teste: `tests/transport-award-smoke.mjs` (com uma `api` falsa que regista as chamadas e guarda os registos em memória).

**Interfaces:**
- Consome: `buildFreightQuotesModel`, `quoteLegs` e `truckLeg` (Tarefa 1), e `syncEntityAdjudicationCost`.
- Produz: `awardQuote({ fairId, fair, quoteId, quotes /* fair_transport_doc */, trucks, costs, api }) → Promise<{ linkedTruckIds: string[] }>`:
  1. a cotação passa a `Adjudicada`;
  2. as outras cotações `Adjudicada` que partilhem alguma perna passam a `Recusada`;
  3. `syncEntityAdjudicationCost({ …, entityType: 'freight_quote', amount: priceTotal, replaceQuoteIds: <as cotações recusadas no passo 2> })`;
  4. para cada perna coberta, os camiões dessa perna sem `quoteId` e sem custo `truck` ativo ganham `PATCH { quoteId, leg, status: 'Adjudicado', company: company || carrier, supplierId: supplierId || q.supplierId }`;
  5. não cria camiões.

- [ ] **Passo 1:** Escrever `tests/transport-award-smoke.mjs`:
  - **Exporiva:** adjudicar "teste" com "Merkur" `Recebida` → Merkur continua `Recebida`. O camião vazio ganha `quoteId`, `leg: 'ida'` e `status: 'Adjudicado'`. Há 1 custo `freight_quote` de 1 750 € e nenhum custo `truck`.
  - **Volta por outra transportadora:** A (exportação 1 000 €, `includesReturn:false`) está `Adjudicada` com o seu custo; adjudicar B (importação 900 €) → A continua `Adjudicada`, o custo de A continua lá e há dois custos `freight_quote` (1 000 € e 900 €).
  - **Mesma perna:** A e C cobrem a ida; com A adjudicada, adjudicar C → A fica `Recusada` e o custo de A é apagado.
  - **Camião com custo `truck` próprio** na perna → não recebe `quoteId` e o custo `truck` não é apagado.
  - **Sem `replaceQuoteIds`:** `syncEntityAdjudicationCost` apaga todos os outros custos `freight_quote` da feira (o comportamento antigo).
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar `award.js` e `quote-form.js`, e trocar a lógica de adjudicação de `freight-quotes-ui.js` por `awardQuote`.
- [ ] **Passo 4:** `node tests/transport-award-smoke.mjs` → PASS. Correr o e2e `freight-quote` (atualizar só o que mudou de sítio) → PASS. `node tests/structure-budget-smoke.mjs` → PASS.
- [ ] **Passo 5:** Commit `feat(transporte): adjudicação por perna liga camiões sem custo a dobrar`.

---

### Task 4 (Tarefa 4): "O que falta" lê `fairTransport`

**Ficheiros:**
- Modificar `public/modules/fair-status/derive.js`: acrescentar `transport: fairTransport(data, { today })` e manter `trucks`.
- Modificar `public/modules/fair-status/areas/transportes.js` (regras do §5 da spec) e `public/modules/fair-status/deadlines.js` (um prazo por perna).
- Testes: `tests/fair-status-areas-smoke.mjs` (os casos de transportes, linhas ~80–96 e ~314) e `tests/fair-status-coverage-smoke.mjs`.

**Interfaces:**
- Consome: `fairTransport` (Tarefa 1).
- Produz: as pendências da área `transportes`, com os textos exatos abaixo. A ação `fairTransportPanelBtn` é a da Tarefa 6/7; o `abrir.passo` chega ao painel pelo proxy da barra.

| Texto | Gravidade | Fase | Condição | `abrir` |
|---|---|---|---|---|
| `Sem transporte de ida` | atencao | preparar | ida `sem_transporte` | `{ seccao: 'fairSecTransport', acao: 'fairTransportPanelBtn', passo: 'cotacoes' }` |
| `Sem transporte de volta` | atencao | fechar | volta aplicável e `sem_transporte` | o mesmo |
| `Transporte de ida por adjudicar` / `Transporte de volta por adjudicar` | atencao | preparar / fechar | perna `em_cotacao` | `{ …, passo: 'adjudicacao' }` |
| `N camiões sem matrícula` (`pl`) | atencao, prazo = data mais cedo − 2 dias (como hoje) | preparar se algum for da ida; senão fechar | camiões de pernas adjudicadas sem `plate` | `{ …, passo: 'camioes' }` |
| `Ida adjudicada sem camião` / `Volta adjudicada sem camião` | atencao, prazo = `Perna.data` − 2 dias, se houver | preparar / fechar | perna `adjudicado` sem camiões | `{ …, passo: 'camioes' }` |
| `N camiões sem documento de transporte` | info | montar | `totais.semDocumento > 0` | `{ seccao: 'fairSecTransport', acao: 'fairAddTransportDoc' }` |
| `Transporte com custo a dobrar` | atencao | preparar | `custoADobrar` | `{ seccao: 'fairSecFinance' }` |
| `N danos de carga em aberto` | atencao | fechar | `danos.abertos > 0` | `{ seccao: 'fairSecTransport', acao: 'fairCargoClaimsBtn' }` |

- **`deadlines.js`:** para cada perna com `data >= today` em `em_cotacao`, ou adjudicada com camião sem matrícula ou sem camião, cria a entrada `Transporte de ida|volta: por adjudicar|sem matrícula|sem camião` na data da perna, com destino `fairSecTransport`.
- Confirmar com grep se os textos antigos "camião por adjudicar" e "Sem camiões" aparecem noutros testes ou ficheiros (`app/`, `tests/`) e atualizá-los.

- [ ] **Passo 1:** Atualizar `fair-status-areas-smoke.mjs`:
  - base sem nada → `['Sem transporte de ida', 'Sem transporte de volta']` (a base tem datas de desmontagem; se não tiver, ajustar a expectativa e anotar);
  - camião `Em Cotação` com data 2026-12-01 → contém `Transporte de ida por adjudicar`;
  - camião adjudicado sem matrícula → `1 camião sem matrícula` com prazo 2026-11-29;
  - camião adjudicado com matrícula e sem documento → só `1 camião sem documento de transporte` (info) na ida, mais a pendência da volta;
  - fixture Exporiva → contém `1 camião sem matrícula` e não contém nenhum "por adjudicar";
  - `custoADobrar` → `Transporte com custo a dobrar`;
  - um dano aberto → `1 dano de carga em aberto`.
  Atualizar o inventário de `fair-status-coverage-smoke` com os textos novos.
- [ ] **Passo 2:** Correr os dois → FAIL.
- [ ] **Passo 3:** Implementar.
- [ ] **Passo 4:** Os dois smokes, mais `node tests/fair-status-smoke.mjs` e qualquer smoke do resumo semanal/Hoje que o grep do Passo 3 tenha apanhado → PASS.
- [ ] **Passo 5:** Commit `feat(transporte): "O que falta" por perna`.

---

### Task 5 (Tarefa 5): Secção Transportes por perna (HTML puro + CSS)

**Ficheiros:**
- Modificar `public/modules/fair-page/sections/transport.js`, que passa a receber `v.transport`.
- Modificar `public/modules/fair-project-ui.js`: `v.transport = d.status?.transport || fairTransport(d, { today })`. Usar o que já estiver calculado, se a ficha tiver o `derive`; senão calcular uma vez.
- Modificar `public/modules/fair-page/phases.js`: o `fairTransportPanelBtn` entra nas ações da barra de Preparar (como proxy, primário) no lugar de `fairFreightQuotesBtn`.
- Criar `public/styles/transport.css`, registá-lo no bundle e correr `node tools/build-css-bundle.mjs`.
- Teste: `tests/transport-section-smoke.mjs`.

**Interfaces:**
- Consome: `FairTransport` (Tarefa 1).
- Produz: `transportSectionHtml(v)`, com estes marcadores para as Tarefas 6/7:
  - linhas de perna `[data-transport-leg="ida|volta"]`, também com `data-leg` igual, para o CSS das fases;
  - passos `[data-transport-step="cotacoes|adjudicacao|camioes"]` com `data-transport-leg`;
  - "+ camião" `[data-transport-add-truck="ida|volta"]`;
  - "+ matrícula" → `data-fair-truck="<id>"`;
  - "+ CMR" → `data-truck-add-doc="<id>"`;
  - bloco `[data-transport-general-docs]` com as linhas de documento (`data-transport-doc-edit`, `data-fair-delete="fair_transport_doc|…"`);
  - linha de danos `[data-transport-claims]`;
  - barra com `#fairTransportPanelBtn` (primário), `#fairAddTruck`, `#fairAddTransportDoc` e o menu Mais ▾ com os restantes ids (`fairCargoPlannerBtn`, `fairVenueHandlingBtn`, `fairCargoClaimsBtn`, `fairFleetTimelineBtn`, `fairFreightQuotesBtn`, `fairSecAdjudicationBtn` e `fairSupportVansBtn` para as Carrinhas de apoio, um id novo). Reaproveitar o padrão de menu "Mais ▾" que a ficha já usa (procurar `Mais ▾` em `fair-page/`).
- Textos:
  - perna: `↗ Ida · carga dd/mm` / `↙ Volta · recolha dd/mm` (sem data, só `↗ Ida` / `↙ Volta`);
  - passos: `Cotações N (desde X €)`, `✓ <transportadora> <valor €>` (`incluída` quando a volta está incluída) e `Camião: sem matrícula`;
  - estado do camião `✓ Adjudicado (cotação)` quando `viaCotacao`;
  - o botão `✓ Adjudicar` do camião só aparece se a perna não tiver adjudicação.

- [ ] **Passo 1:** Escrever `tests/transport-section-smoke.mjs` (Node, regex sobre o HTML) com a fixture Exporiva da Tarefa 1:
  - duas linhas de perna, ida e volta;
  - a ida mostra `✓ teste` e `1 750` (formato do `euro` da ficha), e a volta `incluída`;
  - o camião mostra `✓ Adjudicado (cotação)` e não tem `data-truck-adjudicate`;
  - existe `#fairTransportPanelBtn`, e os 7 ids antigos continuam no HTML;
  - um documento geral aparece dentro de `[data-transport-general-docs]`;
  - sem cotações nem camiões, a ida tem `[data-transport-step="cotacoes"]` com "Pedir cotações" e não há linha de volta se `aplicavel === false`;
  - `canEdit:false` → sem botões "+" nem ×.
- [ ] **Passo 2:** Correr → FAIL.
- [ ] **Passo 3:** Implementar. `transport.css` usa as variáveis do tema (ver `public/styles/people.css`); a página não pode ganhar scroll horizontal a 1024 px (os passos da perna quebram linha).
- [ ] **Passo 4:** `node tests/transport-section-smoke.mjs`, `node tests/fair-page-phases-smoke.mjs` e `node tests/structure-budget-smoke.mjs` → PASS. Correr o e2e `fair-tabs` (atualizar o catálogo de ids no próprio teste) → PASS.
- [ ] **Passo 5:** Commit `feat(transporte): secção por perna na ficha`.

---

### Task 6 (Tarefa 6): Formulários de camião e documento (`transport/truck-form.js`)

**Ficheiros:**
- Criar `public/modules/transport/truck-form.js`. Saem de `fair-project-ui.js` as funções `fairQuickTruck`, `editFairTruck` e `fairQuickTransportDoc` (em `fair-project-ui.js` ficam chamadas de uma linha com `import()`).
- Modificar `public/modules/fair-project-ui.js`.
- Teste: o e2e `tests/e2e/truck-adjudication.e2e.mjs` (alargado).

**Interfaces:**
- Consome: `fairTransport`, `truckLeg` e `syncEntityAdjudicationCost`.
- Produz, com `ctx = { $, esc, api, records, modal, closeModal, toast, selectOptions, openFairDetail, fairData }`:
  - `openTruckForm(fid, ctx, { id?, leg?, forceAdjudicate? })`:
    - novo ou edição (substitui as duas funções);
    - campo `#etLeg` (Ida/Volta), pré-preenchido com `leg` ou `truckLeg(old, fair)` e gravado em `truck.leg`;
    - se a perna escolhida estiver adjudicada por cotação (`fairTransport(...).pernas[leg].adjudicacao?.via === 'cotacao'`), o estado mostra o texto só de leitura `Adjudicado pela cotação <transportadora>`, o valor fica escondido e a gravação faz `status: 'Adjudicado'`, `quoteId`, sem `costAmount` e sem `syncEntityAdjudicationCost`;
    - nos outros casos, o comportamento é o de hoje (adjudicar sem valor é recusado; com valor, chama `syncEntityAdjudicationCost` com `truck`).
    - Ids dos campos: manter os do `editFairTruck` (`etSupplier`, `etCompany`, `etPlate`, `etDriver`, `etDate`, `etTime`, `etCost`, `etStatus`, `etRef`) também para o "novo". O e2e antigo usa `qtSupplier`/`qtCost`: atualizá-lo.
  - `openTransportDocForm(fid, ctx, { truckId?, id? })`: igual a `fairQuickTransportDoc`.

- [ ] **Passo 1:** Em `truck-adjudication.e2e.mjs`:
  - atualizar os ids do "+ Camião";
  - novo caso: a feira tem uma cotação adjudicada (criada por `api` com `docType:'freight_quote'`, `status:'Adjudicada'`, `exportPrice`, mais o custo `freight_quote`); abrir "✎" do camião da ida → não há `#etCost` visível e há o texto `Adjudicado pela cotação`; gravar com matrícula → o camião tem `quoteId`, `status: 'Adjudicado'` e não há nenhum custo com `linkedEntityType: 'truck'`;
  - novo caso: "+ Camião" com `#etLeg = volta` e sem data → o camião aparece em `[data-transport-leg="volta"]`.
- [ ] **Passo 2:** `node tests/e2e/truck-adjudication.e2e.mjs` → FAIL.
- [ ] **Passo 3:** Implementar.
- [ ] **Passo 4:** Correr o e2e `truck-adjudication` → PASS. `node tests/structure-budget-smoke.mjs` → PASS (baixar `bytes` de `fair-project-ui.js`).
- [ ] **Passo 5:** Commit `feat(transporte): formulário de camião com perna e sem custo a dobrar`.

---

### Task 7 (Tarefa 7): Painel "Transporte" e ligações da secção

**Ficheiros:**
- Modificar `public/modules/modal-host.js`: `modal(html, { onClose })`. O `onClose` fica guardado no `#modal` quando a janela é criada (não quando é empilhada) e é chamado uma vez em `closeModal`, depois de remover.
- Criar `public/modules/transport/panel.js` e `public/modules/fair-page/sections/transport-bind.js`.
- Modificar `public/modules/fair-project-ui.js`: as ligações de `fairSecAdjudicationBtn`, `fairFreightQuotesBtn`, `fairCargoPlannerBtn`, `fairVenueHandlingBtn`, `fairCargoClaimsBtn` e `fairFleetTimelineBtn` passam para `transport-bind.js`, que é chamado ao lado de `bindPeopleBoard`.
- Modificar `public/modules/freight-quotes-ui.js`: `openFreightQuotesModal(fid, fairDataFn, ctx)` passa a abrir o painel no passo Cotações. Remover o código que ficar morto.
- Modificar `public/modules/fair-page/phases.js`: o proxy `fairTransportPanelBtn` aceita `passo`, como as outras ações com destino.
- Teste: `tests/e2e/transport-panel.e2e.mjs`, e `tests/modal-host-smoke.mjs` se existir um smoke do host (senão, cobrir no e2e).

**Interfaces:**
- Consome: `fairTransport`, `buildFreightQuotesModel`, `quote-form.js`, `awardQuote`, `renderAdjudicationEditor`, `openTruckForm` e `openTransportDocForm`.
- Produz:
  - `openTransportPanel(fid, ctx, { passo = 'cotacoes', quoteId } = {})`. Painel com `<h3>🚚 Transporte · <feira></h3>` e três blocos `[data-panel-step="cotacoes|adjudicacao|camioes"]`, com scroll até ao `passo`.
    - **Cotações:** a tabela atual, com `[data-quote-pick="<id>"]` ("✓ Escolher"); escolher redesenha o bloco Adjudicação com essa cotação (`renderAdjudicationEditor` com `quote` e `onConfirm` = `awardQuote`).
    - **Camiões:** uma linha por perna adjudicada `[data-panel-truck="ida|volta"]` com `matricula`, `motorista`, `data`, `hora` e "Gravar" (`[data-panel-truck-save]`). Grava o camião existente da perna (o primeiro) ou cria um novo com `leg`, `quoteId`, `status: 'Adjudicado'`, `company` = transportadora e `fairId`.
    - Fechar → `onClose` → `openFairDetail(fid)`.
    - Modo janela: o editor de cotação, ao gravar ou cancelar, volta a chamar `openTransportPanel(fid, ctx, { passo: 'cotacoes' })`.
  - `bindTransportSection(fid, ctx, d, reopen)`, que liga:
    - `#fairTransportPanelBtn`;
    - `[data-transport-step]` → o painel no passo;
    - `[data-transport-add-truck]` → `openTruckForm(fid, ctx, { leg })`;
    - `#fairFreightQuotesBtn` → painel em `cotacoes`;
    - `#fairSecAdjudicationBtn` → painel em `adjudicacao`;
    - `#fairSupportVansBtn` → `support-vans-ui.js` (procurar a função aberta hoje pela página ou pelo hub);
    - os outros botões, como hoje.

- [ ] **Passo 1:** Escrever `tests/e2e/transport-panel.e2e.mjs` (usar `e2e`, `createFair` e `createSupplier` dos helpers):
  1. Feira com duas cotações `Recebida` → as linhas de perna mostram `Cotações 2`. Clicar `[data-transport-step="cotacoes"]` → o painel abre com o bloco Cotações. "✓ Escolher" na mais barata, depois `#adjMailBtn` e o `confirm` aceite (`page.on('dialog', d => d.accept())`; não seguir o `mailto:`: intercetar `location.href` com `page.route` ou ver como o `freight-quote.e2e` já faz) → via `api`, há exatamente 1 custo `linkedEntityType:'freight_quote'` e a cotação está `Adjudicada`.
  2. No bloco Camiões, escrever a matrícula da ida e gravar → o camião tem `quoteId`, `leg:'ida'` e `status:'Adjudicado'`, e não existe nenhum custo `linkedEntityType:'truck'`. Fechar o painel → a ficha mostra `✓ Adjudicado (cotação)` e o `#fairStatusPanel` não tem "por adjudicar".
  3. Um documento geral criado por `api` aparece em `[data-transport-general-docs]`.
  4. **Modo janela:** com `localStorage.slLitePanelMode = 'janela'`, abrir o painel, "+ Cotação", gravar uma cotação → o painel volta a estar aberto no bloco Cotações com mais uma linha.
  5. **Barra de Preparar:** o proxy `fairTransportPanelBtn` abre o painel; o `Mais ▾` mostra os 7 botões.
  6. **1024 px:** `document.documentElement.scrollWidth <= innerWidth` com a ficha no separador Preparar.
  7. Sem erros de consola.
- [ ] **Passo 2:** `node tests/e2e/transport-panel.e2e.mjs` → FAIL.
- [ ] **Passo 3:** Implementar.
- [ ] **Passo 4:** Correr `transport-panel`, depois `freight-quote`, `side-panel` e `fair-tabs`, um de cada vez → PASS. `node tests/structure-budget-smoke.mjs` → PASS.
- [ ] **Passo 5:** Commit `feat(transporte): painel único de cotações, adjudicação e camiões`.

---

### Task 8 (Tarefa 8): Mesmos números, varrimento, dados reais e notas

**Ficheiros:**
- Alargar `tests/e2e/same-numbers.e2e.mjs`.
- `tests/e2e/screens-sweep.e2e.mjs` (só se aparecer um problema novo).
- Criar `tools/compare-transport.mjs` (como `tools/compare-people.mjs`, comparando com a tag `v0.57.0`).
- Criar `release-notes/v0.58.0.txt`.

- [ ] **Passo 1:** Em `same-numbers.e2e.mjs`, para a feira de demonstração e para uma feira com cotação adjudicada e um camião ligado:
  - o total "Adjudicado" da rubrica Camiões no Apuramento de Custos (o seletor `data-money-*` que o teste já usa) é igual à soma de `adjudicacao.valor` das duas pernas de `fairTransport(ws, { today })`;
  - o número de "camiões sem matrícula" no painel "O que falta" é igual a `totais.semMatricula`.
- [ ] **Passo 2:** Correr `same-numbers`, `fair-status-panel`, `screens-sweep` e `weekly-summary`, um de cada vez → PASS.
- [ ] **Passo 3:** `tools/compare-transport.mjs`: para cada feira de uma cópia dos dados reais, imprime as pendências da área `transportes` da v0.57.0 e as atuais (os textos), e a soma das adjudicações por perna. Termina com 0. Correr e registar o resultado no commit. Esperado na Exporiva: antes `1 camião por adjudicar`; agora `1 camião sem matrícula`, com ida e volta adjudicadas a 1 750 € no total.
- [ ] **Passo 4:** Escrever `release-notes/v0.58.0.txt`, uma linha por novidade, PT-PT, para o utilizador final:
  - transporte por perna na ficha;
  - painel Transporte (cotações → adjudicação → camiões);
  - a cotação adjudicada vale para o camião (acaba o "por adjudicar" falso);
  - adjudicação por perna (volta por outra transportadora) e "Volta incluída no preço";
  - documentos gerais visíveis;
  - pendências novas (sem transporte, sem camião, sem documento, custo a dobrar, danos em aberto);
  - Mais ▾ na barra.
- [ ] **Passo 5:** `node tools/run-suite.mjs --fast` → PASS.
- [ ] **Passo 6:** Commit `chore(transporte): mesmos números, comparação com dados reais e notas da v0.58.0`.

O coordenador faz, fora das tarefas, a revisão final do branch, o merge no `main` e o lançamento (`node tools/release.mjs 0.58.0`, com o git limpo e pelo menos 3 GB de memória virtual livre).
