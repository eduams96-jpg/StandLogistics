# Redesign — Subprojeto 1: Esqueleto da ficha da Feira

Data: 12 de novembro de 2026 · Versão de partida: v0.52.0 · Versões de saída: v0.53.0, v0.54.0, v0.55.0
Branch: `redesign/1-esqueleto`

## 1. Enquadramento

Segundo subprojeto do redesign (ver `2026-11-12-redesign-0-fundacoes-design.md` §1). O utilizador aprovou esta direção sem dar ainda o seu input de uso real; o desenho parte de quatro suposições a confirmar por ele:

1. Uma feira passa por fases bem definidas.
2. Em cada momento interessa sobretudo a fase atual.
3. "O que falta?" é a pergunta mais frequente.
4. As janelas umas sobre as outras fazem perder o contexto da ficha.

Se o input do utilizador contrariar alguma, a spec é revista antes do plano da etapa afetada.

### Problema

- Quatro indicadores calculam "quão pronta está a feira" de formas diferentes e não batem certo entre si: Preparação % (`fair-preparation.js`, 10 critérios com pesos), Capa X/19 (alíneas guardadas como tarefas com `qiCapaId`), Mapa de Controlo (10 áreas classificadas pela ficha + `overallHealth` em `control-map.js`) e Hoje/resumo semanal (`operationalCommandCenter` em `app/operations.mjs`).
- A ficha da Feira tem 12 secções, Capa, Mapa de Controlo e um menu "Mais ▾" com 10 ações, sem relação com a fase em que a feira está.
- Há 105 chamadas a `modal()`; janelas abrem-se por cima umas das outras e escondem a ficha.
- `public/modules/fair-project-ui.js` tem 120 KB em 470 linhas.

### Objetivo e critério de sucesso

- Um só cálculo de "o que falta", lido por todos os ecrãs; o mesmo número em todo o lado para a mesma feira.
- A ficha abre na fase atual, com as pendências mais urgentes à vista e um clique até ao sítio certo.
- Formulários abrem ao lado da ficha, sem a esconder.
- `fair-project-ui.js` partido em módulos por secção, nenhum acima de 800 linhas.
- Sem migração de dados; cada etapa sai por `.slupdate` sem parar o uso real.

### Fora de âmbito

- Menu lateral e fusão de páginas (subprojeto 3).
- Redesenho de cada área por dentro, por exemplo Dinheiro ou Transportes (subprojeto 2).
- Qualquer alteração ao formato dos dados guardados.

## 2. Modelo único "O que falta" (`public/modules/fair-status/`)

Módulo puro (sem DOM, sem `fetch`), importável pelo browser e pelo servidor (Node ESM).

### Interface

```
fairStatus(data, { today }) → {
  fase,          // 'orcamentar' | 'preparar' | 'montar' | 'feira' | 'fechar'
  pendencias,    // Pendencia[] ordenadas: atrasadas, depois fase atual por prazo, depois as restantes
  areas,         // { [area]: { estado: 'ok'|'warn'|'bad', pendencias: n } } — as 10 áreas
  semaforo,      // { estado: 'ok'|'warn'|'bad', label: 'Em dia'|'Atenção'|'Crítico', ok, total }
  preparacao,    // { pct: 0..100, criterios: [{ key, label, peso, completo }] }
  prazos,        // próximos 14 dias e atrasados: [{ data, texto, abrir, atrasado }]
}
```

`data` é o objeto que a ficha já recebe de `GET /api/fairs/:id/workspace`. `today` é texto `AAAA-MM-DD`.

`Pendencia`:

| Campo | Valores |
|---|---|
| `area` | `equipa`, `transportes`, `viagens`, `alojamento`, `credenciacao`, `documentos`, `orcamento`, `capa`, `presencas`, `encerramento` |
| `fase` | uma das 5 fases |
| `texto` | PT-PT, plurais reais (ex.: "2 bilhetes por confirmar") |
| `prazo` | `AAAA-MM-DD` ou vazio |
| `gravidade` | `critico`, `atencao`, `info` |
| `abrir` | `{ seccao, acao? }` — id da secção da ficha e, opcionalmente, o id do botão/janela a abrir |

### Regras

