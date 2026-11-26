# v0.93 — segunda ronda de feedback (Programa.docx de 26/11) — desenho

Decisões marcadas **[minha]** são chamadas minhas; o utilizador aprovou as abordagens A das três áreas grandes e revê o resto no fim.

## Intenção
O utilizador usou a v0.92.0 e escreveu ~30 pontos em `Desktop\Programa.docx` (versão de 26/11 11:51). Quer:
- correções e acabamentos (parte 1);
- três páginas repensadas para serem mais práticas (parte 2): **Deslocações da Equipa** ("a parte mais importante do meu trabalho"), **Viagens/Transportes** ("coisas a ocupar demasiado espaço") e **Comunicação** (cada pessoa recebe a sua documentação por WhatsApp).

Sucesso = menos cliques e menos scroll nas tarefas do dia a dia, sem perder dados nem funcionalidades que já existem.

## Anti-objetivos
- Nenhuma perda/alteração destrutiva de dados existentes. Se o modelo mudar, os registos antigos continuam a abrir e a contar iguais.
- Não esconder informação que hoje existe sem caminho para lá chegar (vai para "⋯" ou para um separador, não desaparece).
- Não usar a API do WhatsApp Business (custo/burocracia) — decisão do utilizador.
- Setup.exe só no fim, se o utilizador o pedir (doc: "No final das correções").

## Parte 1 — Correções

| # | Ponto do documento | O que fazer |
|---|---|---|
| 1.1 | Arquivo: apagar feira arquivada | Botão «Eliminar» no Arquivo e nas feiras concluídas da lista, com `delete-confirm.js` (escrever o nome). Apaga a feira e os registos dela (ver decisão 10). |
| 1.2 | Modo escuro péssimo | Varredura de todas as páginas em escuro (screens-sweep com `prefers-color-scheme`/tema escuro); corrigir cores fixas → variáveis CSS. Critério: texto legível (contraste ≥ 4.5:1 no corpo) e nenhuma área branca/clara fora de impressões. |
| 1.3 | Seletor de base de dados em Sistema › Dados | Mostrar a pasta de dados atual e permitir escolher outra (Desktop: diálogo de pasta via IPC; grava em `desktop-config`/config dir e pede reinício). Valida que a pasta tem `stand-logistics.db` ou está vazia (cria nova). **[minha]** só no modo Desktop; no browser mostra só o caminho. |
| 1.4 | Pagamentos Pendentes: aspeto | Arrumar visualmente a página (cabeçalho compacto, tabela com totais por estado, cores de vencimento). |
| 1.5 | «Incluir faturas/adjudicações da app — isto o que faz?» | Texto de ajuda junto à caixa: "Junta à lista os pagamentos que a app já conhece (faturas por pagar e adjudicações sem fatura), além dos que escreves à mão." Renomear a caixa para «Mostrar também faturas e adjudicações da app». |
| 1.6 | Imprimir Mapa | Retirar «Stand Logistics · Todas as Feiras» e «MAPA PARA AFIXAÇÃO Impresso em …» quando o mapa é de Pagamentos Pendentes (o título passa a «Pagamentos pendentes · dd/mm/aaaa»). |
| 1.7 | PDF "fosco" | O mapa sai por `window.print` (`control-workbook-views.js`). Investigar o CSS de impressão (cores claras/cinzentas, opacidades, `print-color-adjust`, tamanho de letra) e, no Desktop, oferecer «Guardar PDF» direto por `webContents.printToPDF` (vetorial, `printBackground: true`). Verificar comparando antes/depois. |
| 1.8 | Análises: «Sinais de Inteligência Operacional — o que faz?» | Renomear para «Avisos para as próximas feiras» com uma frase que diz o que é (lista de riscos: orçamento ultrapassado, documentos a caducar, pessoas sem voo/quarto). Se a lista estiver vazia, mostra "Sem avisos" em vez do cartão grande. |
| 1.9 | Transportes: «Contexto & Ferramentas» mal se vê | Resolvido pela parte 2B (a barra desaparece). |
| 1.10 | Deslocações: preço por noite editável | Na tabela «Noite a noite», cada noite tem o preço por tipo editável (substitui o valor da tarifa só nessa noite). Guardado em `fair.hotelRates.overrides[AAAA-MM-DD][TIPO]`. |
| 1.11 | Taxa turística só durante X dias | Campo «Máx. noites com taxa» (vazio = todas) em `fair.hotelRates.taxMaxNights`; a taxa conta só as primeiras N noites de cada pessoa. |
| 1.12 | «De»/«Para» aprendem aeroportos | Lista de sugestões feita a partir de todos os `from`/`to` já guardados em viagens (servidor devolve valores distintos, mais usados primeiro) + catálogo por país das Definições. Componente de sugestões próprio (não `datalist` nativo — decisão da v0.91). |
| 1.13 | Demora a deixar inserir dados depois de fechar o formulário | Investigar (provável: foco preso/overlay do `modal-host` ou recarga completa do workspace ao fechar). Corrigir para que o quadro aceite escrita logo após fechar. |
| 1.14 | Caixas de inserção mal aproveitadas em largura | Resolvido pela parte 2A (cartões de voo com campos largos); no hotel/carro, campos com largura mínima pelo conteúdo. |
| 1.15 | Ida e Volta inseridas separadamente juntam-se no quadro principal? | Sim, na parte 2A: Ida e Volta são cartões separados; «Quadro final» junta tudo por pessoa. |
| 1.16 | Capa: sublinhas | Sublinha com o mesmo aspeto e colunas da linha mãe, recuada ~24 px, com traço guia à esquerda. |
| 1.17 | Capa: link | Botão pequeno só com ícone 🔗 na própria linha, junto de «DATA LIMITE»; sem link → ícone esbatido que abre o campo para colar. |
| 1.18 | Hoje: cores por importância | Datas: vermelho se atrasado, laranja ≤ 3 dias, normal depois; estados «Por fazer/Em curso/À espera» com cor; montantes acima do orçamento a vermelho. |
| 1.19 | Agenda não mostra tarefa de 07/12 | Causa: a página Hoje pede `days=7` (botões Hoje/3/7 dias); 01/12 cabe, 07/12 não. Acrescentar «30 dias» e pedir ao servidor o horizonte escolhido. **[minha]** por defeito 7 dias, a escolha fica memorizada. |

