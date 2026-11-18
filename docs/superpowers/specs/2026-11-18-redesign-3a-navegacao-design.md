# Redesign — Subprojeto 3a: Navegação e páginas sobre os modelos (v0.59.0)

Data: 18 de novembro de 2026 · Versão de partida: v0.58.0 · Versão de saída: v0.59.0

## 1. Enquadramento

Primeira das duas etapas do subprojeto 3 (Transversais e limpeza, secção 31 do ESTADO-PROJETO). As áreas já têm cada uma o seu modelo puro: `fair-status` (o que falta), `money/fairMoney` (2a), `people/fairPeople` (2b) e `transport/fairTransport` (2c). A ficha da feira e o "O que falta" já os leem. **As páginas multi-feira e os alertas ainda não:** contam à sua maneira e podem dar números diferentes dos da ficha.

O utilizador pediu para avançar sem paragens e rever no fim. As decisões marcadas **[decisão minha]** ficam para ele rever na entrega.

**Divisão do subprojeto 3 [decisão minha]:**
- **v0.59 (esta spec):** o que o utilizador vê: menu, página Dinheiro, vistas por feira nas Viagens e nos Transportes, Alertas sobre os modelos.
- **v0.60 (spec própria, depois):** limpeza técnica: CSS (estilos em linha → classes, `styles.css` partido), ficheiros antigos partidos até `tests/structure-legacy.json` ficar vazio, acessibilidade, testes de texto → e2e, revisão geral do redesign.

### Problema (hoje, v0.58.0)

- **O menu lateral tem 19 entradas em 5 grupos** ("Operação", "Pessoas & logística", "Financeiro", "Controlo", "Sistema") que não seguem as fases da ficha (Orçamentar → Preparar → Montar → Feira → Fechar). "Hoje" e "Feiras" estão misturados com Planeamento e Capacidade.
- **O dinheiro está em duas páginas** com números diferentes:
  - **Financeiro** (`finance-ui.js`): KPIs Orçamento / Adjudicado / Gasto somados à mão, separadores Por feira (já com `fairMoney`, via `money/finance-fairs.js`), Orçamentos e Custos.
  - **Compras & Faturas** (`procurement-ui.js`): KPIs Previsto / Adjudicado / Faturado / Pago / Saldo do servidor (`procurementLifecycleReport` em `app/operations.mjs`, com contas próprias), separadores Fluxo (outra tabela "Por Feira", com contas próprias), Pedidos & Propostas, Faturas, Histórico de preços.
  - O "Adjudicado" das Compras soma custos com `costStage==='Adjudicado'`, como o Financeiro; mas o "Previsto" e o "Saldo" das Compras e o "Saldo" do Financeiro não são os da ficha (2a §10.4 deixou anotado que divergem em faturas sem custo).
- **As páginas Viagens e Transportes não dizem, por feira, o que está tratado.** Viagens é só a tabela de viagens; Transportes (`command-ui.js › renderFleet`) é uma central de camiões/cotações de uma feira escolhida. Para saber "que feiras têm gente sem voo de volta" ou "que feiras têm a volta por adjudicar" é preciso abrir cada ficha.
- **Os Alertas (`app/automations.mjs`) têm regras próprias para viagens, alojamento, camiões e orçamento**, diferentes das do "O que falta":
  - "Viagem por registar" conta qualquer viagem (carro incluído) e não distingue ida de volta; o modelo `people` só conta voos com data e separa ida/volta.
  - "Alojamento por definir / Quarto por atribuir" repetem a regra do `people`, com outra fonte.
  - "Camião sem matrícula/motorista" olha para todos os camiões, sem pernas.
  - "Orçamento ultrapassado" soma todos os custos da feira contra todo o orçamento; o `fairMoney` faz o mesmo por rubrica e já trata faturas sem custo.

### Objetivo e critério de sucesso

- **Menu lateral pelas fases**, com menos entradas (Financeiro + Compras passam a uma).
- **Uma página "💶 Dinheiro"** com os separadores das duas páginas antigas e **KPIs e "Por feira" tirados de `fairMoney`** — os mesmos números da ficha (somados por feira). As contas por feira do servidor (`procurementLifecycleReport`) passam a usar `fairMoney`.
- **Viagens e Transportes ganham um bloco "Por feira"** no topo: uma linha por feira ativa com o estado tirado de `fairPeople`/`fairTransport` (os mesmos números do "O que falta"); cada célula com falta abre o sítio certo na ficha.
- **Os alertas de viagens, alojamento, transporte e orçamento passam a ler os factos dos modelos.** Um alerta nunca contradiz a ficha (§6).
- O formato dos dados guardados não muda. Sai por `.slupdate`. Os ids das páginas antigas (`finance`, `procurement`) continuam a funcionar (favoritos, atalhos, pesquisa, `goScoped`).

