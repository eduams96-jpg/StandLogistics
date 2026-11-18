# Redesign — Subprojeto 2c: Transporte & carga (v0.58.0)

Data: 18 de novembro de 2026 · Versão de partida: v0.57.0 · Versão de saída: v0.58.0

## 1. Enquadramento

Quinto subprojeto do redesign (ver `2026-11-12-redesign-0-fundacoes-design.md` §1 e a secção 31 do ESTADO-PROJETO). É a última "área" antes dos Transversais (subprojeto 3). Segue o padrão do `money/` (2a) e do `people/` (2b): um modelo puro por área, que a ficha e o "O que falta" leem, para que os números sejam os mesmos nos dois sítios. O utilizador pediu para avançar sem paragens e rever no fim. As decisões marcadas **[decisão minha]** ficam para ele rever na entrega.

### Problema (hoje, v0.57.0)

- **O fluxo de adjudicação abre três janelas sem ligação entre elas.** "💶 Cotações Frete" lista as cotações. "✓ Adjudicar" abre por cima o "✉️ Adjudicação" (quadro + e-mail). Depois, a matrícula e o motorista entram noutra janela ("✎" do camião), que tem um estado comercial próprio.
- **A cotação e o camião não estão ligados.** Adjudicar uma cotação marca-a como `Adjudicada` e lança o custo (`linkedEntityType: 'freight_quote'`), mas o camião continua "Em Cotação". **Isto acontece nos dados reais:** a Exporiva tem a cotação "teste" adjudicada (1 750 €, já em Custos) e um camião vazio (criado pelo Plano LDM). O "O que falta" mostra "1 camião por adjudicar" e o separador mostra "Em Cotação".
- **Custo a dobrar possível:** adjudicar o camião pela janela "✎", com valor, lança um segundo custo na rubrica Camiões (`linkedEntityType: 'truck'`) para o mesmo transporte.
- **Documentos de transporte gerais desaparecem.** "+ Doc. Transporte" com "(Geral / Não atribuído a camião)" grava, mas a ficha só mostra os documentos debaixo de cada camião.
- **A secção tem 8 botões na barra** (Adjudicação, Danos Carga, Frotas, Cotações Frete, Plano LDM, Empilhadores, + Camião, + Doc.) e não responde à pergunta "o transporte de ida está tratado? e o de volta?".
- **As regras de transporte do "O que falta" só olham para os camiões** (`fair-status/areas/transportes.js`) e ignoram as cotações. O código da adjudicação (quadro, e-mail, assinatura, o "Hub" de transporte, que já não é chamado) está em `fair-quality-impact.js` (71 KB).

### Objetivo e critério de sucesso

- Um modelo puro `public/modules/transport/` que responde, por perna (ida = Exportação, volta = Importação), em que ponto está: cotações → adjudicação → camião (matrícula, motorista) → documentos → carga/descarga. A ficha e o "O que falta" leem-no.
- Na ficha, a secção Transportes passa a mostrar **uma linha por perna** com esses passos. Cada falta é um clique que abre o sítio certo.
- **Um só painel "Transporte"** (painel lateral do `modal-host`) para cotações, adjudicação (quadro + e-mail) e camiões. Substitui as janelas "Cotações Frete" e "Adjudicação".
- Uma cotação adjudicada conta como adjudicação das pernas que cobre. Acaba o falso "camião por adjudicar" e não se cria um segundo custo para o mesmo transporte.
- Os documentos gerais voltam a aparecer.
- O formato dos dados guardados não muda (só campos novos opcionais). Sai por `.slupdate`.

### Fora de âmbito [decisão minha]

