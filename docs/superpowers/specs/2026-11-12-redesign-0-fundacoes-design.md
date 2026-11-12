# Redesign — Subprojeto 0: Fundações

Data: 12 de novembro de 2026 · Versão de partida: v0.51.0 · Versão de saída: v0.52.0

## 1. Enquadramento

O redesign profundo do Stand Logistics está dividido em subprojetos, cada um com spec → plano → implementação próprios:

0. **Fundações** (este documento) — rede de segurança técnica, sem mudanças visíveis.
1. Esqueleto novo — ficha da Feira organizada por fases (Orçamentar · Preparar · Montar · Feira · Desmontar/Fechar), painel único "o que falta", painel lateral em vez de janelas modais, menu reduzido.
2. Áreas sobre o esqueleto, uma por release: 2a Dinheiro, 2b Pessoas & deslocações, 2c Transporte & carga.
3. Páginas transversais e limpeza do CSS.

### Porquê as Fundações primeiro

- Não há controlo de versões: um refactor grande não tem forma de voltar atrás.
- Cerca de 66 dos 121 testes verificam o texto do código (`.includes(...)`): qualquer refactor parte testes sem partir comportamento, e erros reais passaram (ex.: `buildCostRubricsTable` em falta da v0.47 à v0.49).
- Os limites de bytes nos testes levaram a comprimir código em linhas de milhares de caracteres (`fair-project-ui.js`: 120 KB em 470 linhas) em vez de o partir.
- A restrição "dados existentes continuam a funcionar" não tem verificação automática contra dados reais.

### Objetivo e critério de sucesso

No fim, o subprojeto 1 pode partir e reorganizar ficheiros com confiança:
- cada alteração fica no histórico e pode ser revertida;
- os fluxos críticos são verificados como o utilizador os usa;
- a migração é verificada contra uma cópia dos dados reais antes de cada release;
- os testes incentivam módulos pequenos em vez de código comprimido.

A v0.52.0 sai pelo `.slupdate` normal **sem qualquer diferença visível** para o utilizador.

### Fora de âmbito

- Alterar o comportamento ou a interface da aplicação.
- Partir ou reformatar ficheiros existentes (fica para os subprojetos seguintes).
- Substituir os testes de texto existentes de uma só vez (ver secção 3).
- Remoto git, CI externa, Setup.exe.

## 2. Git e organização do repositório

- `git init` em `work/followup/StandLogistics_Development`, branch `main`, **sem remoto**.
- `.gitignore`: `node_modules/`, `build/`, `data/`, `backups/`, `updates/`, `tests/.tmp-*`, `*.db`, `*.log`, `tests/CURRENT-*.json`. Os `.slupdate` continuam em `outputs/` (fora do repositório).
- **Primeiro commit** = código da v0.51.0 tal como está, com tag `v0.51.0`. Antes do commit, confirmar que os ficheiros correspondem ao conteúdo de `outputs/StandLogistics_v0.51.0.slupdate`; diferenças são reportadas ao utilizador antes de continuar.
- Commits por passo lógico. Mensagens em PT-PT.
- `tools/release.mjs`:
  - recusa avançar se houver alterações por guardar (`git status --porcelain` não vazio);
  - depois de validar o pacote, cria a tag `vX.Y.Z`.
- **Branches:** um por subprojeto (`redesign/0-fundacoes`, `redesign/1-esqueleto`, …), junto ao `main` quando sai a release desse subprojeto. Correções urgentes saem do `main` enquanto um subprojeto está a meio.
- Esta spec e as seguintes ficam em `docs/superpowers/specs/` dentro do repositório. `ESTADO-PROJETO.md` continua na raiz (fora do repositório) como diário.

## 3. Testes de comportamento (servidor + browser)

### Ferramenta

- Playwright como dependência de desenvolvimento (`devDependencies`). Não entra no `.slupdate`; o `prepare-release.mjs` deve confirmar que nenhum ficheiro do Playwright vai no pacote.
- Chromium descarregado pelo Playwright apenas na máquina de desenvolvimento.