### Fora de âmbito [decisão minha]

- Por dentro das tabelas de Orçamentos, Custos, Pedidos, Faturas, Histórico, Viagens e da Central de Transportes: ficam iguais (filtros, colunas, ações em massa).
- Hoje e resumo semanal: já leem `fair-status` (v0.53) e, através dele, os modelos. Não mudam.
- Pesquisa global: só ganha os destinos novos (página `money` com separador). O índice não muda.
- Equipa & Disponibilidade, Planeamento e Capacidade: ficam como estão (são calendários de pessoas, não por feira; refazê-las sobre o `people` é outra conversa — anotado para a revisão geral).
- Análises (`data-reports-ui.js`, `app/intelligence.mjs`): ficam como estão.
- Tudo o que é limpeza técnica (v0.60).

## 2. Abordagens consideradas

1. **Página Dinheiro como "casca" com separadores que reaproveitam o código das duas páginas (escolhida) [decisão minha].** Uma página nova `money` desenha o cabeçalho, os KPIs (de `fairMoney`) e os separadores; o corpo de cada separador é o que `finance-ui.js`/`procurement-ui.js` já desenham, passado a desenhar dentro de um anfitrião em vez de `#view`. Pouco risco nas tabelas (que funcionam e têm testes), números certos no topo.
2. **Reescrever a página Dinheiro de raiz sobre `fairMoney`.** Mais limpo, mas obriga a refazer filtros, ações em massa, exportações e janelas de edição de cinco tabelas. Grande risco, pouco ganho visível.
3. **Manter as duas páginas e só trocar os KPIs.** Resolve os números, mas não o menu nem a duplicação ("Por feira" duas vezes, "Adjudicado" duas vezes).

Para as vistas multi-feira: **um ponto de acesso no servidor que corre os modelos por feira (escolhida)**, em vez de o browser pedir o workspace de cada feira (N pedidos) ou de reimplementar as contas no browser com listas globais (números diferentes outra vez). O servidor já tem `fairWorkspace(fid,{shared})` e importa os modelos (como faz para o `fair-status`).

## 3. Menu lateral por fases

```
⚡ Hoje
🌍 Feiras
🚨 Alertas  [n]
── Orçamentar ──
🏗️ Projetos
💶 Dinheiro
🤝 Fornecedores
── Preparar ──
🗓️ Planeamento
🧭 Equipa & Disponibilidade
📅 Capacidade Anual
✈️ Viagens
🚚 Transportes
📄 Documentação
── Acompanhar & fechar ──
💬 Comunicação
🕘 Atividade
📊 Análises
🗄️ Arquivo
── Sistema ──
🗃️ Dados
⚙️ Definições
```

- **[decisão minha]** "Hoje", "Feiras" e "Alertas" ficam no topo, sem rótulo (são de todas as fases). Os outros grupos seguem a ordem da ficha. "Montar" e "Feira" não têm páginas próprias (são o Painel de Terreno e a ficha); por isso juntam-se em "Acompanhar & fechar" as páginas de seguimento.
- 18 entradas (era 19). Os `data-page` mantêm-se, exceto `finance` e `procurement`, que dão lugar a `money`.
- O menu recolhido (`#navCollapse`) e o crachá dos alertas (`#automationNavBadge`) continuam a funcionar. Os rótulos de grupo usam a classe atual `.nav-label`.
- Favoritos guardados com `finance` ou `procurement` abrem `money` (§4.3).

## 4. Página "💶 Dinheiro" (`money`)

### 4.1 Aspeto

```
Dinheiro                                              [📊 Comparar Feiras] [+ Orçamento] [+ Custo] [+ Pedido] [+ Fatura]
Orçamento → Adjudicado → Gasto → Faturado → Pago, por feira.
 Orçamento 42 000 € | Comprometido 31 200 € | Faturado 18 000 € | Pago 12 000 € | Por pagar 6 000 € | Saldo 10 800 €
 [atenção do Financeiro]  [foco das Compras]
 [Por feira] [Orçamentos 12] [Custos 48] [Pedidos & Propostas 9] [Faturas 21] [Histórico de preços]
 <corpo do separador>
```