- **Página Transportes (`fleet`), Danos de Carga (página) e Cronograma de Frotas:** ficam como estão. Passam a vistas multi-feira dos modelos no subprojeto 3.
- **Por dentro das janelas especializadas,** que só ganham entradas novas: Plano LDM (`fair-cargo-planner.js`), Empilhadores/Time-slots (`fair-venue-handling.js`), Danos de Carga (`cargo-damage-claims.js`), Carrinhas de apoio (`support-vans-ui.js`), Mapa de adjudicação de viagens (`trip-adjudication-map.js`).
- O formulário de edição de uma cotação (campos, sobretaxa, desvios, WhatsApp) mantém-se. Muda só o sítio de onde é aberto.
- O texto e o aspeto do e-mail de adjudicação não mudam (o utilizador já os afinou na v0.50/v0.51).

## 2. Abordagens consideradas

1. **Modelo único + linhas por perna na ficha + um painel Transporte (escolhida) [decisão minha].** É o mesmo padrão que resultou em `fair-status`, `money` e `people`. Resolve o falso alarme, o custo a dobrar e as três janelas, e reaproveita o quadro e o e-mail que funcionam.
2. **Só ligar a cotação ao camião** (ao adjudicar a cotação, criar ou atualizar o camião) **sem modelo novo.** É menos trabalho, mas o "O que falta" e a ficha continuam a contar à sua maneira e as três janelas ficam. Também não resolve os dados já gravados (cotação adjudicada sem camião ligado).
3. **Refazer também a página Transportes, o Cronograma e os Danos sobre o modelo.** Aumenta muito o âmbito. É o subprojeto 3.

## 3. Modelo `public/modules/transport/` (puro, sem DOM, sem `fetch`)

Pode ser importado pelo browser e pelo servidor (Node ESM), como `money/` e `people/`.

```
transport/
  quotes.js          buildFreightQuotesModel (movido de freight-quotes-ui.js, igual) + quoteLegs(quote)
  legs.js            truckLeg (movido de fair-page/phases.js e reexportado lá) + regras de perna
  fair-transport.js  fairTransport(data, { today }) → FairTransport
```

`data` é o objeto da ficha (`/api/fairs/:id/workspace`). Usa `fair`, `truck`, `fair_transport_doc` e `cost`. Os registos `archived` são ignorados.

### Tipos de `fair_transport_doc`

O campo `docType` separa: `freight_quote` (cotação), `support_van`, `cargo_damage_claim`, os tipos de empilhadores/time-slots (`fair-venue-handling.js`: `FORKLIFT_*`/`HANDLING_*`) e os **documentos de transporte** (qualquer outro: "CMR / Guia Internacional", "Guia de Transporte Nacional", etc.). A regra fica num só sítio: `transportDocKind(doc) → 'cotacao'|'carrinha'|'dano'|'recinto'|'documento'`.

### `FairTransport`

```
{
  pernas: { ida: Perna, volta: Perna },
  cotacoes: Cotacao[],                 // buildFreightQuotesModel(...).quotes, com `pernas: ('ida'|'volta')[]`
  documentosGerais: Doc[],             // documentos de transporte sem truckId (ou com truckId de camião inexistente/arquivado)
  danos: { total, abertos },           // cargo_damage_claim; aberto = estado com /Pendente|Enviada/ (regra atual de buildCargoClaimsModel)
  carrinhas: number, recinto: number,  // contagens (só para o resumo da secção)
  custoADobrar: boolean,               // §3.3
  totais: { camioes, porAdjudicar, semMatricula, semDocumento, cotacoesSemDecisao }
}
Perna = {
  perna: 'ida'|'volta',
  aplicavel: boolean,                  // §3.2
  cotacoes: number,                    // cotações que cobrem a perna e não estão Recusada/Expirada
  melhorPreco: number,                 // menor preço (com sobretaxa) da perna entre essas; 0 se nenhuma
  adjudicacao: { via: 'cotacao'|'camiao', quoteId, truckId, transportadora, valor } | null,
  camioes: Camiao[],                   // camiões desta perna (truckLeg)
  estado: 'sem_transporte'|'em_cotacao'|'adjudicado'|'pronto',
  data: 'YYYY-MM-DD'|'',               // carga (ida) / recolha (volta): 1.º camião com data; senão a do quadro de adjudicação
}
Camiao = { id, transportadora, matricula, motorista, data, hora, adjudicado, viaCotacao, documentos: Doc[], valor }
Doc = { id, tipo, ref, matricula, validoAte, truckId }
```

