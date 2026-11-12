# Stand Logistics v0.41.2 Desktop — candidato RC1

Aplicação Windows para gestão operacional de Feiras e Stands. Arquitetura modular, interface aprovada e schema 3 preservados. O modo Desktop continua sem login. Esta preparação aguarda validação dos pacotes finais; a entrega atual permanece v0.41.1.

## Instalar ou atualizar

O Setup `StandLogistics_v0.41.2_Setup.exe` instala ou substitui o programa mantendo as pastas e o utilizador Windows existentes. Descarrega o runtime Electron (~118 MB) e verifica o seu SHA-256; requer acesso a uma fonte de descarga disponível. Os dados permanecem separados do programa.

Nas versões 0.41.0/0.41.1, o caminho de update é Definições → Atualizar aplicação, selecionando `StandLogistics_v0.41.2.slupdate`. Para a 0.40.2 original, usar Setup ou a transição `launcher/Atualizar-v0402.bat` e `Transicao-v0402.ps1` junto desse pacote, com a aplicação aberta; o botão antigo tem limitações no contexto de arranque. O `.slupdate` atualiza a aplicação e o updater nela incluído, mas **não substitui o uninstaller nativo existente**. As correções do instalador/uninstaller chegam pelo Setup.

A matriz desta entrega abrange instalação limpa, fonte original 0.40.2 em runtime isolado e Setups publicados 0.41.0/0.41.1. A 0.40.0 foi retirada da matriz por indisponibilidade da versão original; não se afirma aprovação desse update. A instalação atual do utilizador não está confirmada.

## Correções preparadas nesta ronda

- Importação rejeita montantes inválidos com erro, preservando os dados, em vez de os converter silenciosamente em zero.
- O encerramento aceita processos do snapshot que já terminaram, sem erro PowerShell indevido.
- A substituição do programa recupera bloqueios Win32 5/32 até cinco segundos; bloqueio persistente termina com erro claro e preserva a instalação anterior. Não termina processos externos.

Ver `docs/CHANGELOG-v0.41.2-Desktop.md` e `docs/ATUALIZACOES-E-INSTALACAO.md`. QA independente da base R3 passou os gates disponíveis; os pacotes finais 0.41.2 ainda precisam dos critérios completos do guia, com dados sintéticos e limites registados. O teste real do utilizador permanece pendente. Relatórios anteriores são evidência histórica das respetivas versões.

## Compilar e testar

Com Node e Go disponíveis: `tools/build-release.ps1 -Destination <pasta>`. Suite: `node tools/run-suite.mjs`; auditoria: `node tools/audit-source.mjs`. Nativos: `go test ./desktop/updater ./desktop/installer` e `go vet ./desktop/updater ./desktop/installer`, com GO111MODULE=off. Os E2E usam Playwright e instalações/perfis isolados.

## Histórico da v0.41.0

A secção abaixo documenta a entrega anterior. Para os pacotes atuais usa as instruções acima.

# Stand Logistics v0.41.0 Desktop

Aplicação Windows Electron para gestão operacional de Feiras e Stands. O modo Desktop continua sem login, por decisão atual do projeto.




## v0.41.0 — estabilização operacional

Ronda de auditoria e correções com arquitetura modular e schema 3 preservados.

- Atualizador com diário durável, recuperação de interrupções, verificação de arranque e rollback automático com reinício da versão anterior.
- Setup Windows com instalação limpa e por cima, confirmação de arranque, recuperação pelo atalho e desinstalação que preserva os dados.
- Preparação de Feiras calculada pela mesma regra na interface e backend; critérios não aplicáveis e bloqueios críticos explícitos no dossier.
- Datas e horas nas fases, cobertura e conflitos de equipa, documentos associados, categorias orçamentadas e coerência de valores arquivados.
- Formulários essenciais protegidos contra duplo envio; erros preservam os campos e permitem repetir. Foco e ações do dossier corrigidos.
- Pesquisa sem dependência de acentos, perfis e vistas operacionais sem Feiras inativas, SMTP com prazos limite e automações protegidas contra sobreposição e reenvio incerto.
- Suite completa, E2E, simulação de três anos, soak de 30 minutos e testes reais de Setup/update/rollback. Evidência atual em `docs/validation-v0.41.0`.

**Se tens a v0.40.0, usa o Setup v0.41.0.** Para a v0.40.2 original, usa o Setup ou o ZIP de transição: o seu botão original não confirma corretamente o novo arranque. O `.slupdate` tem versão mínima 0.40.2. Consulta `docs/VALIDACAO-v0.41.0.md` e `docs/ATUALIZACOES-E-INSTALACAO.md`.