- **KPIs [decisão minha]:** Orçamento, Comprometido (adjudicado + gasto), Faturado, Pago, Por pagar, Saldo (orçamento − comprometido; vermelho se < 0). Os KPIs "Adjudicado" e "Gasto" do Financeiro, que filtram os custos ao clicar, passam a ser os dois botões de estado dentro do separador Custos (o filtro `finStage` já existe). Os valores vêm de `moneyTotals` (§4.4).
- Os KPIs **não mudam com os filtros** dos separadores (como hoje no Financeiro). Com uma feira escolhida no filtro de feira do separador ativo, não se recalculam [decisão minha: simples e igual ao atual].
- Os blocos "atenção" (`financeAttentionModel`) e "foco" (`procurementFocusModel`) aparecem os dois, por esta ordem, se tiverem conteúdo.
- **Botões:** os quatro "+" de criação (só para quem edita) e "📊 Comparar Feiras & Rubricas".

### 4.2 Separadores

| Separador | Vem de | Notas |
|---|---|---|
| Por feira | Financeiro "Por feira" (`financeFairsOverviewHtml`, já com `fairMoney`) | **Substitui também o "Fluxo" das Compras** (a tabela "Por Feira" com contas do servidor desaparece) [decisão minha]. Clicar numa feira continua a abrir Custos filtrados. Ganha as colunas Faturado e Pago se ainda não as tiver. |
| Orçamentos | Financeiro | igual |
| Custos | Financeiro | igual, com os botões de estado Adjudicado/Gasto |
| Pedidos & Propostas | Compras `rfq` | igual |
| Faturas | Compras `inv` | igual |
| Histórico de preços | Compras `history` | igual |

- Separador guardado em `uiFilter('moneyTab')`. Valor inicial: o que estava em `finTab`/`procTab` mapeado (§4.3); senão "Por feira".
- Os separadores seguem o padrão WAI-ARIA já usado na ficha (setas ← →, Home, End, `tabindex` só no ativo).
- O resto do "Fluxo" das Compras (as listas de fornecedores e categorias, se existirem nesse separador) vai para o fim do "Por feira" [deixado ao plano: ver o que o "Fluxo" mostra além da tabela por feira e decidir o sítio; nada se perde].

### 4.3 Compatibilidade

- `go('finance')` e `go('procurement')` → `go('money')` com o separador: `finTab` fairs/budget/cost → Por feira/Orçamentos/Custos; `procTab` flow → Por feira, rfq/inv/history → os seus.
- `goScoped('finance'|'procurement', fairId)` mantém os filtros que já põe (`finFair`, `rfqFair`, `invoiceFair`, `procTab`) e abre o separador certo.
- Os saltos da pesquisa e de outras páginas (`x.type==='invoice'|'rfq'|'budget'`, `data-page="finance"` em `today-ui.js`, `execution-polish.js`, `activity-ui.js`, `data-reports-ui.js`, `fair-project-ui.js`, `command-ui.js`) passam a abrir `money` no separador certo. O plano lista cada um.
- Favoritos guardados (`finance`, `procurement`) são lidos como `money`.
- `titles` ganha `money:'Dinheiro'`; `finance`/`procurement` deixam de aparecer no menu mas o nome continua a resolver.
- As funções exportadas que outras partes chamam (`editBudget`, `editCost`, `editRfq`, `awardRfqRecord`, `openRfqComparison`, `editInvoice`) mantêm o nome e o comportamento. Depois de gravar, redesenham a página Dinheiro se for a atual (hoje redesenham `renderFinance`/`renderProcurement`).

### 4.4 Contas

