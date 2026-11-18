# Redesign — Subprojeto 2b: Pessoas & deslocações (v0.57.0)

Data: 18 de novembro de 2026 · Versão de partida: v0.56.1 · Versão de saída: v0.57.0

## 1. Enquadramento

Quarto subprojeto do redesign (ver `2026-11-12-redesign-0-fundacoes-design.md` §1 e a secção 31 do ESTADO-PROJETO): "Áreas sobre o esqueleto, uma por release". Depois do Dinheiro (2a), as Pessoas: quem vai, quando, como chega, onde dorme, que passe e que documentos tem. O pedido original (`PROMPT-REDESIGN.md`) pede menos janelas, ficha menos carregada, menos cliques, ficheiros gigantes partidos e números que batem certo.

O utilizador pediu para avançar sem paragens ("faz como achares melhor seguido"). As decisões marcadas **[decisão minha]** ficam para ele rever na entrega.

### Problema (hoje, v0.56.1)

- **Para saber se uma pessoa está pronta para a feira é preciso abrir 4–5 sítios:** a secção Equipa (nome, função, "ID em dia"), a janela Matriz de Credenciação (passe), a secção Viagens (lista por voo, não por pessoa), o quadro de quartos do Alojamento e a ficha do trabalhador (documentos). Nenhum ecrã responde "o João tem passe, voo de ida e de volta, hotel e documentos?".
- **As contagens de pessoas estão em `fair-status/derive.js`** (bilhetes por confirmar, sem alojamento, sem quarto, passes, documentos), misturadas com o resto; a ficha volta a contar à sua maneira (`stayPeople`, `memberRow`, "ID em dia").
- **Passe só se muda na Matriz de Credenciação** (janela grande, com camiões e referências), mesmo para mudar o estado de uma pessoa.
- **Viagens listadas por voo**: para ver quem ainda não tem voo de volta é preciso ler todos os voos.

### Objetivo e critério de sucesso

- Um modelo puro `public/modules/people/` com, por pessoa da equipa, função, passe, documentos em falta, ida, volta, alojamento/quarto e presenças; lido pela ficha e pelo "O que falta" → **os mesmos números** nos dois.
- Na ficha, um **Quadro da equipa**: uma linha por pessoa com tudo isto, onde cada falta é um clique que abre o sítio certo (já preenchido para essa pessoa).
- Passe editável no próprio quadro, sem abrir a Matriz.
- Sem alteração ao formato dos dados guardados; sai por `.slupdate` sem parar o uso real.

### Fora de âmbito [decisão minha]

- Páginas Equipa & Disponibilidade, Viagens, Planeamento e Capacidade (ficam como estão; passam a vistas multi-feira dos modelos no subprojeto 3, que já prevê "Viagens e Transportes como vistas multi-feira").
- Partir `travel-ui.js` e `planning-team-ui.js` (são páginas; vão com o subprojeto 3). Nesta etapa só se parte o que a ficha usa.
- Carrinhas de apoio e rotas (são transporte → 2c).
- Mudanças ao Mapa de Horas, à Rooming List, à Agência & Itinerários e ao Mapa de adjudicação (continuam como estão, chamados dos mesmos botões).

## 2. Abordagens consideradas

1. **Modelo único + Quadro da equipa na ficha (escolhida) [decisão minha].** Mesmo padrão que resultou na v0.53 (`fair-status/`) e na v0.56 (`money/`): módulo puro consumido pela ficha e pelo "O que falta"; a secção Equipa passa a quadro por pessoa. Resolve o "abrir 5 sítios" e o "números diferentes" sem tocar nas janelas que funcionam.
2. **Só juntar secções na ficha** (Equipa + Viagens + Alojamento num cartão). Menos trabalho, mas continua a contar em dois sítios e não responde "quem falta" por pessoa.
3. **Refazer também as páginas Viagens/Equipa** sobre o modelo. Aumenta muito o âmbito e o risco desta etapa; é o subprojeto 3.

## 3. Modelo `public/modules/people/` (puro, sem DOM, sem `fetch`)

Importável pelo browser e pelo servidor (Node ESM), como `money/`.

```
people/
  legs.js          legOf(travel, fair) → 'ida'|'volta'; regras de ida/volta e estados de passageiro
  fair-people.js   fairPeople(data, { today }) → FairPeople
  documents.js     documentMissing(data, teamIds) (movida de fair-status/derive.js, mesma regra)
```