### 3.1 Pernas de uma cotação [decisão minha]

`quoteLegs(q)` (revisto no §10.1):
- `ida` se `exportPrice > 0`, ou se nenhum dos preços por perna estiver preenchido (só `priceBase`).
- `volta` se `importPrice > 0`, ou se a volta estiver **incluída no preço** (`voltaIncluida`).
- Campo novo opcional na cotação: `includesReturn` (caixa "Volta incluída no preço" no editor). Nos registos sem o campo, assume-se `true` quando `importPrice` é 0, `exportPrice > 0` e a rota menciona importação (`/import/i`). O editor mostra a caixa já marcada nesse caso e o utilizador pode desmarcar.

Nos dados reais, a cotação "teste" tem exportação 1 750 €, importação 0 € e a rota "Riva del Garda (Exportação e Importação)". Cobre as duas pernas, com a volta incluída (0 € próprios).

### 3.2 Estado de cada perna

- `aplicavel`: a ida é sempre aplicável. A volta é aplicável se houver cotação ou camião para ela, ou se a feira tiver `dismantleEnd`/`dismantleStart` [decisão minha]. Uma feira sem desmontagem e sem nada de volta não acusa falta de volta.
- `adjudicacao`: a primeira que existir de:
  1. uma cotação `Adjudicada` que cubra a perna (`via: 'cotacao'`, valor = preço da perna com sobretaxa; se a perna não tiver preço próprio, o total da cotação vai para a ida e 0 para a volta);
  2. um camião desta perna com `status === 'Adjudicado'` (`via: 'camiao'`, valor = `costAmount`).
- `Camiao.adjudicado` = `status === 'Adjudicado'` **ou** a perna está adjudicada por cotação (`viaCotacao: true`).
- `estado`:
  - `sem_transporte`: sem cotações, sem camiões e sem adjudicação;
  - `em_cotacao`: há cotações ou camiões, mas não há adjudicação;
  - `adjudicado`: há adjudicação, mas falta camião com matrícula;
  - `pronto`: há adjudicação e todos os camiões da perna têm matrícula (pelo menos um camião).
- Documentos: `Camiao.documentos` são os documentos de transporte com esse `truckId`. `semDocumento` conta os camiões adjudicados sem nenhum documento de transporte.

### 3.3 Custo a dobrar [decisão minha]

`custoADobrar = true` quando, na mesma feira, há um custo ativo `linkedEntityType: 'freight_quote'` e outro `linkedEntityType: 'truck'` de um camião numa perna que essa cotação cobre. O modelo não corrige nada; só avisa (§6). Ver também §4.3, que evita criar casos novos.

### Consumidores

- **`fair-status/derive.js`** junta `d.transport = fairTransport(data, { today })`. Mantém `d.trucks` (outras regras usam-no).
- **`fair-status/areas/transportes.js`** e as entradas de camiões em `deadlines.js` passam a ler `d.transport` (§5).
- **Ficha › Transportes** (§4).
- **Servidor:** Hoje e resumo semanal, via `fairStatus`, sem mudanças de forma.

## 4. Ficha e painel

### 4.1 Secção Transportes (`fairSecTransport`, fases Preparar e Fechar como hoje)