## v0.40.2 — auditoria integral e correção do updater
- Corrigido o fluxo real de atualização na interface: o módulo de Definições tinha perdido as funções de selecionar, validar, instalar e reverter pacotes `.slupdate` durante a modularização.
- O backend só encerra a aplicação depois de confirmar que o helper de atualização arrancou; se o Windows bloquear o helper, a aplicação permanece aberta e apresenta erro em vez de fechar sem atualizar.
- Corrigidas referências órfãs em navegação, Dados/Relatórios e detalhe de Feira (incluindo estados de viagem em massa e cálculo de preparação).
- Adicionado teste de integridade que instancia todos os módulos lazy e percorre o fluxo real de seleção/staging de atualização.
- Auditoria estática de todo o frontend sem referências inexistentes; syntax check de todos os ficheiros JS/MJS/CJS e `go vet`/build do updater e instalador.


## v0.40.1 — correções de Feiras e navegação

- `Modelos` deixa de ocupar espaço na coluna lateral e passa a ser aberto diretamente a partir de `Feiras`.
- Corrigido o indicador de preparação: uma Feira quase vazia deixa de poder aparecer artificialmente com 75%; Feiras sem conteúdo operacional aparecem como `Preparação por configurar` a 0%.
- O formulário de Feira volta a permitir data **e hora** para Antecipação, Montagem, Feira e Desmontagem, preservando registos antigos que tenham apenas data.
- Fases sem datas deixam de aparecer na Timeline; em particular, `Antecipação` só aparece quando estiver definida.
- `Necessidades planeadas da equipa` fica simplificado para Função + N.º de pessoas; competências/certificações deixam de ser exigidas neste fluxo.
- Corrigido `Gerir equipa`, que podia falhar depois da modularização por uma dependência de UI não injetada.
- Dossier/PDF abre a janela de forma síncrona no clique e preenche-a depois, evitando o bloqueio de popup pelo browser.
- `Novo custo` passa a oferecer as categorias já orçamentadas na Feira, mantendo `Outra categoria…` como exceção.
- `Adicionar ficheiro` ganha fluxo explicado, categorias consistentes, limite visível de 25 MB e mantém upload binário por streaming sem Base64.
- Legibilidade do detalhe de Feira foi reforçada (texto, Timeline, métricas, cartões, prioridades e formulário de fases).
- A duplicação de Feiras preserva as horas das fases.
- Novo smoke test protege estas correções; budgets de arranque continuam abaixo de 42 KB para `app.js` e 50 KB para o grafo JS inicial. Schema SQLite permanece 3; sem migração.


## v0.40.0 — consolidação da base

- Marco de consolidação depois da fase de dieta técnica e da revisão geral de UX: a base fica preparada para voltar a crescer sem reabrir o monólito anterior.
- Legibilidade mínima revista transversalmente: tabelas, KPIs, metadados, estados, Planeamento, Hoje, Feiras, Pessoas, Financeiro, Dados e Definições deixam de depender de texto microscópico; o modo compacto mantém densidade sem sacrificar informação essencial.
- Navegação ganha grupo `Sistema`, skip-link para teclado/leitores de ecrã e passagem de foco para o conteúdo quando a navegação lateral é usada por teclado.
- Login foca automaticamente o campo de email; estados de erro de página passam a oferecer `Tentar novamente` e `Voltar ao Hoje`.
- Servidor local endurecido com CSP, proteção anti-framing, `nosniff`, política de referrer/permissões e COOP; downloads individuais recebem os mesmos headers defensivos.
- Corrigida validação de caminhos estáticos para bloquear traversal/prefix-collision fora de `public`.
- Login em modo multiutilizador recebe throttling em memória após tentativas inválidas repetidas, com `Retry-After`; o modo Desktop local continua inalterado.
- Bundle CSS continua num único pedido e mantém marcadores das fontes modulares para auditoria/testes.
- Novos testes de fundação protegem legibilidade, acessibilidade, recuperação de erro, budgets JS, headers de segurança, traversal e throttling.
- `app.js` e grafo JS inicial permanecem abaixo dos budgets de 42 KB / 50 KB. Schema SQLite permanece 3; sem migração de dados.

## v0.39.35

- Revisão transversal da interface sem alterar os fluxos principais: nova camada de hierarquia, espaçamento, densidade e consistência visual.
- Navegação lateral ganha separação de grupos mais clara, estado ativo reforçado e melhor comportamento em menu recolhido/janelas estreitas.
- Cabeçalho passa a distinguir melhor ações primárias de controlos secundários, mantendo pesquisa/criação acessíveis nos breakpoints de desktop.
- Cabeçalhos de página, cartões e KPIs usam uma hierarquia tipográfica e de espaçamento comum, com KPIs responsivos por largura disponível.
- Toolbars passam a superfícies consistentes de filtros/ações; formulários alinham alturas, validação visual e indicação de campos obrigatórios.
- Tabelas melhoram leitura em listas extensas com foco de teclado visível, cabeçalho sticky, zebra subtil, hover/focus consistente e ações de linha mais compactas.
- Estados vazios, loading e erro recebem apresentação consistente; estados vazios úteis/positivos distinguem-se sem criar componentes novos no runtime.
- Modais passam a ter cabeçalho e ações sticky, scroll seguro em formulários longos e melhor comportamento em janelas pequenas.
- Login/primeiro arranque e responsive geral foram polidos; incluídos modos de contraste elevado/forced-colors sem introduzir dependências externas.
- Novo smoke test de UX protege a camada visual; `app.js` mantém-se abaixo de 42 KB e o grafo JS inicial abaixo de 50 KB. Schema SQLite permanece 3.