## Parte 2 — Páginas repensadas (abordagem A, aprovada)

### 2A. Deslocações da Equipa — voos por grupo
**Hoje:** um quadro com uma linha por pessoa e ~12 colunas (voo, data, de, para, horas, mala, valores), seguido de hotel e rent-a-car no mesmo cartão. Quem vai no mesmo voo repete os dados (há «Aplicar a todos»).

**Modelo:** não muda. Cada registo `travel` já tem `workerIds[]` e `passengerStatus{}` — um voo com várias pessoas. O quadro por pessoa da v0.92 é que gravava um registo por pessoa; passa a gravar um por voo.

**Ecrã:**
- Barra de resumo fixa no topo do cartão: pessoas, com ida, sem volta, quartos, total €.
- Separadores: **Voos · Hotel · Carro · Quadro final**.
- **Voos:** cartões, um por voo. Cada cartão: Ida/Volta, nº de voo, data, De → Para (+ escala), saída/chegada, companhia/agência, referência, preço por pessoa, mala, estado (cotação/adjudicado). Por baixo, as pessoas da equipa com caixas de marcar; o estado por pessoa (Emitida, etc.) fica num pequeno seletor ao lado do nome.
- Botões «+ Voo de ida», «+ Voo de volta», «Volta = inverso da ida» (cria os voos de volta com De/Para trocados e as mesmas pessoas), «Duplicar voo».
- Aviso visível de pessoas da equipa sem ida/sem volta (clicar marca-as no voo aberto).
- **Hotel** e **Carro**: o conteúdo atual (incluindo 1.10/1.11), noutro separador.
- **Quadro final:** vista só de leitura por pessoa (Ida · Volta · Hotel · Carro), igual ao «Quadro» atual na vista Ida+Volta, com clique para abrir o voo.
- Valores: total de voos = Σ (preço por pessoa × pessoas marcadas); a adjudicação continua por voo (mesma ligação a custos de hoje).