`data` = o objeto da ficha (`/api/fairs/:id/workspace`): usa `fair`, `fair_team`, `workers`, `travel`, `accommodation`, `fair_attendance`, `fair_doc_rule`, `documents`, e para o plano de cobertura `allTeam`, `allFairs`, `availability`. Registos `archived` são ignorados.

### `FairPeople`

```
{
  pessoas: Pessoa[],              // uma por trabalhador da equipa (fair_team ativo), ordenadas por nome (pt)
  foraDaEquipa: { workerId, nome, onde: 'viagem'|'alojamento' }[],  // aparecem em voos/quartos mas não estão na equipa
  plano: StaffingPlan,            // buildFairStaffingPlan (como hoje)
  totais: {
    equipa, passesPorEmitir, documentosEmFalta /* nº de faltas */, pessoasComDocumentosEmFalta,
    semIda, semVolta, bilhetesPorConfirmar, viajantes,
    semAlojamento, semQuarto, alojamentosPorAdjudicar, comPresencas
  },
  alojamentoAplicavel: boolean,   // regra atual de derive.js
}
Pessoa = {
  workerId, nome, funcao,         // funcao = fair_team.role || worker.role
  teamId,                         // id do registo fair_team (para gravar o passe)
  passe: { estado, ref },         // fair_team.badgeStatus || 'Por pedir'; emitido = /emitid|não aplic/i (regra atual)
  identificacao: 'ok'|'atencao',  // CC ou passaporte válido até ao fim da desmontagem (regra atual de "ID em dia")
  documentosEmFalta: string[],    // tipos (regras da feira × documentos do trabalhador)
  ida: Perna|null, volta: Perna|null,
  alojamento: { stayId, hotel, quarto, checkin, checkout, estado } | null,   // quarto = '' se só coberto
  presencas: { dias, horas },
  impacto: string                 // staffingPlan.impacted (conflito com outra feira/indisponibilidade), '' se nada
}
Perna = { travelId, data, voo, rota, estado, confirmada }   // estado = passengerStatus[workerId] || 'Por tratar'
```

Regras:
- **Ida/volta** [decisão minha]: `travel.type` "Voo Ida"/"Voo Volta" decide; sem tipo reconhecido, `date ≤ eventEnd` (ou sem `eventEnd`) → ida, senão volta (mesma ideia dos camiões na v0.55). Várias viagens da mesma perna: a ida é a mais cedo e a volta a mais tarde (fica a de estado pior se a data for igual).
- `confirmada` = estado em `TRAVEL_DONE` (`Confirmada`, `Emitida`, `Confirmada / Emitida`), como hoje.
- `bilhetesPorConfirmar` e `viajantes` contam **passageiros × viagens**, exatamente como `derive.js` hoje (para o "O que falta" não mudar de número); `semIda`/`semVolta` contam pessoas.
- Alojamento: coberto = `accommodationIds(stay)`; quarto = `accommodationRooms(stay)` (de `operational-runtime.js`, sem mudar). Regras `missingStay`/`roomUnassigned`/`stayOpen` iguais às de hoje.
- Presenças: registos `fair_attendance` do trabalhador (dias = registos, horas = soma de `hours`).

### Consumidores

- **`fair-status/derive.js`**: os campos `team`, `teamIds`, `staffingPlan`, `pendingTravel`, `pendingFlights`, `travelPeople`, `travelDone`, `stays`, `accommodationApplicable`, `missingStay`, `roomUnassigned`, `roomed`, `stayCovered`, `stayOpen`, `docMissing` passam a vir de `fairPeople` (mantêm-se os nomes, para as áreas e a preparação não mudarem). Junta-se `d.people` (o `FairPeople`).
- **Ficha › Quadro da equipa** (§4) e **Alojamento/Viagens** (o `stayPeople` passa a vir do modelo).
- **Servidor**: Hoje e resumo semanal leem via `fairStatus` (sem mudanças de forma).

## 4. Ficha › Quadro da equipa (secção `fairSecTeam`)

A secção "Equipa" passa a quadro. Mantém o id `fairSecTeam` e os botões `fairTeamBulk` e `fairCredMatrixBtn` (as pendências e a barra de Preparar apontam para eles).

```
Equipa · 6 pessoas                        [🪪 Credenciais] [✈️ Agência & Itinerários] [Gerir equipa]
 Nome            Função        Passe            Docs     Ida               Volta             Hotel · quarto
 João Conceição  Chefe equipa  [Emitido ▾]      ✓        12/03 TP432 ✓     18/03 TP433 ⏳    Ibis · Q1
 Ana Simões      Montadora     [Por pedir ▾]    ⚠ 1      12/03 TP432 ✓     + volta           Ibis · sem quarto
 Rui Teste       Eletricista   [Submetido ▾]    ✓        + ida             + volta           + alojamento
 ── Fora da equipa: Pedro Lima (voo TP432) [Adicionar à equipa]
```