- Novo `money/totals.js` (puro): `moneyTotals(perFair: FairMoney[], semFeira: {budgets,costs,invoices})` → `{ orcamentado, comprometido, adjudicado, gasto, faturado, pago, porPagar, saldo }`. É a soma dos `totais` de cada `fairMoney`, mais as linhas sem feira com soma simples. **As faturas sem feira entram no Faturado e no Pago** (como nas Compras antigas), embora o `financeFairRows` não crie a linha "Sem feira" só por elas [decisão minha, §11.5].
- **Servidor:** `procurementLifecycleReport` passa a calcular `totals` e `fairs` com `fairMoney` por feira (via `fairWorkspace` ou com as listas que já tem, filtradas por feira — deixado ao plano, o critério é dar os mesmos números que a ficha). Mantém os nomes de campos (`planned`, `awarded`, `invoiced`, `paid`, `remaining`) para quem os lê (`/api/procurement/overview` e testes), com `planned = orcamentado`, `awarded = adjudicado`, `invoiced = faturado`, `paid = pago`, `remaining = saldo`. `categories`, `suppliers` e `quoteHistory` ficam iguais.
- A página Dinheiro pede os dados das duas páginas antigas (`/ui/workspace/finance`, `records('invoice')`, `/procurement/workspace`) em paralelo, e o servidor junta `moneyTotals` à resposta de `/ui/workspace/finance` (campo novo `moneyTotals`) [decisão minha: o browser não tem o workspace de todas as feiras; o servidor tem].
- **Comparação com dados reais:** `tools/compare-money-page.mjs` mostra, para a base real, os KPIs antigos (das duas páginas) e os novos, e por feira a linha da ficha vs a linha do "Por feira". As diferenças esperadas ficam escritas nas notas.

## 5. Vistas "Por feira" nas Viagens e nos Transportes

### 5.1 Ponto de acesso

`GET /api/areas/overview` → `{ ok, today, fairs: [ { id, name, start, end, phase, people: PeopleResumo, transport: TransportResumo } ] }`

- Feiras: não arquivadas e não encerradas, com fim ≥ hoje − 7 dias, ordenadas pela data de início [decisão minha: o mesmo horizonte que o Hoje usa; o plano confirma a regra exata em `fair-workspace.mjs`/`operations.mjs` e usa a mesma].
- Para cada feira, corre `fairWorkspace(fid,{shared})` uma vez e daí `fairPeople` e `fairTransport` (`shared = sharedWorkspaceLists()` uma vez para todas).
- `PeopleResumo = { pessoas, semIda, semVolta, semAlojamento, semQuarto, semPasse, documentosEmFalta, foraDaEquipa }` — tirados de `fairPeople(...).totais` (ou contados das linhas, se o `totais` não tiver o campo; o plano confirma).
- `TransportResumo = { ida: { estado, data, transportadora }, volta: { aplicavel, estado, data, transportadora }, semMatricula, semDocumento, custoADobrar, danosAbertos }` — tirados de `fairTransport`.
- Só leitura, qualquer utilizador autenticado.

### 5.2 Viagens

```
Viagens                                                                          [+ Viagem]
Por feira
 Feira              Datas          Pessoas  Sem ida  Sem volta  Sem alojamento  Sem quarto
 Exporiva           10–20/03       6        ·        2          ·               1
 ...
<toolbar e tabela de viagens como hoje>
```

- Uma linha por feira do §5.1. Zeros aparecem como "·" [decisão minha: o olho vai direto às faltas].
- Clicar no nome abre a ficha no separador Preparar; clicar numa célula com falta abre a ficha no separador Preparar com o Quadro da equipa à vista (`fairSecTeam`) [decisão minha: o quadro é onde cada falta tem botão próprio para a pessoa].
- O bloco recolhe-se (estado guardado em `localStorage`, com try/catch) e não aparece se não houver feiras.
- Escolher uma feira no filtro da tabela (`travelFair`) destaca essa linha; o bloco não filtra a tabela.

### 5.3 Transportes

```
🚚 Transportes
Por feira
 Feira       Ida                              Volta                          Sem matrícula  Avisos
 Exporiva    ✓ teste 1 750 € · carga 10/03    ✓ teste (incluída)             1              —
 Feira B     Em cotação (2)                   Sem transporte                 ·              Custo a dobrar
<central de transportes como hoje>
```

- Uma linha por feira do §5.1. Estado de cada perna com o mesmo texto da ficha (`transport/legs`/`fair-page/sections/transport.js`; o plano extrai a função de texto para um sítio comum se ainda não for partilhada). Volta não aplicável → "—".
- Clicar numa perna abre a ficha no separador Preparar com a secção Transportes à vista; "Sem matrícula" e "Custo a dobrar" idem [decisão minha: o painel Transporte precisa da ficha aberta; abrir a ficha e a secção é o caminho seguro].
- Escolher a feira no seletor da central (`transportFairSelect`) destaca a linha.

### 5.4 Abrir a ficha num separador/secção

Função nova (ou a que já existir no `fair-page/shell.js`) `openFairAt(fairId, { tab, section })`: abre a ficha, ativa o separador e faz `scrollIntoView` da secção. Usada pelos dois blocos. O plano confirma se o `openFairDetail` já aceita algo parecido.