**Registos antigos:** voos com uma só pessoa aparecem como cartões de uma pessoa; dois registos iguais (mesmo tipo, data, voo, De/Para) **não** são fundidos automaticamente **[minha]** — aparece um botão «Juntar voos iguais» que o utilizador usa se quiser.

### 2B. Viagens e Transportes — uma lista agrupada por feira
- Cabeçalho: título + linha fina de números (ex.: "2 viagens · 0 por tratar · 2 confirmadas") + ação principal + menu «⋯» (Colunas, CSV, Excel, vistas guardadas, Cronograma de Frotas).
- Uma só barra: pesquisa, feira, estado e chips de tipo.
- Lista agrupada por feira: o cabeçalho de cada grupo tem nome, datas e os avisos que hoje estão na tabela «Por feira» (sem ida, sem volta, sem alojamento/quarto; em Transportes: sem matrícula, avisos). A tabela «Por feira» e os 4 cartões de números desaparecem.
- Transportes: Plano de Carga, Cotações (n), Danos CMR (n) passam a botões no cabeçalho; a barra «Contexto & Ferramentas» desaparece; a coluna «Feira» some dentro do grupo.
- «Por pessoa» (Viagens) mantém-se como alternativa de vista.

### 2C. Comunicação — pacote por pessoa
**Limitação:** `wa.me` só preenche texto; anexos têm de ser arrastados pelo utilizador. E-mail por SMTP pode levar anexos automaticamente.

- Novo separador na Comunicação: **«Pacotes por pessoa»** (o compositor atual fica como «Mensagem livre»).
- Escolhe a feira → lista da equipa da feira. Barra «Incluir para todos» com tipos: Cartão de embarque, Voucher hotel, Passe de feira, Info da feira, Planta do stand, Outros.
- Cada pessoa mostra os seus documentos encontrados (verde) e os que faltam (laranja), e pode tirar/pôr cada um.
- Associação automática: anexos com `worker_id` da pessoa; anexos de `travel`/`accommodation` onde a pessoa está em `workerIds` (se o registo tem várias pessoas e o anexo não diz de quem é, conta para todas **[minha]**); anexos da feira por categoria (planta, informação). **Info da feira** é gerada (datas, morada, horários de montagem, hotel e voos da pessoa).
- Ao carregar um anexo em viagem/hotel, perguntar **tipo** (lista acima) e **pessoa** (opcional) — `category` + `worker_id` já existem na tabela `attachments`.
- «Preparar» por pessoa: junta tudo num PDF (pdf-lib; imagens viram páginas) em `Desktop\Envios\<Feira>\<Pessoa>.pdf`, mostra o ficheiro no Explorador e abre o WhatsApp da pessoa com a mensagem preenchida. Botão «✉ E-mail» envia por SMTP com o PDF anexado (se SMTP configurado; senão rascunho .eml com anexo).
- Regista cada envio no Histórico (como hoje), com a lista de documentos incluídos.

## Abordagens consideradas
- 2A: **A voos por grupo** (escolhida) · B manter quadro por pessoa mais leve · C A + colar itinerário da agência (adiado).
- 2B: **A lista agrupada** (escolhida) · B só comprimir.
- 2C: **A pacote por pessoa** (escolhida) · B só texto · C WhatsApp Business API (rejeitada).

## Restrições conhecidas
- Orçamento de gzip do arranque quase cheio (~20900/20931): código novo entra em módulos carregados à preguiça, nunca em imports estáticos dos ficheiros de arranque.
- Testes: suite completa + E2E (Chrome); novos smokes por parte; atualizar os E2E do Quadro de Deslocações e das páginas Viagens/Transportes.
- A app não tem biblioteca de PDF. 2C precisa de juntar PDFs/imagens: acrescentar `pdf-lib` (JS puro, sem dependências nativas) do lado do servidor **[minha]**; confirmar que entra no pacote `.slupdate` (node_modules) e no teste de tamanho do pacote. A «Info da feira» é desenhada diretamente como página PDF com `pdf-lib` no servidor (funciona dentro e fora do Desktop).
- `release.mjs` exige git limpo, ~4.5 GB livres; notas em `release-notes/v0.93.0.txt`.