```
Transportes                                [🚚 Transporte] [+ Camião] [+ Doc. Transporte] [Mais ▾]
 ↗ Ida · carga 10/03      Cotações 2 (desde 1 750 €) → ✓ teste 1 750 € → Camião: sem matrícula [+ matrícula] → Docs: [+ CMR]
 ↙ Volta · recolha 20/03  ✓ teste (mesma cotação) → [+ camião]
   Merkur · 00-AA-00 · João · 10/03 08:00 · ✓ Adjudicado (cotação)     ⚠️ 📐 📄 ✎ ×
     CMR / Guia Internacional · 45892 · 00-AA-00                                   ✎ ×
 Documentos gerais
   Passe / Autorização de Pavilhão · P-77                                          ✎ ×
 Danos de carga: 1 em aberto
```

- **Uma linha por perna aplicável**, com os passos e o estado:
  - "Cotações N (desde X €)" abre o painel no passo Cotações;
  - "✓ <transportadora> <valor>" abre o painel no passo Adjudicação;
  - "+ matrícula" abre a edição desse camião; "+ camião" cria um camião para a perna (§4.3);
  - "+ CMR" abre o "+ Doc. Transporte" com o camião escolhido.
- Debaixo de cada perna, os camiões dessa perna (a linha atual, com `data-leg` e os mesmos botões). O estado mostra "✓ Adjudicado (cotação)" quando `viaCotacao`. O botão "✓ Adjudicar" do camião só aparece se a perna não estiver adjudicada.
- **"Documentos gerais"**: o bloco novo com `documentosGerais` (Preparar e Fechar). Corrige a falha de os documentos gerais desaparecerem.
- Uma linha "Danos de carga: N em aberto" (só se houver), que abre os Danos.
- **Barra:** "🚚 Transporte" (primário, id novo `fairTransportPanelBtn`), "+ Camião", "+ Doc. Transporte" e um **Mais ▾** (o mesmo padrão dos menus da ficha) com Plano LDM, Empilhadores, Danos Carga, Frotas, Carrinhas de apoio, Cotações Frete e Adjudicação [decisão minha]. Os ids `fairSecAdjudicationBtn`, `fairFreightQuotesBtn`, `fairCargoPlannerBtn`, `fairVenueHandlingBtn`, `fairCargoClaimsBtn`, `fairFleetTimelineBtn`, `fairAddTruck` e `fairAddTransportDoc` continuam a existir no DOM, porque as barras de fase, o mapa de controlo, as pendências e os testes usam-nos. "Cotações Frete" e "Adjudicação" passam a abrir o painel no passo respetivo.
- Os avisos `data-leg-empty` mantêm-se. Com o separador Preparar só se vê a perna de ida; com Fechar, só a de volta (CSS atual sobre `data-leg`).

### 4.2 Painel "Transporte" (`transport/panel.js`, painel lateral do `modal-host`)

Um painel com três passos em sequência na mesma vista (com âncoras, sem separadores):

1. **Cotações:** a tabela comparativa atual (transportadora, veículo, exportação, importação, sobretaxa, total, validade, estado), com "+ Cotação", ✎, WhatsApp, × e "✓ Escolher" em cada uma. O editor da cotação continua a ser o atual (`openQuoteEditor`, que passa para `transport/quote-form.js`) e abre por cima (back-stack do `modal-host`).
2. **Adjudicação:** o quadro + e-mail atuais (mesmo HTML, as mesmas funções), preenchidos a partir da cotação escolhida (ou da adjudicada, ou do quadro guardado). Os botões são os de hoje: Imprimir, Guardar quadro, Copiar e-mail e "✓ Adjudicar e abrir e-mail" (ou "✉️ Abrir e-mail" quando já está adjudicado).
3. **Camiões:** uma linha por perna adjudicada, com transportadora (vem da cotação), matrícula, motorista, data e hora editáveis no próprio painel, e "Gravar". Grava `truck` (cria-o se não houver; §4.3).

`openTransportPanel(fid, ctx, { passo: 'cotacoes'|'adjudicacao'|'camioes', quoteId })` faz scroll até ao passo. Fechar o painel redesenha a ficha (`openFairDetail`).

### 4.3 Regras de gravação [decisão minha]

