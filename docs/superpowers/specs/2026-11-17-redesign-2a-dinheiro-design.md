# Redesign — Subprojeto 2a: Dinheiro (v0.56.0)

Data: 17 de novembro de 2026 · Versão de partida: v0.55.0 · Versão de saída: v0.56.0

## 1. Enquadramento

Terceiro subprojeto do redesign (ver `2026-11-12-redesign-0-fundacoes-design.md` §1): "Áreas sobre o esqueleto, uma por release", começando pelo Dinheiro. O pedido original (`PROMPT-REDESIGN.md`) pede menos janelas, ficha menos carregada, menos cliques, ficheiros gigantes partidos e números que batem certo.

O utilizador pediu para avançar sem paragens ("alterações e correções vê-se no final"). As decisões deste documento marcadas **[decisão minha]** foram tomadas por mim e ficam para ele rever na entrega.

### Problema (hoje, v0.55.0)

- **O dinheiro de uma feira está em quatro sítios, com contas diferentes:**
  - Secção "Apuramento de Custos" da ficha (`fair-page/sections/finance.js`): 8 rubricas fixas, coluna única "Gasto / Adjudicado", resumo com Orçamento / Adjudicado / Gasto Real / Saldo calculados em `openFairDetail`.
  - Janela "Detalhe" (`showFairFinanceDetail` em `fair-project-ui.js`): lista de custos com fatura, sem rubricas nem totais.
  - Página Financeiro, separador "Por feira" (`finance-ui.js`), com a sua própria soma.
  - `fair-status/derive.js` (`committed` = soma de todos os custos), usado pelo "O que falta", Hoje e resumo semanal.
- **Custos fora das 8 rubricas** (ex.: categoria "Outros", lançados no Financeiro ou importados) entram nos totais mas não aparecem em nenhuma linha da tabela → o Saldo não bate com a soma das linhas.
- **Faturas não aparecem na ficha** a não ser na janela "Detalhe"; não há "faturado" nem "por pagar" por feira, e nada avisa de faturas vencidas.
- **Código:** as regras de dinheiro estão espalhadas por `fair-quality-impact.js` (94 KB, 1283 linhas, mistura Capa, adjudicação de transporte, proposta, dossier e dinheiro), `finance-ui.js`, `procurement-ui.js`, a secção da ficha e `derive.js`. `buildCostRubricsTable` chegou a estar em falta da v0.47 à v0.49 sem ninguém notar.

### Objetivo e critério de sucesso

- Um só cálculo do dinheiro de uma feira, lido por todos os ecrãs: a mesma feira mostra os mesmos totais na ficha, no Financeiro "Por feira", no "O que falta"/Hoje e na exportação/impressão.
- Na ficha, cada rubrica mostra de onde vem o valor (que camião, hotel, voo, linha direta) e a fatura, sem abrir janela.
- Faturas visíveis por feira (faturado, por pagar, vencidas) e lançáveis a partir da linha do custo.
- As regras de dinheiro saem de `fair-quality-impact.js` para `public/modules/money/`.
- Sem alteração ao formato dos dados guardados; sai por `.slupdate` sem parar o uso real.

### Fora de âmbito

- Fundir as páginas Financeiro e Compras & Faturas, e o menu lateral (subprojeto 3).
- Pedidos de cotação (RFQ) e comparação de propostas em Compras (ficam como estão).
- Cotações de frete, quadro de adjudicação de transporte, Mapa de adjudicação de viagens (subprojetos 2b/2c), exceto a chamada a `syncEntityAdjudicationCost`, que muda de módulo.
- IVA, moedas, centros de custo.

## 2. Abordagens consideradas