- Uma linha por `Pessoa`. Nome abre a ficha do trabalhador (`data-fair-worker`, como hoje); ✎ edita a função (`data-fair-role`, como hoje). "⚠ conflito" quando `impacto`, com o texto no `title`.
- **Passe**: `<select data-people-badge="<teamId>">` com `BADGE_STATUSES`; mudar grava `badgeStatus` no `fair_team` e redesenha a ficha (sem janela). A referência do passe e os camiões continuam na Matriz (`fairCredMatrixBtn`).
- **Docs**: ✓ ou "⚠ N" (tipos no `title`); clicar abre a ficha do trabalhador.
- **Ida / Volta**: com viagem → "dd/mm voo" + ✓ (confirmada) ou ⏳ (por confirmar); clicar abre a viagem (`data-fair-travel`, como na lista de Viagens). Sem viagem → "+ ida"/"+ volta" abre a **Nova Deslocação só com essa pessoa marcada** (`openRoundTripTravelModal(fid, ctx, { onlyWorkerIds: [id] })`) [decisão minha].
- **Hotel · quarto**: com quarto → "Hotel · Qn"; coberto sem quarto → "Hotel · sem quarto" (clicar faz scroll ao quadro de quartos desse alojamento, `revealFairElement`); sem alojamento → "+ alojamento" abre `fairAddStay`. Se `!alojamentoAplicavel`, a coluna mostra "—".
- **Linha "Fora da equipa"** (só se houver): pessoas em voos/quartos desta feira que não estão na equipa, com "Adicionar à equipa" (cria o `fair_team`) [decisão minha].
- O resumo no título ("6 pessoas · 1 passe por emitir · 2 sem volta") vem de `totais`.
- A 1024 px o quadro não tem scroll horizontal da página: a coluna Função esconde-se abaixo de 1100 px e as células encolhem (o nome mantém-se).
- Fases: `fairSecTeam` passa a `['preparar', 'montar']` [decisão minha] (no Montar é a lista de quem vai estar no recinto).
- A secção "Cobertura planeada" (`fairSecStaffing`) não muda.

## 5. Viagens e Alojamento na ficha

- **Viagens** (`fairSecTravel`): cada linha mostra também os nomes dos passageiros (até 3, "+N") e o estado pior entre eles, em vez de só "N pessoas" [decisão minha]. Botões iguais.
- **Alojamento** (`fairSecStay`): sem mudanças de comportamento; `stayPeople` vem do modelo.
- **Nova Deslocação** (`travel-roundtrip.js`): nova opção `onlyWorkerIds` (as outras linhas aparecem desmarcadas). Sem outras mudanças.

## 6. "O que falta"

- As regras das áreas equipa, viagens, alojamento, credenciação e presenças não mudam de texto nem de gravidade; passam a ler `d.people` (via os campos de §3). O inventário (`fair-status-coverage-smoke`) continua a passar.
- **Nova pendência** "N pessoas sem voo de volta" — área viagens, gravidade `atencao`, fase preparar, só quando há pelo menos uma ida registada e `semVolta > 0`; abre `{ seccao: 'fairSecTeam' }` [decisão minha].
- **Nova pendência** "N pessoas fora da equipa com viagem/quarto" — área equipa, `info`, abre `fairSecTeam` [decisão minha].
- A Preparação % não muda.

## 7. Organização técnica

- `fair-status/derive.js` perde as contas de pessoas (e `documentMissing`), passa a chamar `fairPeople`.
- `fair-page/sections/team.js` passa a receber `v.people` e deixa de usar `statusExpiry`/`staffingPlan` diretamente para as linhas; ficheiro novo `fair-page/sections/people-board.js` se `team.js` passar das 200 linhas.
- `fair-project-ui.js` só pode encolher: o `stayPeople`, o "ID em dia" e as ligações do quadro (passe inline, "+ ida/volta", "Adicionar à equipa") vão para `fair-page/sections/team-bind.js` (como `finance-bind.js`).
- `fair-credentials-travel.js` mantém a Matriz; `BADGE_STATUSES` passa para `people/badges.js` e é reexportado (ou os importadores atualizados — preferir atualizar).
- Ficheiros novos ≤ 800 linhas, linhas ≤ 200 caracteres, Prettier; `structure-legacy.json` só pode encolher.