## Decisões depois da revisão do construtor [minhas]
1. **Preço por pessoa (2A):** o voo tem um preço por pessoa; cada passageiro pode ter um preço próprio opcional — o campo `passengerPrices{workerId: valor}` **já existe** nos registos `travel` (gravado pelo Quadro desde a v0.92); por omissão o do voo. Total = Σ preços dos passageiros marcados.
2. **«Juntar voos iguais»:** só aparece para registos com mesmo tipo, data, nº de voo e De/Para, **nenhum adjudicado nem com custo ligado**. Preços diferentes passam a `passengerPrices`; referência/notas diferentes são concatenadas. Registos adjudicados nunca são fundidos.
3. **Mudar pessoas num voo adjudicado:** o custo ligado é recalculado pelo mesmo caminho do servidor (`/api/adjudications/cost`) se não estiver faturado; se estiver faturado, a mudança é bloqueada com aviso (regra da v0.90: custos faturados nunca mudam por trás).
4. **Outros leitores de `travel`** (Hoje, Mala offline, clonar feira, Viagens «Por pessoa», «O que falta», `people/fairPeople`) já suportam `workerIds[]` com várias pessoas — devem ficar inalterados; o plano inclui um teste de regressão com um voo de 3 pessoas que passa por todos.
5. **Seletor de base de dados (1.3):** o Desktop guarda a pasta escolhida em `desktop-data-dir.json` na pasta raiz da app (junto de `desktop-network.json`); `desktop/main.cjs` lê-o ao arrancar e passa `STAND_DATA_DIR`. Atualizações `.slupdate` não tocam nesse ficheiro. Os `.bat` legados ficam como estão (usam a pasta por omissão).
6. **PDF (1.7):** gerar uma amostra «antes» do Mapa de Pagamentos com os dados de revisão; «Guardar PDF» (Desktop, `printToPDF`) fica ao lado de «Imprimir», não o substitui.
7. **Contactos (2C):** telefone e e-mail vêm da ficha do trabalhador (os mesmos que a Comunicação já usa para `{{telefone}}`/`{{email}}`); SMTP usa a configuração existente; `sendMail` passa a aceitar anexos (multipart/mixed). Sem SMTP, o servidor gera um .eml com o PDF anexado e o Desktop abre-o (`desktop:open-email-draft`). Fora do Desktop, «Preparar» descarrega o PDF em vez de o gravar em `Desktop\Envios`. `pdf-lib` só corre no servidor.
8. **Tipo/pessoa ao carregar (2C):** pedido nos carregamentos de viagem, hotel e documentos da feira. Anexos antigos sem `category`: os de `travel` contam como cartão de embarque, os de `accommodation` como voucher, os restantes como «Outros». A «Info da feira» tem campos fixos: feira, datas por fase, morada, voos e hotel da pessoa, contacto do responsável.
9. **Aeroportos (1.12):** novo endpoint do servidor com valores distintos de `from`/`to` (global, mais usados primeiro, máx. 200).
10. **Apagar feira arquivada (1.1):** não existe eliminação de feira em cascata — cria-se `DELETE /api/fairs/:id` (registos da feira via `deleteWithLinkedCosts`/`deleteRecord`, snapshots `fair_archive`, a feira); só para feiras concluídas/arquivadas; se houver custos faturados, a eliminação é bloqueada e mostra quais são.
11. **Agenda (1.19):** escolha guardada em `localStorage`; servidor limita `days` a 1–90.
12. **2B:** exportações CSV/Excel mantêm a coluna «Feira»; vistas guardadas que a escondiam continuam válidas (a coluna só se esconde no ecrã dentro do grupo).

## Deixado ao construtor
Ordem das tarefas, nomes de classes, divisão em ficheiros, layout fino dos cartões, e a técnica exata do PDF (1.7) depois de medir.