- **Adjudicar uma cotação** (passo 2, "✓ Adjudicar"): faz o que faz hoje (marca-a `Adjudicada`, as outras `Adjudicada` passam a `Recusada`, `syncEntityAdjudicationCost` com `freight_quote`). **E depois**, para cada perna coberta:
  - se houver camião dessa perna sem `quoteId` nem custo `truck` próprio, liga-o (`truck.quoteId = q.id`, `company` = transportadora se estiver vazio, `supplierId` se houver);
  - se não houver camião, **não** cria nenhum. A perna fica "adjudicado, falta camião" e o passo 3 cria-o quando se escrever a matrícula.
  Se o camião ligado tiver estado "Adjudicado" com custo `truck` próprio, o custo fica (não se apaga dinheiro sem o utilizador pedir) e o modelo marca `custoADobrar`.
- **Gravar um camião no passo 3** (criar ou editar): `quoteId` = a cotação adjudicada da perna, `leg` = a perna, `status: 'Adjudicado'`, sem `costAmount` e sem `syncEntityAdjudicationCost`. O custo é o da cotação.
- **Editar um camião pela janela "✎"** numa perna adjudicada por cotação: o campo "Estado Comercial" mostra "Adjudicado pela cotação <transportadora>" (só leitura) e o campo de valor fica escondido. Assim, não se cria um custo `truck` a dobrar. Nas pernas sem cotação adjudicada, a janela fica como hoje.
- **Campos novos opcionais `truck.quoteId`, `truck.leg` e `freight_quote.includesReturn`.** Os registos antigos não precisam de migração: o modelo liga-os pela perna. (Estas regras são completadas e corrigidas pelo §8: estado dos camiões ligados e rejeição por perna.)

## 5. "O que falta" (área transportes)

As regras passam a ler `d.transport`. Os textos novos são [decisão minha]:

| Pendência | Gravidade | Fase | Quando | Abre |
|---|---|---|---|---|
| "Sem transporte de ida" (era "Sem camiões") | atencao | preparar | ida `sem_transporte` | painel › Cotações (`fairTransportPanelBtn`) |
| "Sem transporte de volta" | atencao | fechar | volta aplicável e `sem_transporte` | painel › Cotações |
| "Transporte de ida/volta por adjudicar" (era "N camiões por adjudicar") | atencao | preparar (ida) / fechar (volta) | perna `em_cotacao` | painel › Adjudicação |
| "N camiões sem matrícula" + "Ida/volta adjudicada sem camião" | atencao, com prazo = data da perna − 2 dias (igual a hoje) | preparar / fechar | perna `adjudicado` | painel › Camiões |
| "N camiões sem documento de transporte" | info | montar (ida) / fechar (volta) | `semDocumento` | `fairAddTransportDoc` |
| "Transporte com custo a dobrar" | atencao | preparar | `custoADobrar` | `fairSecFinance` |
| "N danos de carga em aberto" | atencao | fechar | `danos.abertos > 0` | `fairCargoClaimsBtn` |

- **Prazos (`deadlines.js`):** a entrada "Camião X: por adjudicar/sem matrícula" passa a ser por perna ("Transporte de ida: por adjudicar/sem matrícula"), com a mesma data.
- **Preparação %:** não muda (não tem critério de camiões; usa custos adjudicados, que já contam a cotação).
- O inventário (`fair-status-coverage-smoke`) é atualizado com as regras novas.

## 6. Organização técnica