1. **Modelo único + ficha redesenhada (escolhida) [decisão minha].** Módulo puro `money/` com `fairMoney()` (como `fair-status/` na v0.53), consumido por todos os ecrãs; secção da ficha com linhas expansíveis e faturas; regras saem de `fair-quality-impact.js`. Mesmo padrão que já resultou na v0.53; resolve o "números diferentes" e o "janela a mais".
2. **Só mudar a interface da ficha.** Mais rápido, mas mantém quatro cálculos e o problema dos custos fora das rubricas reaparece noutro ecrã.
3. **Fundir já Financeiro + Compras numa página "Dinheiro".** Toca no menu e em duas páginas grandes; é o âmbito do subprojeto 3 e aumenta o risco desta etapa sem resolver as contas.

## 3. Modelo `public/modules/money/` (puro, sem DOM, sem `fetch`)

Importável pelo browser e pelo servidor (Node ESM), como `fair-status/`.

```
money/
  rubrics.js        RUBRICS (as 8 rubricas oficiais: id, label, short?, hint), RUBRIC_BY_KEY (trucks→Camiões, …, travel→Viagens), OTHER = 'Outras despesas', rubricOf(record)
  fair-money.js     fairMoney(data, { today }) → FairMoney
  direct-amount.js  saveDirectRubricAmount(...)  (movida, mesma assinatura)
  adjudication.js   syncEntityAdjudicationCost(...) (movida, mesma assinatura e efeitos)
  export.js         moneyRowsForExport(fm) e o CSV/impressão das rubricas (substitui buildCostRubricsTable)
```

`data` = o objeto da ficha (`/api/fairs/:id/workspace`): usa `fair`, `budget`, `cost`, `invoice`, `project`, `supplier`, `truck`, `accommodation`, `travel` (os três últimos só para dar nome à origem). Registos `archived` são ignorados. `today` = `AAAA-MM-DD`.

### `FairMoney`

```
{
  rubricas: Rubrica[],         // as 8 oficiais pela ordem de RUBRICS, sempre presentes; + 'Outras despesas' só se tiver valores
  totais: { orcamentado, adjudicado, gasto, comprometido, faturado, pago, porPagar, saldo },
  faturasSemCusto: Fatura[],   // faturas da feira sem costId válido (contam em faturado/pago)
  vencidas: Fatura[],          // faturas não pagas com dueDate < today
  semFatura: Linha[],          // custos Adjudicado/Gasto com valor > 0 sem fatura ligada
}
Rubrica = { rubrica, orcamentado, adjudicado, gasto, comprometido, faturado, saldo, linhas: Linha[], linhasOrcamento: LinhaOrc[] }
Linha   = { id, descricao, origem: 'camiao'|'alojamento'|'viagem'|'cotacao_frete'|'direto'|'manual', origemNome, fornecedor, estado: 'Adjudicado'|'Gasto', valor, fatura: { id, numero, valor, estado, pago, vencimento, vencida } | null, projeto }
LinhaOrc = { id, descricao, projeto, valor, direto }
```

Regras:
- `rubricOf(x)` = `x.category || x.rubric` aparado; se não for uma das 8 etiquetas → `Outras despesas`.
- `adjudicado` = custos com `costStage === 'Adjudicado'`; `gasto` = restantes custos (qualquer outro estado ou vazio, como hoje em `openFairDetail`); `comprometido = adjudicado + gasto`.
- `orcamentado` = soma dos `budget` da rubrica (linhas por stand e linha direta incluídas, como hoje).
- `faturado` = soma das faturas ligadas (`invoice.costId`) aos custos da rubrica, qualquer estado; `pago` = as que têm `status` "Paga" ou "Pago" (não existe campo `paid`); `porPagar = faturado − pago` (nos totais, inclui `faturasSemCusto`).
- `saldo` = `orcamentado − comprometido` (por rubrica e no total). Os totais são a soma das rubricas, incluindo "Outras despesas" → **a soma das linhas bate sempre com o total.**
- `origem`: `linkedEntityType` `truck`/`accommodation`/`travel`/`freight_quote` → `camiao`/`alojamento`/`viagem`/`cotacao_frete`; `isDirectRubricEntry` → `direto`; resto → `manual`. `origemNome` = empresa/hotel/rota da entidade ligada, se existir.
- Valores arredondados a cêntimos só na apresentação; o modelo soma números.