- Uma regra por área em `fair-status/areas/<area>.js`, cada uma `(data, ctx) → Pendencia[]`. As regras reúnem tudo o que hoje aparece nos quatro indicadores (inventário no §7).
- As 19 alíneas da Capa são pendências da área `capa`, com prazo e "quem trata" (Nós/Cliente) no texto; alíneas "Não aplicável" e "Concluído" não geram pendência. Os dados continuam a ser tarefas com `qiCapaId`.
- `areas[x].estado` = pior gravidade das pendências da área (`critico` → `bad`, `atencao` → `warn`, nenhuma → `ok`).
- `semaforo` = pior estado das áreas; `ok` = número de áreas `ok`; `total` = 10.
- `preparacao.pct` usa os pesos decididos na v0.50.1 (Início 3, Fim 2, Montagem 5, Projetos 10, Equipa 25, Tarefas e requisitos 15, Viagens 12, Alojamento 12, Orçamento 10, Ficheiros 6), a regra "Equipa sem necessidades por função conta 50%" e as aplicabilidades guardadas em `fair.preparationApplicability`. Cada critério é calculado a partir das pendências e dados da sua área, para que uma área `ok` nunca tenha critério incompleto.
- `prazos` substitui `upcomingDeadlines` de `control-map.js` com as mesmas fontes (fases, tarefas, voos/hotel por adjudicar, camiões sem matrícula, passes 3 dias antes da montagem).

### Fase atual (`fair-status/phase.js`)

`currentPhase(fair, today)`:

| Condição (primeira que se verifica) | Fase |
|---|---|
| sem `eventStart` | `orcamentar` |
| sem nenhum custo adjudicado e `today` < montagem − 30 dias | `orcamentar` |
| `today` < `buildStart` (ou `eventStart` sem montagem) | `preparar` |
| `buildStart` ≤ `today` < `eventStart` | `montar` |
| `eventStart` ≤ `today` ≤ `eventEnd` | `feira` |
| `today` > `eventEnd` | `fechar` |

### Consumidores

- Ficha da Feira (painel "O que falta", §3) e a grelha das 10 áreas (antigo Mapa de Controlo).
- Hoje: `operationalCommandCenter` passa a usar `fairStatus` para as linhas por feira.
- Resumo semanal: `app/weekly-summary.mjs` usa `fairStatus` em vez de `fairMissing` + `upcomingDeadlines`.
- As funções substituídas (`fairPreparation`, `overallHealth`, `upcomingDeadlines`, `fairMissing` e as regras de "falta" em `operations.mjs`) são removidas na etapa em que o último consumidor deixa de as usar.

## 3. Ficha da Feira

### Topo (fixo ao fazer scroll)

- Nome, recinto, datas e fase atual em destaque.
- Botões: **Editar**, **＋ Criar** (menu rápido existente, atalhos 1–9), **Notas**, **Mais ▾**.
- **Painel "O que falta"**: até 5 pendências (atrasadas primeiro, depois as da fase atual por prazo), cada uma com "→" que abre `abrir.seccao` (mudando de separador se for preciso) e clica `abrir.acao` se existir. Mostra semáforo, "n/10 áreas em dia" e Preparação %. "Ver tudo" mostra a lista completa agrupada por área, com a grelha das 10 áreas.

### Separadores de fase

Orçamentar · Preparar · Montar · Feira · Fechar · **Ver tudo**. Cada um mostra o número de pendências dessa fase. A ficha abre na fase atual; o separador escolhido fica guardado por feira em `sessionStorage`.

| Fase | Secções |
|---|---|
| Orçamentar | Contexto, Projetos/Stands, Orçamento por rubrica, Proposta ao cliente, Cotações (frete; voos e hotel em cotação) |
| Preparar | Equipa & Cobertura, Credenciação, Viagens & Alojamento, Transportes (ida), Capa & Tarefas, Documentos |
| Montar | Painel de Terreno, Mala Offline, Ficha de Missão, Empilhadores/Time-slots, Presenças, Danos de Carga |
| Feira | Notas, Presenças, Ocorrências, Contactos |
| Fechar | Transportes (volta), Apuramento de Custos final, Faturas, Pós-Feira, Encerrar/Arquivar |
| Ver tudo | Todas as secções, pela ordem da ficha atual |

Secções em duas fases são o mesmo componente; Transportes recebe um filtro ida/volta.

### Menu "Mais ▾"

Fica só com ações raras: Duplicar Edição, Guardar modelo, Operações em massa, Dossier, Encerrar/Reabrir. As ações ligadas a uma fase passam para o separador dessa fase. Os ids dos botões mantêm-se.

## 4. Painel lateral (`public/modules/side-panel.js`)

- `modal(html)` continua a ser a função usada pelos módulos; passa a delegar no painel lateral. Nenhuma das 105 chamadas é reescrita.
- **Lateral (por omissão):** à direita, 45% da largura (mínimo 480 px); a ficha continua visível e com scroll à esquerda. Abaixo de 1024 px de janela ocupa a largura toda.
- **Largo:** janelas marcadas como largas cobrem a área de conteúdo, com "← Voltar à ficha" no topo. Lista inicial: Plano LDM, Matriz de credenciação, Quadro de adjudicação de transporte, Mapa de adjudicação de viagens, Comparador de cotações de frete, Rooming List. A marcação é feita por uma opção na chamada (`modal(html, { wide: true })`) nos sítios dessas janelas.
- **Um painel de cada vez:** abrir outro a partir do painel substitui o conteúdo e mostra "← <título anterior>" para voltar; não há janelas empilhadas.
- **Fechar:** Esc ou "×". Se o formulário tiver alterações por gravar, pergunta antes (`ask-dialog.js`).
- O contentor continua a ter `id="modal"` e `#modalContainer`; ids, `data-close` e botões dos formulários não mudam.
- **Interruptor** em Definições: "Janelas em painel lateral" (ligado por omissão), guardado nas definições do utilizador; desligado, volta ao comportamento atual.