- **Saem de `fair-quality-impact.js` para `transport/adjudication-email.js`:** `generateTransportAdjudicationEmail`, `defaultAdjudicationRows`, `adjudicationTotal`, `adjudicationTableHtml`, `adjudicationTableText`, `adjudicationEmailSubject`, `ADJUDICATION_NOTES`, `adjudicationEmailHtml` e os auxiliares `TBD_LOAD`/`cellWhen`/`eur`.
  - `DEFAULT_EMAIL_SIGNATURE`, `readEmailSignature` e `signatureHtml` vão para `public/modules/email-signature.js`, porque a rooming list também os usa.
  - O editor (`openAdjudicationEmailModal`) passa a `transport/adjudication-editor.js`. Exporta uma função que desenha o quadro + e-mail dentro de um elemento (usada pelo painel) e mantém `openAdjudicationEmailModal` como invólucro (para quem ainda a chame).
  - `openFairTransportHubModal` (sem chamadas) é apagada.
  - Os importadores e os testes passam a importar dos módulos novos. `fair-quality-impact.js` não reexporta.
- **`freight-quotes-ui.js`:** o modelo vai para `transport/quotes.js` e o editor e as ações da cotação para `transport/quote-form.js`. Fica um invólucro `openFreightQuotesModal` que abre o painel no passo Cotações (para a página Transportes, se a usar).
- **`fair-page/sections/transport.js`:** desenha a partir de `v.transport`. Ligações novas em `fair-page/sections/transport-bind.js` (como `team-bind.js`).
- **`fair-project-ui.js`:** só pode encolher. As ligações dos botões de transporte (`fairSecAdjudicationBtn`, `fairFreightQuotesBtn`, etc.) passam para `transport-bind.js`. O `editFairTruck` ganha o comportamento do §4.3: os campos e a gravação vão para `transport/truck-form.js`, junto com `fairQuickTruck` e `fairQuickTransportDoc`.
- **CSS** em `public/styles/transport.css` (com cores do tema), mais `node tools/build-css-bundle.mjs`.
- Os ficheiros novos têm no máximo 800 linhas e as linhas no máximo 200 caracteres, com Prettier. `structure-legacy.json` só pode encolher.

## 7. Testes

- **Unidade `tests/transport-smoke.mjs`:**
  - `quoteLegs` (só exportação; exportação e importação; só `priceBase`; rota com importação);
  - pernas: sem nada; só cotações; cotação adjudicada sem camião (`adjudicado`); com camião sem matrícula; `pronto`; camião adjudicado sem cotação; volta não aplicável sem desmontagem;
  - `custoADobrar`; documentos gerais (sem `truckId` e com camião arquivado); `transportDocKind`; danos abertos; arquivados ignorados;
  - o fixture da Exporiva (cotação adjudicada + camião vazio) dá a ida `adjudicado` e nenhum "por adjudicar".
- **`fair-status` / coverage smoke:** as regras novas da área e os prazos.
- **Testes atuais da adjudicação** (`feedback-round3-v050`, `feedback-round4-v051`, `feedback-ronda-geral`): mesmos resultados com os imports novos.
- **e2e novo `transport-panel`:**
  - linhas de perna com os passos certos;
  - "Cotações" abre o painel; "✓ Escolher" + "✓ Adjudicar" adjudica, o custo aparece uma vez em Camiões e a pendência "por adjudicar" desaparece;
  - escrever a matrícula no passo 3 cria o camião ligado (`quoteId`) sem custo `truck`;
  - um documento geral aparece no bloco "Documentos gerais";
  - a janela "✎" de um camião numa perna adjudicada por cotação não mostra o valor;
  - sem scroll horizontal a 1024 px.
- **e2e `same-numbers` alargado:** o total da rubrica Camiões no Apuramento de Custos é igual à soma dos valores de adjudicação das pernas (sem custo a dobrar).
- **e2e existentes:** `fair-tabs` (catálogo de ids, mais `fairTransportPanelBtn`), `fair-status-panel` e `screens-sweep` continuam a passar.
- **Dados reais:** `tools/compare-transport.mjs` (como `compare-people.mjs`) compara as pendências de transporte da v0.57.0 com as atuais. Esperado na Exporiva: "1 camião por adjudicar" passa a "1 camião sem matrícula" (a ida está adjudicada pela cotação). Fica registado no ESTADO.