## v0.39.34

- Definições consolidadas num único workspace backend, reduzindo as leituras iniciais dessa página de 6 para 1.
- Downloads individuais de anexos usam tickets de utilização única e streaming direto do servidor, deixando de criar o ficheiro inteiro como Blob no renderer.
- Verificação documental no detalhe da Feira usa índice por trabalhador/tipo, removendo scans repetidos sobre todos os documentos.
- Ações repetidas no detalhe da Feira usam delegação de eventos no contentor, reduzindo handlers por linha/cartão; mudanças rápidas de estado enviam PATCH mínimo.
- Central de Ficheiros passa a renderização progressiva de 100 linhas, pesquisa pré-indexada e seleção persistente entre lotes.
- Cobertura documental na Central de Ficheiros usa índice pré-calculado em vez de pesquisas lineares repetidas.
- Preferências JSON do renderer usam cache local read-through, evitando JSON.parse repetido em navegação, filtros, favoritos e entidades recentes.
- Tempos reais de renderização por página são registados de forma lazy no buffer limitado de performance e apresentados nas Definições.
- Soak test alargado valida 900 leituras de workspaces com budgets de heap/RSS; novos testes protegem streaming, fan-out, DOM e orçamento do arranque.
- `app.js` mantém-se abaixo de 42 KB e o grafo JS inicial abaixo de 50 KB; schema SQLite permanece 3.

## v0.39.33

- Pesquisa em tabelas passa a usar índices normalizados pré-calculados, evitando reconstruir texto a cada tecla e tornando a pesquisa tolerante a acentos.
- Janela de renderização passa a adaptar o lote ao custo real das últimas renderizações, mantendo limites seguros entre 40 e 160 linhas.
- Cache curta por entidade reutiliza fichas GET recentes dentro do mesmo limite LRU já existente e é invalidada em qualquer escrita.
- Upload de anexos passa a usar streaming binário direto, evitando Base64 e a respetiva expansão de payload/memória; o endpoint antigo fica disponível por compatibilidade.
- Workspace de Trabalhadores deixa de enviar equipa e Feiras completas: o backend calcula apenas a próxima Feira necessária para cada trabalhador.
- Financeiro atualiza KPIs/resumo incrementalmente em alterações rápidas de estado quando filtros/ordenação não exigem reconstrução total.
- Definições mostram memória real do backend (RSS/heap) através de `/system/status` para diagnóstico em Windows.
- Instrumentação de performance mantém apenas 80 amostras e expõe budgets/estatísticas sem timers de background.
- Soak test de sessão longa valida crescimento limitado de heap/RSS após centenas de leituras de workspaces.
- `app.js` fica abaixo de 42 KB e o grafo JS inicial abaixo de 50 KB; schema SQLite permanece 3.

## v0.39.32

- Renderização progressiva nas tabelas maiores, reduzindo DOM inicial em listas extensas.
- Exportação continua a usar a vista filtrada completa, mesmo quando apenas parte das linhas está renderizada.
- Instrumentação leve de custo de renderização para diagnóstico interno.
- Índices por entidade em Trabalhadores e Documentação removem pesquisas repetidas O(n×m).
- Financeiro e Procurement usam mais delegação de eventos em vez de handlers por linha.
- LRU de páginas lazy reduzido para 6 instâncias para libertar vistas antigas mais cedo.
- Schema permanece 3; sem migração de dados.

## v0.39.31

- Workspaces passam a enviar resumos explícitos nas listas, evitando transportar notas, históricos e campos que a vista não utiliza.
- Trabalhadores recebe workers/equipa/Feiras projetados; a ficha mantém o registo completo, mas relações passam a usar payloads compactos.
- Fornecedores deixa de transportar custos, viagens, alojamentos e camiões completos para calcular KPIs: o backend devolve apenas estatísticas agregadas; a ficha recebe resumo + custos recentes.
- Financeiro, Viagens, Documentação e Comunicações reduzem payloads relacionados através de projeções específicas; Modelos deixa de carregar Trabalhadores sem utilização.
- Ações em massa passam a enviar patches mínimos em vez de devolver o objeto inteiro ao backend.
- Feiras, Projetos, Trabalhadores, Fornecedores e Viagens usam delegação de eventos nas tabelas, reduzindo handlers DOM em listas grandes.
- O registry de páginas lazy passa a usar um limite LRU de 8 instâncias; páginas antigas são descartadas e recebem `dispose()` quando aplicável.
- Novo teste de payload mede a diferença entre coleções brutas e workspaces compactos; cenário sintético pesado registou -98,8% em Trabalhadores e -99,5% em Fornecedores.
- Orçamento do renderer mantém-se abaixo de 43 KB para `app.js` e 51 KB no grafo JS inicial.
- Schema SQLite: 3 (inalterado); atualização incremental suportada a partir da v0.39.30.