### Consumidores

- **Ficha › Apuramento de Custos** (§4).
- **`fair-status/derive.js`**: `budget` e `committed` passam a vir de `fairMoney(data).totais` (`orcamentado`, `comprometido`) → mesmos números do que a ficha. A área `orcamento` ganha duas pendências (§6).
- **Financeiro › Por feira** (`finance-ui.js`): cada linha usa `fairMoney` com os registos dessa feira (colunas Orçamento, Comprometido, Faturado, Saldo).
- **Exportar Excel / Imprimir** da ficha e **Comparativo Multi-Feira**: usam `money/export.js` (inclui "Outras despesas" e Faturado).
- **Servidor**: `app/fair-workspace.mjs`/`weekly-summary.mjs` não mudam de forma; leem o modelo através do `fairStatus`.

## 4. Ficha › Apuramento de Custos (secção `fairSecFinance`)

```
Apuramento de Custos                       [🖨️ Imprimir] [📊 Exportar Excel] [Ver todas as linhas] [Financeiro completo]
 Orçamento 12 000 €   Comprometido 9 850 €   Faturado 4 200 €   Por pagar 1 300 €   Saldo 2 150 €
 Rubrica                       Orçamentado   Adjudicado/Gasto   Faturado   Saldo
 ▸ Camiões   2 linhas ✎           5 000          4 650           2 650      350
 ▾ Hotel                          3 000          3 200               0     −200
     Ibis Roissy (alojamento) · Adjudicado · 2 400 € · sem fatura  [+ Fatura]
     Hotel (Apuramento Direto) · Adjudicado · 800 € · FT 12/2026 paga
 ▸ Viagens …
 ▸ Outras despesas (só se houver)
```

- Mantém: edição direta dos campos Orçamentado e Adjudicado/Gasto por rubrica (`data-rubric-budget`, `data-rubric-cost`, mesma regra de `saveDirectRubricAmount`: só a linha direta muda; linhas ligadas a entidades nunca são reescritas), "linhas / stands" (`data-rubric-stands`), Imprimir e Exportar (ids `fairPrintCostsBtn`, `fairExportCostsBtn`), "Financeiro completo" (`fairOpenFinance`).
- Novo: coluna Faturado; resumo com 5 valores do modelo; cada rubrica abre/fecha as suas linhas no próprio sítio (`data-money-toggle="<rubrica>"`), com origem, fornecedor, estado, valor e fatura; "Outras despesas" aparece quando existir (campos só de leitura — os valores vêm do Financeiro).
- `#fairFinanceDetail` passa a ser **"Ver todas as linhas"** (abre/fecha todas as rubricas); a janela "Financeiro da Feira" (`showFairFinanceDetail`) é removida **[decisão minha]** — a mesma informação fica na secção. O proxy "Faturas e custos" da barra Fechar e a pendência de orçamento continuam a apontar para este id.
- Rubricas abertas lembradas por feira em `sessionStorage` (`slMoneyOpen:<fairId>`), para sobreviver ao redesenho depois de gravar **[decisão minha]**.
- Clicar no fornecedor de uma linha abre o perfil do fornecedor (como na janela que sai).

## 5. Faturas a partir da ficha

- Cada linha sem fatura tem **"+ Fatura"**: abre o formulário de fatura que hoje existe em Compras & Faturas, já preenchido com feira, custo (`costId`), fornecedor e valor; gravar redesenha a ficha.
- Cada linha com fatura mostra número, valor e estado ("paga", "por pagar", "vencida" a vermelho); clicar abre a mesma fatura para editar.
- O formulário de fatura sai de `procurement-ui.js` para `money/invoice-form.js` (`openInvoiceForm({ id?, prefill?, ctx, onSaved })`), usado pelas duas páginas e pela ficha **[decisão minha]**; o comportamento em Compras & Faturas fica igual.