## 8. Decisões da verificação do construtor [todas decisão minha]

1. **A adjudicação é por perna.** Adjudicar uma cotação só passa a `Recusada` as outras cotações `Adjudicada` que cubram alguma das mesmas pernas. Também só apaga os custos `freight_quote` dessas cotações: `syncEntityAdjudicationCost` ganha a opção `replaceQuoteIds`, e sem ela mantém o comportamento atual para outros chamadores. Uma volta feita por outra transportadora adjudica-se com uma cotação só de importação (preço de importação > 0, exportação 0). Isto obriga a desmarcar "Volta incluída" na cotação de ida. Valor da perna: o preço da perna com sobretaxa; uma volta incluída vale 0 € e a linha mostra "incluída".
2. **Campo novo opcional `truck.leg` ('ida'|'volta').** `truckLeg` usa-o primeiro e, sem ele, a regra da data atual. "+ camião" de uma perna, o passo 3 e a ligação feita ao adjudicar gravam `leg`. A janela "✎" e o "+ Camião" ganham um seletor Ida/Volta, que nos registos antigos vem preenchido pela regra da data.
3. **Preparação %:** não muda (§5).
4. **Os camiões ligados a uma cotação ficam com `status: 'Adjudicado'` e `quoteId`, sem `costAmount` e sem custo `truck`.** Isto vale para os criados no passo 3 e para os ligados ao adjudicar. Precedência no modelo: um camião com `quoteId` de uma cotação ativa conta `via: 'cotacao'` (nunca como segunda adjudicação). Só um camião `Adjudicado` sem `quoteId` conta `via: 'camiao'`. O código fora do modelo que lê `status === 'Adjudicado'` (`command-ui.js`, página Transportes, encerramento) passa assim a ver estes camiões como adjudicados.
5. **Modo janela centrada do `modal-host`:** o painel funciona nos dois modos. No modo lateral, o editor da cotação abre por cima (back-stack). No modo janela, o editor substitui o painel e, ao gravar ou cancelar, volta a abrir o painel no passo Cotações. "Fechar o painel redesenha a ficha" usa um gancho de fecho (`onClose`) do `modal-host`; se não existir, é acrescentado em `modal-host.js` sem mudar o resto.
6. **`transportDocKind`** reaproveita os critérios de `fair-venue-handling.js` para o recinto: `docType` com `/slot|cais|portao|portaria|vpass|acesso/i` ou `/handling|empilhador|grua|maquinaria|forklift/i`, ou registos com `slotTime`/`gate`/`tonnage`. As constantes `FORKLIFT_*`/`HANDLING_*` não são tipos (corrige o §3).
7. **Danos e Frotas:** o modelo usa `buildCargoClaimsModel` só para a contagem de abertos (regra `Pendente|Enviada`); não muda as janelas.

## 9. Deixado ao plano

A ordem das tarefas; os nomes finais dos ficheiros de CSS e de ligação; como o `ctx` da ficha chega ao `transport-bind.js` e ao painel; e a forma exata do `tools/compare-transport.mjs` (reaproveitar `tools/lib/real-copy.mjs`).

## 10. Riscos

- **A pendência "por adjudicar" mudar de texto** quebra quem procura o texto antigo (Hoje, resumo semanal, testes). Os testes são atualizados. Hoje e o resumo leem o texto do modelo, por isso mudam sozinhos.
- **Ligar camiões antigos a uma cotação** pela perna pode ligar mal com dois camiões na mesma perna e duas transportadoras. Só se liga o que não tem `quoteId` nem custo próprio, e o resto fica como está, visível na linha da perna.
- **Mover funções de `fair-quality-impact.js`** pode partir um import esquecido. O `node --check` dos módulos, os smokes e o `screens-sweep` apanham-no. Antes de mover, procurar com `grep` em `public/`, `app/`, `tests/` e `tools/`.