## v0.39.30

- Leituras iniciais consolidadas em workspaces backend para Trabalhadores, Fornecedores, Capacidade, Financeiro, Viagens, Documentação, Modelos, Comunicações e Configuração inicial.
- Perfis de Trabalhador e Fornecedor passam a usar um único workspace dedicado, reduzindo round-trips e payloads não relacionados.
- Comunicações reduz as leituras de dados iniciais de 8 para 1; os restantes domínios consolidados passam igualmente a um único pedido de dados por abertura.
- Configuração inicial conta Trabalhadores, Fornecedores, Feiras e Modelos diretamente em SQL, em vez de carregar todas as linhas apenas para contar.
- As novas leituras recebem `AbortSignal` da página; ao navegar para outra área, pedidos pendentes deixam de continuar trabalho sem utilidade.
- Setup e Definições libertam explicitamente scope e referências locais no cleanup/dispose.
- Novos testes de integração e arquitetura protegem os workspaces, lifecycle e orçamento do grafo JS inicial.
- Schema SQLite: 3 (inalterado); atualização incremental suportada a partir da v0.39.29.

## v0.39.29

- `Hoje / Command Center` passa a consumir um único `/operations/today`, em vez de reconstruir a vista com snapshot operacional e pedidos de automações separados.
- A lista de `Feiras / Projetos` foi separada do detalhe pesado: abrir a listagem deixa de carregar o módulo completo de dossier operacional.
- O detalhe da Feira mantém workspace agregado e passa a receber lifecycle/cancelamento explícito em navegação.
- `Dados / Inbox` passa de 3 leituras iniciais para um único `/data/inbox`.
- Eliminação segura de Projetos consolidada em `/projects/bulk-delete-safe`: dependências são verificadas no backend numa passagem única, inclusive em seleção múltipla.
- O snapshot operacional deixa de manter payload expirado indefinidamente: a referência é libertada automaticamente após 30 s sem uso.
- O contexto secundário do Hoje cancela pedidos pendentes e remove o listener ao abandonar a página.
- Removido helper legado do Hoje que deixou de ter consumidores após a agregação no backend.
- Novos testes protegem separação lista/detalhe, lifecycle, workspaces agregados e orçamento de tamanho do núcleo.
- Schema SQLite: 3 (inalterado); atualização incremental suportada a partir da v0.39.28.

## v0.39.28

- Leituras operacionais consolidadas: o snapshot usado por Hoje/Planeamento/Equipa passa de 14 pedidos HTTP para 1 pedido `/operations/snapshot`.
- Compras & Faturas passa de 7 pedidos iniciais para um único `/procurement/workspace`, calculando o overview sobre o mesmo conjunto de dados no backend.
- O detalhe de Feira passa a usar `/fairs/:id/workspace`: 1 pedido no arranque frio e 1 pedido auxiliar quando já existe snapshot operacional quente.
- O workspace quente da Feira reutiliza Feiras, equipa, trabalhadores, documentos e disponibilidade já residentes no snapshot, evitando downloads duplicados.
- Qualquer escrita continua a invalidar o snapshot e a cache de registos, mantendo coerência imediata.
- Novo teste de integração protege a consolidação de pedidos e os modos full/aux do workspace da Feira.
- Schema SQLite: 3 (inalterado); atualização incremental suportada a partir da v0.39.27.


## v0.39.27

- Motor operacional e de planeamento retirado do arranque e carregado apenas quando necessário.
- Cache curta e limitada de registos para reduzir pedidos repetidos entre páginas, invalidada em qualquer escrita.
- Cache operacional libertável no logout e invalidada sem carregar o módulo apenas para o limpar.
- Removido código legado de recolha local de alertas que já não tinha consumidores.
- Proteção de arquitetura para manter o grafo JavaScript inicial abaixo de 51 KB.