## 6. "O que falta" — área Orçamento

Além das regras atuais (sem orçamento; orçamento ultrapassado, agora com `comprometido` do modelo):
- `N faturas vencidas por pagar` — gravidade `critico`, fase `fechar`, prazo = vencimento mais antigo, abrir `{ seccao: 'fairSecFinance', acao: 'fairFinanceDetail' }`.
- `N custos adjudicados sem fatura` — gravidade `info`, fase `fechar`, só depois do fim da feira (`today > eventEnd`), mesmo destino.
- Não muda a Preparação % (o critério Orçamento continua a ser "tem orçamento").
- O inventário de pendências antigas (`fair-status-coverage-smoke`) continua a passar.

## 7. Organização técnica

- `fair-quality-impact.js` perde `QI_COST_RUBRICS` (passa a reexportar de `money/rubrics.js` enquanto houver importadores antigos, ou os importadores são atualizados — preferir atualizar), `saveDirectRubricAmount`, `syncEntityAdjudicationCost`, `rubricStandLines`, `buildCostRubricsTable`; os importadores (`fair-project-ui.js`, `freight-quotes-ui.js`, `travel-roundtrip.js`, `travel-ui.js`, `trip-adjudication-map.js`) passam a importar de `money/`. Sem dependências circulares: `money/adjudication.js` precisa de `completeCapaItem` e `ensurePlateReminder` — passam a ser injetados como opções ou movidos para um módulo pequeno sem dependências de volta (escolha do plano).
- `fair-quality-impact.js`, `finance-ui.js`, `procurement-ui.js`, `fair-project-ui.js` só podem encolher (`structure-legacy.json`).
- `fair-page/sections/finance.js` passa a receber `v.money` (o `FairMoney`) e deixa de calcular somas.
- Ficheiros novos ≤ 800 linhas, linhas ≤ 200 caracteres, Prettier.

## 8. Testes

- **Unidade `tests/money-smoke.mjs`:** feira vazia (8 rubricas a zero, sem "Outras despesas"); custo com categoria desconhecida → "Outras despesas" e total = soma das linhas; Adjudicado vs Gasto; linha direta + linha ligada a camião (origem e nome); fatura ligada paga/não paga/vencida; fatura sem custo conta em faturado; arquivados ignorados; `semFatura`.
- **Mesmos números (e2e `same-numbers` alargado):** para a feira de demonstração com um custo "Outros" e uma fatura: total Comprometido e Saldo iguais na ficha, no Financeiro "Por feira" e no `fairStatus` (orçamento ultrapassado).
- **e2e `money-section`:** abrir/fechar rubrica mostra as linhas certas; "Ver todas as linhas"; editar Orçamentado de uma rubrica mantém-na aberta depois do redesenho; "+ Fatura" numa linha de camião grava fatura ligada e a linha passa a mostrar o número; pendência "faturas vencidas" aparece e o "→" abre a secção.
- **e2e existentes:** `cost-rubrics`, `truck-adjudication`, `trip`, `freight-quote`, `rooming-grid` continuam a passar (adjudicação → custo na rubrica certa).
- **Migração real:** totais de custos por feira iguais antes/depois (já verificado por `verify-real-migration.mjs`).
- Testes de texto antigos que verifiquem código movido: apagar (regra do `tests/README.md`) e cobrir no e2e.

## 9. Riscos

- **Mudança de números visíveis:** o Saldo da ficha passa a incluir custos fora das 8 rubricas (antes já entravam no total mas não nas linhas; agora aparecem em "Outras despesas"). Antes de lançar, comparar para todas as feiras dos dados reais os totais antigos (ficha) e novos (modelo) e registar as diferenças no ESTADO para o utilizador ver.
- **Faturas sem `costId` ou com `fairId` diferente do custo:** contam pela `fairId` da fatura; sem custo vão para `faturasSemCusto`.
- **`syncEntityAdjudicationCost` muda de módulo:** coberto pelos e2e de adjudicação existentes.