### Arranque

- Cada ficheiro de teste arranca o servidor real (`app/server.mjs`) numa pasta de dados temporária (`tests/.tmp-e2e-*`), numa porta livre atribuída pelo sistema (nunca a 3190), com `STAND_TEST_AUTOCREATE_ADMIN=1`.
- A pasta é apagada no fim (exceto com `STAND_KEEP_TEST_DATA=1`, como hoje).

### Estrutura

```
tests/e2e/
  helpers/server.mjs     arrancar/parar servidor, porta livre, pasta temporária
  helpers/session.mjs    iniciar sessão no browser e na API
  helpers/fixtures.mjs   criar feira mínima, trabalhador, fornecedor
  <fluxo>.e2e.mjs        um ficheiro por fluxo
  screens-sweep.e2e.mjs  varrimento dos ecrãs
```

### Fluxos críticos (primeira leva)

| # | Fluxo | Verifica |
|---|-------|----------|
| 1 | Criar feira | Nova Feira com recinto e horários → aparece em Feiras e em Hoje |
| 2 | Adjudicar camião | Com valor: custo na rubrica certa, alínea da Capa "Contratação e adjudicação de Camião efetuada" concluída, tarefa "Pedir matrícula…" criada. Com 0 €: recusado com a mensagem atual |
| 3 | Cotação de frete | Adjudicar → quadro preenchido com valor + sobretaxa → custo lançado com sobretaxa |
| 4 | Nova Deslocação | Voo + hotel + rent-a-car → adjudicação lança em Viagens / Hotel / Despesas de Mobilidade; passageiros "Por tratar" passam a "Emitida" |
| 5 | Quadro de quartos | Editar e gravar; soma dos `room.price` em `costAmount` |
| 6 | Duplicar edição | Com "Viagens & Alojamento": datas deslocadas pelo novo início, sem adjudicações nem valores |
| 7 | Apuramento de Custos | Imprimir e Exportar CSV não dão erro e mostram os totais certos |
| 8 | Resumo semanal | Pré-visualização mostra a feira e o que falta |

Cada fluxo usa a interface (cliques e formulários) e confirma o resultado também pela API, para não depender só do que aparece no ecrã.

### Varrimento dos ecrãs

- Abre os 19 ecrãs do menu e as janelas da ficha da Feira, a 1366×768 e 1024×768, com uma feira de demonstração preenchida.
- Falha se houver: erro de consola; scroll horizontal no documento; texto visível "undefined", "NaN" ou "(s)"; botão cuja largura é menor do que a do seu texto (rótulo cortado ou partido na vertical).
- A lista de ecrãs e janelas é lida do menu (`data-page`) e dos botões da ficha, não escrita à mão, para que ecrãs novos entrem automaticamente.

### Testes de texto existentes

- Ficam. Quando um subprojeto mexer no código que um deles verifica, o teste é apagado e o comportamento que protegia passa para um teste e2e ou de API. Este critério fica escrito no `tests/README.md` (novo).

### Execução

- `node tools/run-suite.mjs` corre tudo (testes atuais + e2e + estrutura).
- `node tools/run-suite.mjs --fast` salta os testes de browser.
- `tools/release.mjs` corre sempre a suite completa.
- Custo esperado: +1 a 2 minutos sobre os ~4 minutos atuais.

## 4. Verificação da migração com dados reais

- Comando `node tools/verify-real-migration.mjs`, também chamado pelo `release.mjs` antes de gerar o pacote.
- Passos:
  1. Localiza a base real: `STAND_DATA_DIR` se definido, senão a pasta de dados da instalação, senão `data/`. Copia `stand-logistics.db` com a API de backup do SQLite (cópia consistente) para uma pasta temporária fora do repositório.
  2. Fotografia "antes": contagem de registos por tipo; conjunto de ids; total de custos por feira e por rubrica; número de quartos, passageiros e anexos.
  3. Aplica as migrações do código atual à cópia, pelo mesmo caminho de uma atualização.
  4. Fotografia "depois" e comparação. Falha se faltar algum id, se mudar algum total de custos ou se algum registo deixar de ler como JSON válido.
  5. Abre cada feira pela API usada pela ficha e confirma que nenhuma devolve erro.
  6. Apaga a cópia.