## 5. Organização técnica

```
public/modules/fair-status/
  index.js        fairStatus()
  phase.js        currentPhase()
  areas/<area>.js uma regra por área (10 ficheiros)
  text.js         plurais e formatação partilhados
public/modules/fair-page/
  shell.js        topo, painel "O que falta", separadores, "Ver tudo"
  phases.js       mapa fase → secções
  sections/*.js   uma secção por ficheiro
public/modules/side-panel.js
```

- `fair-project-ui.js` é partido secção a secção na v0.55: cada secção que muda para os separadores sai para `fair-page/sections/`. O ficheiro antigo encolhe e sai de `tests/structure-legacy.json` quando cumprir as regras.
- As secções são carregadas por `lazy-ui` ao abrir o separador; o JS de arranque fica dentro do limite (50 021 + 10%).
- O servidor importa `public/modules/fair-status/` diretamente (ESM, sem dependências do browser).
- Nenhum ficheiro novo acima de 800 linhas nem com linhas acima de 200 caracteres; Prettier em todos os ficheiros novos.

## 6. Etapas

| Versão | Conteúdo | Visível |
|---|---|---|
| v0.53.0 | `fair-status/` completo; painel "O que falta" no topo da ficha; grelha das 10 áreas, Hoje e resumo semanal ligados ao modelo; funções antigas removidas | Um só painel no topo; números iguais em todo o lado; resto da ficha igual |
| v0.54.0 | `side-panel.js`, janelas largas marcadas, interruptor em Definições | Formulários ao lado da ficha |
| v0.55.0 | Separadores por fase, "Ver tudo", Mais ▾ reduzido, secções em `fair-page/sections/` | Ficha organizada por fases |

Cada etapa tem plano próprio escrito a partir desta spec, passa pela suite completa, pela verificação da migração com dados reais e pelo varrimento, e sai por `node tools/release.mjs`.

## 7. Testes

- **Unidade (node, sem browser), `tests/fair-status-smoke.mjs`:** feira vazia; feira completa (sem pendências, 100%, "Em dia"); cada área com um caso que gera pendência e um que não gera; plurais com 1 e 2; prazos atrasados primeiro; `currentPhase` em cada linha da tabela do §2; alíneas da Capa "Não aplicável" sem pendência.
- **Inventário (v0.53), `tests/fair-status-coverage-smoke.mjs`:** para a feira de demonstração do varrimento, recolhe tudo o que os 4 indicadores antigos assinalam (antes de serem removidos, com a versão v0.52.0 das funções guardada no teste como referência) e confirma que cada ponto tem uma pendência correspondente no modelo novo.
- **e2e:**
  - v0.53: a mesma feira mostra o mesmo semáforo e número de pendências na ficha, no Hoje e na pré-visualização do resumo semanal; o "→" de uma pendência abre a secção/janela certa.
  - v0.54: painel lateral abre, substitui com "← voltar", pede confirmação com alterações por gravar, fecha com Esc; janela larga mostra "← Voltar à ficha"; interruptor desligado volta às janelas.
  - v0.55: cada separador mostra as secções da tabela do §3; a ficha abre na fase atual; o separador fica memorizado.
- **Varrimento:** passa a abrir cada separador e o painel lateral a 1366 e 1024 px.
- **Testes de texto antigos** que verificam código movido ou removido são apagados e o comportamento passa para os testes acima (regra do `tests/README.md`).

## 8. Riscos

- **A Preparação % muda de valor.** Antes de lançar a v0.53: calcular a percentagem antiga e a nova para todas as feiras dos dados reais (cópia, como em `verify-real-migration.mjs`) e mostrar as diferenças ao utilizador; ele aprova antes do lançamento.
- **O modelo novo esquece algo que um indicador antigo mostrava.** Coberto pelo teste de inventário (§7).
- **O painel lateral parte janelas que dependem da largura.** Lista explícita de janelas largas, varrimento a 1024 px com o painel aberto e interruptor para voltar atrás.
- **Hábito da ficha comprida.** Separador "Ver tudo" e memória do separador escolhido.
- **Suposições do §1 contrariadas pelo uso real.** O input do utilizador é pedido antes do plano da v0.55 (a etapa que mais depende delas).