## 6. Alertas sobre os modelos

Em `app/automations.mjs`, para as feiras ativas que as regras já percorrem. **Os alertas leem os factos do modelo** (quem tem ida, volta, alojamento, quarto; em que estado está cada perna; quanto está comprometido), **mas não copiam as regras do "O que falta"**. Um alerta é por pessoa ou por perna e tem horizonte de dias; o "O que falta" é por feira. As contagens podem diferir, mas nunca se contradizem: o alerta nunca diz que falta algo que o modelo dá como tratado [decisão minha, §11.1].

| Regra hoje | Passa a | id do alerta |
|---|---|---|
| "Viagem por registar · <pessoa>" (sem nenhuma viagem) | "Sem voo de ida · <pessoa>", quando `fairPeople` dá a pessoa sem ida | `travel-missing` (igual) |
| — | "Sem voo de volta · <pessoa>", quando a pessoa não tem volta **e** a feira já tem alguma ida (a mesma condição do "O que falta") | novo `travel-return-missing` |
| "Viagem por tratar · <pessoa>" | **fica igual** (todas as viagens, carro incluído, como os "bilhetes por confirmar" do "O que falta") | `travel-pending` (igual) |
| "Alojamento por definir" / "Quarto por atribuir" | as mesmas, a partir de `fairPeople` (sem alojamento / sem quarto) | iguais |
| "Camião sem matrícula e/ou motorista" | **fica igual** (a regra e o id incluem o motorista; mudar mudava o id) [decisão minha] | igual |
| — | por perna aplicável de `fairTransport` sem adjudicação: "Sem transporte de ida/volta · <feira>" (`sem_transporte`) ou "Transporte de ida/volta por adjudicar · <feira>" (`em_cotacao`), a ≤ 14 dias da data de referência | novo `transport-unawarded` (partes: feira, perna) |
| "Orçamento ultrapassado/próximo do limite" | percentagem = `comprometido / orcamentado` de `fairMoney(...).totais` | igual |
| "Categoria acima do orçamento" | **fica igual** (por categoria, como hoje; o id usa o nome da categoria e mudá-lo perdia os estados guardados) [decisão minha] | igual |

- **Data de referência de uma perna:** `pernas[leg].data`; se vazia, ida → início da montagem/feira (`fairStart`), volta → `dismantleStart`, senão `eventEnd`/fim da feira [decisão minha].
- Mantêm-se os ids, para os estados "visto/resolvido/adiado" guardados continuarem a valer. Os textos mudam só onde a regra muda ("Viagem por registar" → "Sem voo de ida"). Os alertas que deixam de ser verdade desaparecem na próxima verificação, como hoje.
- Os horizontes, as severidades e as caixas de categorias (`rules.categories.travel`, `accommodation`, `budget`) ficam iguais. `transport-unawarded` entra na categoria `travel`, onde já estão os camiões; a severidade é `high` a ≤ 7 dias e `medium` acima.
- O motor corre `fairWorkspace` uma vez por feira ativa (com `shared` calculado uma vez). Se isto ficar lento com a base de stress de 3 anos, o plano mede e decide. Critério: a verificação não pode passar de ~1 s na base de stress.
- **Comparação com dados reais:** `tools/compare-alerts.mjs` lista os alertas da base real antes (v0.58.0) e depois, por id. As diferenças ficam nas notas.

## 7. Organização técnica

- `public/index.html`: menu novo.
- `public/app.js`: rota `money`, aliases `finance`/`procurement`, `titles`, `goScoped`, saltos da pesquisa. Atenção ao orçamento de estrutura (`tests/structure-budget-smoke.mjs`): `app.js` é ficheiro antigo e não pode crescer — o código novo vai para módulos.
- Novo `public/modules/money-page/` (`shell.js`: cabeçalho, KPIs, separadores; `tabs.js`: mapa separador → desenhador). `finance-ui.js` e `procurement-ui.js` passam a exportar desenhadores por separador que recebem o anfitrião (o plano decide a forma; não podem crescer em bytes — são ficheiros antigos).
- Novo `public/modules/money/totals.js`.
- Novo `public/modules/area-overview/` (`travel-block.js`, `transport-block.js`, pedido único ao `/api/areas/overview`, `styles/area-overview.css`).
- `app/server.mjs`: `/api/areas/overview`; `moneyTotals` em `/ui/workspace/finance`. `app/operations.mjs`: `procurementLifecycleReport` sobre `fairMoney`. `app/automations.mjs`: §6. Novo `app/area-overview.mjs` com a lógica do ponto de acesso (o `server.mjs` só encaminha).
- CSS: `public/styles/*.css` e `node tools/build-css-bundle.mjs`.