## v0.39.26
- `Arquivo`, `Migração / Ficheiros`, `Modelos` e `Importação` saíram do `app.js` para módulos lazy próprios e passam a carregar apenas quando são necessários.
- `Criação rápida` e `Pesquisa global` passaram para `modules/command-ui.js`; o módulo só entra quando existe interação que o exige.
- O antigo conjunto de instâncias globais `...PageInstance` foi substituído por um registry central `getUiPage(...)`, reduzindo referências permanentes e concentrando o lifecycle das páginas lazy.
- O logout passa a libertar instâncias lazy e a limpar a cache de módulos do loader.
- Os payloads potencialmente grandes de Migração (`migrationPkg`) e Importação (`bulkImportState`) deixaram o estado global e são libertados quando se abandona a respetiva página.
- Corrigidas duas pontes entre módulos encontradas durante a limpeza: `Reabrir` no Arquivo e `Editar necessidades` na Capacidade voltam a invocar corretamente as ações de Feiras.
- `app.js`: 114 074 bytes → 54 208 bytes (-52,5%); face à v0.39.21, o núcleo caiu cerca de 86,0%.
- JavaScript inicial do renderer: 121 946 bytes → 62 312 bytes (-48,9%); mantém apenas 3 imports estáticos e 5 pedidos estáticos iniciais.
- O orçamento automático do `app.js` baixa para 68 KB, protegendo a redução contra regressões.
- Schema SQLite: 3 (inalterado); atualização incremental suportada a partir da v0.39.25.

## v0.39.25
- `Dados / Qualidade` e `Análises` saíram do `app.js` para `modules/data-reports-ui.js` e passam a carregar apenas quando são abertos.
- `Configuração inicial` e `Definições` saíram para `modules/setup-ui.js` e `modules/settings-ui.js`, também sob demanda.
- `app.js`: 153 341 bytes → 114 074 bytes (-25,6%); face à v0.39.21, o monólito já caiu cerca de 70,6%.
- JavaScript inicial do renderer: 161 778 bytes → 121 946 bytes (-24,6%); os imports estáticos caem de 4 para 3 e os pedidos estáticos iniciais de 6 para 5.
- `data-area.js` deixa de integrar o grafo inicial e só é importado pelo módulo de Dados quando necessário.
- A navegação passa a ter um lifecycle explícito: ao mudar de área, o scope anterior é cancelado e os callbacks de navegação pendentes são limpos.
- Leituras GET de Dados, Análises e Definições recebem `AbortSignal`; ao abandonar a página deixam de continuar trabalho sem utilidade e resultados obsoletos não substituem a página atual.
- A navegação fecha modais pendentes, reduzindo estados de interface órfãos entre áreas.
- Leituras abortáveis deixam de entrar no pool global de pedidos em voo, evitando reutilizar uma Promise já cancelada ao voltar rapidamente à mesma área.
- Novo teste de arquitetura impõe `app.js` abaixo de 115 KB, máximo de 3 imports estáticos e valida o lifecycle/cancelamento das páginas extraídas.
- Schema SQLite: 3 (inalterado); atualização incremental suportada a partir da v0.39.24.

## v0.39.24
- `Hoje` saiu do `app.js` para `modules/today-ui.js` e passa a carregar apenas quando é necessário.
- `Capacidade Anual` saiu para `modules/capacity-ui.js`, também sob demanda.
- Os helpers de `operational-ui`, `execution-polish` e `review-polish` deixaram de ser imports estáticos do renderer e são puxados apenas pelos domínios que efetivamente os utilizam.
- `app.js`: 178 678 bytes → 153 341 bytes (-14,2%); face à v0.39.21, o monólito já caiu 60,5%.
- JavaScript inicial do renderer: 203 912 bytes → 161 778 bytes (-20,7%); os imports estáticos caem de 7 para 4 e os módulos auxiliares estáticos de 25 234 para 8 437 bytes.
- O bloco fechado “Contexto secundário” do Hoje deixa de pedir Auditoria e Analytics em segundo plano; esses 2 pedidos só são feitos quando o utilizador abre o bloco.
- O `automations/status` obtido pelo Hoje passa a alimentar diretamente o badge, evitando um pedido duplicado após a navegação.
- A densidade visual deixa de ser reaplicada em cada mudança de página; só é aplicada no arranque/login ou quando o utilizador a altera.
- Novo teste de arquitetura impõe `app.js` abaixo de 155 KB, máximo de 4 imports estáticos e protege a hidratação tardia do Hoje.
- Schema SQLite: 3 (inalterado); atualização incremental suportada a partir da v0.39.23.

## v0.39.23
- Feiras & Projetos saem do monólito `app.js` para `modules/fair-project-ui.js` e passam a carregar apenas quando necessários.
- Planeamento & Equipa passam para `modules/planning-team-ui.js`; operações em massa passam para `modules/bulk-operations-ui.js`, também sob demanda.
- `app.js`: 285 979 bytes → 178 678 bytes (-37,5%) nesta ronda; face à v0.39.21, o monólito já caiu 53,9%.
- JavaScript inicial do renderer: 311 050 bytes → 203 912 bytes (-34,4%); face à v0.39.21, caiu 50,6%.
- O snapshot operacional passa a usar cache curta de 30 s, partilhando pedidos concorrentes e invalidando automaticamente em qualquer escrita.
- Ao abrir o detalhe de uma Feira com snapshot operacional quente, os pedidos `records` caem de 18 para 6, mantendo fallback completo quando não existe cache válida.
- Os pedidos estáticos iniciais mantêm-se em 9 e os imports JS estáticos em 7.
- Novo teste de arquitetura impõe `app.js` abaixo de 180 KB e protege os três novos domínios lazy e a reutilização do snapshot operacional.
- Schema SQLite: 3 (inalterado); atualização incremental suportada a partir da v0.39.22.