## 8. Testes

- **Unidade `tests/people-smoke.mjs`:** feira sem equipa; pessoa com ida e volta (por tipo e por data), duas idas (fica a mais cedo), estados de passageiro; coberta sem quarto; com quarto; sem alojamento com `accommodation:false`; passe "Não aplicável" conta como emitido; documentos em falta (regra da feira, CC/passaporte); fora da equipa; arquivados ignorados; totais = contagens antigas de `derive.js` para os mesmos dados (fixture do `fair-status-smoke`).
- **Mesmos números (e2e `same-numbers` alargado):** "N bilhetes por confirmar", "N sem alojamento", "N passes por emitir" do painel "O que falta" = contagens do quadro.
- **e2e novo `people-board`:** quadro com uma linha por pessoa e as células certas; mudar o passe no select grava e a pendência de passes desce; "+ volta" abre a Nova Deslocação só com essa pessoa; "Adicionar à equipa" a partir de "Fora da equipa"; sem scroll horizontal a 1024.
- **e2e existentes:** `trip`, `rooming-grid`, `fair-tabs` (catálogo de ids: `fairSecTeam` agora também em Montar), `fair-status-panel`, `screens-sweep` continuam a passar.
- **Migração real:** sem mudanças de dados; comparar no `tools/` as contagens antigas (`derive` de v0.56.1) e novas para os dados reais e registar no ESTADO.

## 9. Riscos

- **Contagens do "O que falta" mudarem sem querer** ao mover as regras: o smoke compara com a versão antiga para os mesmos dados e a comparação com dados reais fica registada.
- **Ida/volta por data** pode classificar mal um voo sem tipo no último dia da feira: fica como ida (regra igual aos camiões); o tipo, quando existe, manda.
- **Gravar o passe no quadro** usa o mesmo registo `fair_team` da Matriz; se a Matriz estiver aberta noutra janela, o último a gravar ganha (como hoje entre duas janelas).

## 10. Decisões da verificação do construtor [todas decisão minha]

1. **"Mesmos números" = totais.** O título do quadro mostra os `totais` com as mesmas definições do "O que falta" (bilhetes = passageiros × viagens, incluindo quem não está na equipa; quartos por atribuir = `accommodationRoomStats`; passes = registos `fair_team` ativos). As células são por pessoa e podem não somar o mesmo (ex.: duas idas, ou um passageiro fora da equipa); o e2e `same-numbers` compara o título com o painel, não as células. As pessoas fora da equipa aparecem na linha "Fora da equipa", e é aí que a diferença fica visível.
2. **`identificacao`** usa a mesma data de fim de `documentMissing` (`dismantleEnd || eventEnd || eventStart`): "ok" se o CC ou o passaporte for válido até essa data; sem datas na feira, compara com hoje + 30 dias (a regra atual de `statusExpiry`). Muda ligeiramente o "ID em dia" de hoje: passa a ser "válido para esta feira".
3. **Só voos são pernas.** Um registo de viagem é perna se o `type` corresponder a voo (`/voo|flight/i`) ou estiver vazio, e se tiver data. "Aluguer de Carro" e outros tipos, ou registos sem data, não entram em `ida`/`volta`/`semIda`/`semVolta`, mas continuam a contar nos bilhetes (regra atual).
4. **"+ alojamento":** se a feira não tiver alojamentos, abre `fairQuickStay` só com essa pessoa (opção `onlyWorkerIds`, como na Nova Deslocação). Se tiver, abre um menu pequeno (o mesmo padrão do Mais ▾) com "Juntar a <hotel>" por alojamento (acrescenta o `workerId` ao alojamento, sem quarto, e mostra o quadro de quartos desse hotel) e "Novo alojamento…".
5. **`fairReadiness` e `fairDocumentMissing`** (`fair-project-ui.js`: Encerrar Feira e Dossier) passam a ler `fairPeople`. Os documentos em falta passam a usar todas as regras da feira (hoje usam só a primeira), por isso os snapshots novos de encerramento podem ter números diferentes dos antigos. Os snapshots já gravados não mudam. Isto fica registado no ESTADO.

## 11. Deixado ao plano

Ordem das tarefas; nomes finais dos ficheiros de secção e de CSS (`public/styles/people.css`); como o `ctx` da ficha chega ao `team-bind.js`; forma exata da comparação com dados reais (reaproveitar `tools/lib/real-copy.mjs`).