## 8. Testes

- **Novos smoke (Node):** `money-totals-smoke` (soma por feira + sem feira; igual a `financeFairRows`), `area-overview-smoke` (feiras incluídas/excluídas, resumos de pessoas e transporte a partir de um workspace de teste), `automations-models-smoke` (cada linha da tabela do §6: o alerta aparece e desaparece com o facto do modelo; ids mantidos; nenhum alerta para algo que o modelo dá como tratado), `procurement-report-smoke` alargado (totais = `fairMoney`).
- **e2e (Playwright):** `nav-phases` (grupos e ordem do menu, recolher, crachá; favorito antigo `finance` abre Dinheiro), `money-page` (separadores, setas, KPIs = soma das fichas, "Por feira" → Custos filtrados, `goScoped('procurement', id)` abre Pedidos com o filtro, criar um custo e ver o KPI mudar), `area-overview` (linhas por feira nas Viagens e nos Transportes; clicar numa falta abre a ficha no separador e secção certos).
- **Alargar:** `same-numbers` (linha da feira no "Por feira" da página Dinheiro = ficha; com uma só feira com dados, KPIs = ficha; "Sem volta" do bloco Viagens = "O que falta"; perna da ficha = linha do bloco Transportes).
- **Testes existentes que tocam `finance`/`procurement`** (`money-section.e2e`, `same-numbers.e2e`, `ui-execution-polish-v03917-smoke`, `ui-workspaces-v03930-smoke`, os que leiam `index.html`): passam a apontar para `money`; o plano lista-os todos com `grep`.

## 9. Deixado ao plano

- A forma exata da divisão de `finance-ui.js`/`procurement-ui.js` em desenhadores por separador (sem crescerem).
- O que o separador "Fluxo" mostra além da tabela por feira, e onde fica.
- A regra exata de "feira ativa" do §5.1 (reusar a existente).
- Se `fairPeople(...).totais` já tem todos os campos do `PeopleResumo`.
- Medir o custo de `fairWorkspace` por feira nos Alertas e no `/api/areas/overview` com a base de stress.

## 10. Riscos

- **Muitos sítios saltam para `finance`/`procurement`.** Mitigação: aliases no `go` (nada parte, mesmo que falte um), `grep` no plano, e2e do favorito antigo.
- **Alertas com números novos podem surpreender o utilizador** (ex.: "Viagem por registar" de quem vai de carro desaparece; aparece "Sem voo de volta"). Mitigação: `compare-alerts` com dados reais e as diferenças escritas nas notas da versão.
- **Desempenho:** correr os modelos para todas as feiras ativas no servidor. Mitigação: medir com a base de stress; `shared` calculado uma vez.
- **Orçamento de estrutura:** `app.js`, `finance-ui.js`, `procurement-ui.js`, `command-ui.js`, `travel-ui.js` são antigos e não podem crescer. Mitigação: código novo em módulos; os antigos só encolhem.

## 11. Decisões da verificação do construtor [todas decisão minha]

1. **Alertas vs "O que falta":** os alertas leem os factos dos modelos, mas mantêm a granularidade própria (por pessoa/perna, com horizonte). O `fair-status` não muda nesta etapa. "Sem voo de ida" é por pessoa (o "O que falta" só tem "Sem viagens registadas", por feira). "Sem voo de volta" usa a mesma condição do "O que falta" (a feira já tem alguma ida). `travel-pending` fica como está, porque já bate com os "bilhetes por confirmar".
2. **Transporte:** `transport-unawarded` cobre `sem_transporte` e `em_cotacao`, com textos diferentes. A data vazia de uma perna usa a data da feira (§6). O alerta de camião sem matrícula/motorista fica como está.
3. **Ids:** `budget-category` e `truck-missing-data` ficam com as regras e os ids atuais, para não se perderem os estados guardados.
4. **KPIs da página Dinheiro:** não reagem aos filtros. O `same-numbers` compara a linha do "Por feira" com a ficha.
5. **Faturas sem feira:** contam no Faturado e no Pago dos KPIs. O `compare-money-page` mostra a diferença em relação à soma das fichas, quando houver.
6. **Menu:** hoje tem 19 entradas e o novo tem 18. A única mudança de conteúdo é Financeiro + Compras passarem a Dinheiro.