## v0.39.22
- Oito domínios completos saíram do monólito `app.js`: Trabalhadores, Fornecedores, Documentação, Viagens, Financeiro, Compras & Faturas, Automações & Alertas e Comunicação.
- Estes domínios passam a carregar apenas quando são abertos, através do loader lazy já introduzido na v0.39.21.
- `app.js`: 387 991 bytes → 285 979 bytes (-26,3%).
- JavaScript inicial do renderer: 412 710 bytes → 311 050 bytes (-24,6%).
- Os pedidos iniciais mantêm-se em 9; a melhoria desta ronda é sobretudo menos código transferido, analisado e mantido no arranque.
- Novo teste de arquitetura garante os oito domínios lazy e impõe um orçamento inferior a 300 KB para `app.js`.
- Schema SQLite: 3 (inalterado); atualização incremental suportada a partir da v0.39.21.

## v0.39.21
- Arranque mais leve: módulos de tabelas, planeamento, capacidade, qualificações, staffing, logística, compras e pesquisa passam a ser carregados apenas quando necessários.
- O grafo JS inicial desce de 21 imports estáticos para 7; os módulos estáticos associados descem de cerca de 124,8 KB para cerca de 24,7 KB.
- `Atividade / Auditoria` foi removida do monólito `app.js` e passou para `modules/activity-ui.js`, carregado sob demanda.
- Foi introduzido `modules/lazy-ui.js` como ponto único de cache/entrada para módulos de interface carregados dinamicamente.
- As 17 folhas de estilo continuam modulares no código-fonte, mas o runtime recebe um único `styles.bundle.css`, reduzindo os pedidos de CSS de 17 para 1.
- O badge de automações usa cache curta de 15 s e a configuração base cache de 30 s, com invalidação automática após alterações.
- Novo teste de arquitetura impede regressões no lazy-loading, no bundle CSS e nos caches de runtime.
- Schema SQLite: 3 (inalterado).


## v0.39.20
- Vista operacional da Feira deixa de mostrar cartões vazios dispersos; áreas sem dados são condensadas em **Ainda por configurar**, mantendo atalhos diretos de criação.
- A vista **Ver tudo** continua a mostrar todas as secções, incluindo vazias, para revisão/auditoria completa.
- Hoje passa a ordenar o mapa de Feiras por risco: críticas e em atenção aparecem antes das Feiras estáveis.
- Feiras estáveis fora da primeira vista deixam de competir visualmente com problemas reais e são resumidas no cabeçalho.
- Planeamento passa a mostrar o contexto dos filtros ativos em chips removíveis individualmente.
- Novo módulo `review-polish.js` e stylesheet dedicado; schema SQLite mantém-se em 3.
- Backend Desktop ganha fallback para o updater incluído em `desktop/bin`, tornando futuras atualizações mais resistentes a instalações antigas com o helper externo em caminho diferente.


## v0.39.18
- KPIs do **Hoje** passam a ser atalhos diretos para Feiras, Planeamento, Alertas e Viagens; pontos abertos levam diretamente ao Planeamento filtrado.
- Detalhe da Feira ganha navegação **anterior / seguinte** entre Feiras ativas, facilitando revisão sequencial sem voltar à lista.
- Financeiro passa a mostrar um resumo da **vista filtrada**, distinguindo orçamento, adjudicado, gasto e comprometido dos registos atualmente visíveis.
- Pedidos e Faturas mostram o contexto dos filtros ativos em chips removíveis individualmente, reduzindo dúvidas sobre porque uma lista está filtrada.
- Novo módulo `flow-polish.js` e stylesheet dedicado; schema SQLite mantém-se em 3.


## v0.39.17
- Hoje passa a carregar primeiro o núcleo operacional; Inteligência e Atividade são hidratadas depois num bloco secundário, reduzindo o tempo até à informação urgente.
- Feiras já representadas no mapa operacional deixam de ser repetidas no bloco “em operação hoje”.
- Compras & Faturas ganha “Tratar agora” com atalhos para pedidos/faturas em atraso, a vencer e pendências de fornecedores/estado.
- Fluxo por Feira em Compras torna-se acionável e abre diretamente os pedidos filtrados para essa Feira.
- Financeiro destaca Feiras acima do orçamento e custos comprometidos sem orçamento, com salto direto para o filtro respetivo.
- Ao abrir Planeamento, Compras ou Financeiro a partir do detalhe da Feira, o contexto/filtro da Feira é transportado automaticamente.
- Novo módulo `execution-polish.js` e stylesheet dedicado; schema SQLite mantém-se em 3.