- **Mudanças esperadas:** um subprojeto que funda ou renomeie campos declara-o em `tools/migration-expectations.json` (tipo, campo, regra). Sem declaração, qualquer diferença é falha. Nas Fundações este ficheiro fica vazio.
- **Relatório:** `tests/CURRENT-REAL-MIGRATION.json`, só com contagens e totais (sem nomes nem dados pessoais), fora do git.
- **Sem base real** (ex.: noutra máquina): o comando avisa e termina com sucesso; o `release.mjs` mostra o aviso em destaque no fim.

## 5. Limites de estrutura

Novo `tests/structure-budget-smoke.mjs`:

1. Nenhum módulo JS (`public/**`, `app/**`) acima de 800 linhas.
2. Nenhuma linha acima de 200 caracteres, exceto linhas que contenham um URL ou dados `data:`/base64.
3. JS de arranque (`app.js` + módulos importados estaticamente, de forma transitiva) abaixo do valor medido na v0.51.0 + 10%. O valor de referência fica gravado no próprio teste. Módulos carregados por `lazy-ui` não contam.
4. Sem dependências circulares entre módulos (grafo de imports relativos).

**Ficheiros antigos:** listados em `tests/structure-legacy.json` com o número de linhas e de bytes atuais. Enquanto estiverem na lista estão isentos das regras 1 e 2, mas não podem crescer em bytes. A lista só pode diminuir: o teste falha se um ficheiro for acrescentado a ela.

**Retirados no mesmo commit:** os limites de bytes existentes (`app.js` < 42 000, `fair-project-ui.js` < 125 000, `fair-list-ui.js` < 22 000, JS inicial < 50 100) nos testes onde estão.

**Formatação:** Prettier como dependência de desenvolvimento, com `.prettierrc` no repositório. Aplica-se só a ficheiros novos ou partidos; os antigos não são reformatados nas Fundações.

## 6. Ordem de execução

1. Git: `.gitignore`, verificação contra o `.slupdate` da v0.51.0, primeiro commit, tag `v0.51.0`, branch `redesign/0-fundacoes`.
2. Infraestrutura e2e (Playwright, helpers) + fluxo 1.
3. Fluxos 2–8.
4. Varrimento dos ecrãs.
5. `verify-real-migration.mjs`.
6. Limites de estrutura + lista de ficheiros antigos + remoção dos limites de bytes + Prettier.
7. Alterações ao `release.mjs` (git limpo, tag, migração real, suite completa) e ao `run-suite.mjs` (`--fast`).
8. Release v0.52.0: `release-notes/v0.52.0.txt` (nota: "Melhorias internas de fiabilidade; sem alterações visíveis"), `node tools/release.mjs 0.52.0`, junção ao `main`, registo no `ESTADO-PROJETO.md`.

## 7. Riscos

- **O código atual não corresponde exatamente à v0.51.0 publicada:** detetado no passo 1; o utilizador decide qual versão é a de partida.
- **Testes e2e instáveis (tempo de espera):** esperar por elementos/estados, nunca por tempos fixos; um teste que falhe de forma intermitente é corrigido antes de seguir.
- **Fluxos sem identificadores estáveis na interface:** podem ser acrescentados atributos `data-testid`. É a única alteração permitida ao código da aplicação neste subprojeto e não muda nada visível.
- **Erros reais descobertos pelos testes novos:** são registados e corrigidos num commit separado e mencionados nas notas da v0.52.0. Se a correção mudar algo visível, o utilizador é consultado primeiro.