## 10. Decisões da verificação do construtor [todas decisão minha]

1. **Várias faturas por custo** (ex.: sinal + restante): `Linha.fatura` passa a `faturas: Fatura[]`; "+ Fatura" está sempre disponível; a linha mostra "sem fatura", "faturado parcialmente" (soma < valor) ou "faturado". `semFatura` = custos sem nenhuma fatura.
2. **Estados da fatura:** o formulário continua com Aguardando / Recebida / Validada / Paga e continua a aplicar `invoiceStatusPlan` (`procurement-ops.js`): Validada/Paga passa o custo a Gasto com o valor da fatura; Aguardando/Recebida repõe Adjudicado. É o comportamento atual de Compras & Faturas e mantém-se na ficha. `faturado` conta todos os estados; `pago` só Paga/Pago.
3. **Fatura e custo de feiras diferentes:** a fatura conta na feira do seu `fairId`. Se o `costId` for um custo dessa feira, entra na rubrica do custo; senão vai para `faturasSemCusto`. Não se procura o custo noutras feiras.
4. **`porPagar` = faturado − pago** (dinheiro já faturado que falta pagar). O relatório de compras do servidor (`app/operations.mjs`) e o "Por Feira" de Compras & Faturas ficam como estão nesta etapa (fundem-se no subprojeto 3); fica anotado que podem divergir em faturas sem custo.
5. **Nomes de origem:** `fairMoney` recebe também `fair_transport_doc` (cotações de frete têm `docType === 'freight_quote'`); sem entidade encontrada, usa `vendor`/`description` do custo. Fornecedores: lê `data.supplier` ou `data.suppliers`. A ficha (incluindo o caminho rápido "ops" de `fairData`) tem de passar a `fairMoney` as mesmas listas que mostra; depois de "+ Fatura" a ficha redesenha com dados atualizados (custo e fatura).
6. **Financeiro › Por feira:** colunas Orçamento, Adjudicado, Gasto, Faturado, Saldo e a barra de Execução (comprometido/orçamento); totais por feira vêm de `fairMoney` e ignoram os filtros de estado/pesquisa (só o filtro de feira), para baterem com a ficha; a página passa a carregar as faturas. A linha "Sem feira" mantém-se com a soma simples atual.
7. **Exportação:** o CSV da feira mantém as colunas atuais pela mesma ordem e acrescenta "Faturado" no fim e a linha "Outras despesas" quando existir; a impressão idem. O Comparativo Multi-Feira acrescenta a coluna "Outras despesas" antes do total. As assinaturas podem mudar.
8. **Edição direta de "Adjudicado/Gasto":** continua a ser o valor comprometido da rubrica (linha direta = valor escrito − linhas ligadas). Se o valor escrito for menor do que as linhas ligadas, grava 0 na linha direta e avisa: "As linhas ligadas já somam X €; a linha direta fica a 0 €." "Outras despesas" é só de leitura.
9. **Na ficha há três cópias das somas** (`adj`/`spent` em `openFairDetail`, `fairContextMetrics({budget, committed})`, `derive.js`): todas passam a ler `v.money`/`fairMoney`.
10. **Antes de mover `QI_COST_RUBRICS`, `rubricStandLines` e as outras funções, o plano faz a lista completa de usos** (incluindo os internos de `fair-quality-impact.js`).

## 11. Deixado ao plano

Ordem das tarefas; forma exata de injetar `completeCapaItem`/`ensurePlateReminder`; layout CSS da linha expandida (dentro do estilo atual dos cartões); nome final dos ficheiros de CSS (`public/styles/money.css`).