## v0.39.16
- Custos ligados a faturas ficam protegidos contra alteração de estado ou eliminação direta; o estado é gerido pela fatura associada para evitar dessincronização.

- Ronda cirúrgica de polimento nos fluxos de Feira, Planeamento, Financeiro e Compras & Faturas.
- Custos podem alternar Adjudicado/Gasto diretamente na tabela, sem abrir modal.
- Pedidos podem mudar inline entre Aberto, Propostas recebidas e Fechado; adjudicados ficam bloqueados para evitar alterações inseguras.
- Faturas mudam de estado diretamente na linha e continuam a sincronizar o custo associado.
- Planeamento permite adiar tarefas/requisitos +1 dia diretamente no Foco agora e na vista Lista.
- Financeiro ganha KPIs clicáveis para filtrar custos, contador de resultados e limpeza de filtros.
- Detalhe da Feira reduz informação duplicada: o painel verde fica compacto quando não existem bloqueios e o resumo passa a mostrar contexto complementar.
- Novo módulo `workflow-polish.js` e stylesheet dedicado; schema SQLite mantém-se em 3.

## v0.39.15

- Escritas de registos e respetiva auditoria passam a ser atómicas através de savepoints SQLite, incluindo funcionamento seguro dentro de transações já existentes.
- Operações sensíveis de utilizadores e anexos passam também a agrupar mutação + auditoria na mesma transação lógica.
- Restore deixa de carregar tabelas inteiras para arrays JavaScript: a reposição é feita SQLite → SQLite via `ATTACH` + `INSERT ... SELECT`, reduzindo tempo e memória.
- Centro Operacional passa a indexar registos por Feira uma única vez, eliminando scans repetidos por cada Feira ativa.
- Saúde dos Dados reutiliza um snapshot único dos registos e usa `quick_check` no diagnóstico de rotina; o endpoint de Diagnóstico mantém `integrity_check` completo.
- Metadados de novos backups passam a guardar tamanho calculado para evitar rescans desnecessários da árvore de ficheiros.
- Novo teste de resiliência cobre auditoria atómica, savepoints aninhados, restore e os dois níveis de integridade.
- Schema SQLite mantém-se em 3.


## v0.39.14

- Ronda transversal de polimento visual e otimização de runtime, sem criar novas áreas.
- Pedidos GET idênticos em simultâneo são coalescidos enquanto estão em curso, evitando trabalho duplicado sem cache persistente.
- Pesquisas e filtros pesados passam a agrupar redesenhos por frame, melhorando fluidez em listas grandes.
- Navegação ganha indicador de progresso discreto, skeleton atrasado para evitar flashes e estado de erro com tentativa imediata.
- Formatação de moeda e datas reutiliza formatters em vez de os recriar repetidamente.
- Tabelas ganham melhor foco por teclado, scroll/overscroll, ferramentas sticky e melhorias de leitura em listas longas.
- Modais passam a focar o primeiro campo útil (ou autofocus), com cabeçalho mais estável e melhor comportamento em janelas pequenas.
- Barra operacional da Feira corrigida para respeitar o cabeçalho sticky em todas as larguras.
- Novo módulo `runtime-polish.js` e stylesheet dedicado; schema SQLite mantém-se em 3.

## v0.39.13

- Barra operacional persistente no detalhe da Feira com cobertura, documentos, pontos, viagens e alojamento.
- Ações rápidas na Feira para criar ponto, viagem, custo e ficheiro.
- Planeamento ganha **Foco agora**, com conflitos, atrasados, hoje e próximos dias ordenados por prioridade.
- Pesquisa global evolui para command palette com ações rápidas e navegação por teclado.
- Perfil Consulta deixa de receber comandos de escrita nas novas ações.
- Novo módulo `daily-ux.js` e stylesheet dedicado; schema SQLite mantém-se em 3.

## v0.39.12

- Capacidade Anual passa a ter três leituras: Carga anual, Matriz de competências e Escassez futura.
- Matriz cruza trabalhadores com competências e certificações, dando prioridade ao que terá procura nas Feiras futuras.
- Escassez futura calcula pico simultâneo por perfil técnico, pool qualificado e margem estrutural.
- Alertas de certificações a caducar destacam casos que comprometem Feiras já atribuídas.
- Detalhe de cada perfil escasso mostra Feiras, necessidade e gaps associados.
- Novo módulo `qualification-forecast.js` e stylesheet dedicado; schema SQLite mantém-se em 3.

## v0.39.11

- Competências técnicas e certificações passam a fazer parte da ficha do trabalhador.
- Certificações podem guardar entidade emissora, número/referência e validade.
- Necessidades de equipa por função podem exigir competências e certificações específicas.
- A cobertura de uma Feira só conta pessoas que cumpram função, disponibilidade e requisitos técnicos até ao último dia operacional.
- Reforços sugeridos passam a ser filtrados por função + competências + certificações válidas.
- Trabalhadores ganham coluna/filtro de Qualificações e pesquisa por competências/certificados.
- Novo módulo `workforce-qualifications.js` e stylesheet dedicado; schema SQLite mantém-se em 3.

## v0.39.10

- Necessidades planeadas de equipa por função em cada Feira.
- Cobertura automática: necessário vs. atribuído disponível, considerando indisponibilidades e sobreposições.
- Sugestões de reforço filtradas pela função compatível e disponibilidade no calendário.
- Função específica por atribuição à Feira, com edição rápida.
- Plano de equipa reutilizável em Modelos de Feira.
- Capacidade Anual passa a mostrar vagas reais por função quando existe plano definido.
- Novo módulo `staffing-planning.js` e estilos próprios; schema SQLite mantém-se em 3.


## v0.39.9

- Capacidade Anual redesenhada como área previsional de recursos.
- Percentagem de utilização estimada por mês e por trabalhador, combinando dias de Feira e indisponibilidades.
- Deteção de meses-pessoa em atenção e sobrecarga.
- Previsão de Feiras próximas sem equipa ou com pessoas atribuídas em conflito/indisponíveis.
- Sugestão de possíveis reforços livres no calendário, sem assumir competências/funções.
- Vista de capacidade livre nos próximos 30 dias e filtros persistentes.
- Novo módulo `capacity-planning.js` e estilos dedicados, reduzindo mais lógica do `app.js`.
- Schema mantém-se em 3.

## v0.39.8

- Planeamento transformado numa agenda operacional com resumo de Hoje, próximos 7 dias, atrasados e conflitos.
- Filtros de Planeamento persistentes por pesquisa, Feira, tipo e janela temporal.
- Ações rápidas na agenda: abrir o contexto e concluir tarefas/requisitos diretamente na lista.
- Equipa ganha a nova vista **Cobertura próxima**, com pessoas atribuídas, indisponibilidades, documentação em risco, conflitos e viagens pendentes por Feira.
- Filtro de Equipa por Feira e navegação direta para a próxima Feira/pessoa.
- Perfil Consulta deixa de receber ações de criação/edição de indisponibilidades.
- Planeamento e Equipa passam a usar `public/modules/planning-team.js` e `public/styles/planning-team.css`.
- Schema de dados mantém-se na versão 3.


## v0.39.7

- Vistas guardadas, ordenação e colunas configuráveis em Feiras, Projetos e Trabalhadores.
- Fornecedores convertidos para tabela configurável, com ações em massa para preferencial, arquivar e reativar.
- Pedidos & Propostas e Faturas com pesquisa, filtros, ordenação, colunas e vistas guardadas.
- Estado do separador Compras & Faturas preservado entre visitas.
- Nova modularização em `public/modules/procurement-tables.js`.
- Schema de dados mantém-se na versão 3.

## v0.39.5

- Documentação, Viagens e Financeiro ganham seleção e ações em massa.
- Novo sistema reutilizável de ordenação, escolha de colunas e vistas guardadas com filtros.
- Custos ligados a RFQ/faturas ficam protegidos contra eliminação em massa.
- Novos módulos `table-tools.js` e `logistics-tables.js`; schema permanece em 3.

## v0.39.4

- Ações em massa nas listas de Feiras, Projetos e Trabalhadores.
- Renderização dessas listas e controlos bulk extraídos para módulos próprios.
- Schema permanece em 3.

## v0.39.3

- Hoje ganhou fila “Faz agora” e Feira em foco.
- Detalhe da Feira ganhou preparação operacional e visão progressiva.
- UI operacional isolada em módulo próprio.

## v0.39.2

- Nova área única **Dados** com Caixa de Entrada, Qualidade, Importar, Ficheiros e Migração.
- Início da separação do frontend por domínio (`public/modules` e `public/styles`).
- Compatibilidade de rotas antigas preservada.

Polimento profundo da interface: design system consistente, navegação/cabeçalho refinados, tabelas e formulários mais legíveis, modais e feedback de carregamento melhorados e correções de acessibilidade. Sem alteração do schema.

## v0.39.0

- Centro Operacional com readiness por Feira e ações diretas.
- Fluxo de compras e financeiro Previsto → Adjudicado → Faturado → Pago.
- Histórico de propostas/preços por fornecedor e anexos em RFQ.
- Comparação entre edições de Feiras.
- Perfis reutilizáveis de mapeamento para importações reais.
- Simulação agressiva e testes de regressão.

Atualizações normais são instaladas em **Definições → Versão & Atualizações** através de ficheiros `.slupdate`. SQLite, anexos, backups e configuração ficam fora da pasta do programa.
