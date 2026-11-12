# Stand Logistics v0.39.20 Desktop

## Objetivo
Ronda de consolidação técnica e de desempenho após a sequência de polimento operacional da série v0.39.

## Alterações
- Pesquisa global passou a pesquisar no backend local sob demanda, em vez de carregar previamente Feiras, Projetos, Trabalhadores, Fornecedores, Viagens, Custos, Faturas, Pedidos e Documentos completos para o browser.
- Pesquisa com debounce e limite de resultados para manter a Command Palette responsiva em bases grandes.
- Criação rápida abre imediatamente; Feiras, pessoas e fornecedores só são carregados quando a ação escolhida realmente precisa deles.
- Dashboard duplicado removido da navegação principal. A rota antiga continua compatível e redireciona para Hoje.
- Configuração inicial removida do menu principal depois do onboarding; continua acessível em Definições > Configuração base.
- Utilitários de formatação, datas, escaping e opções extraídos de `app.js` para `modules/core-ui.js`.
- Nova camada `search-ui.js` para debounce e apresentação dos resultados da pesquisa.
- Tokens visuais antigos/novos harmonizados para eliminar variáveis CSS indefinidas.
- Exportação de bundles de anexos passou a ser gerada em streaming no servidor, sem carregar todos os ficheiros em RAM ao mesmo tempo.
- Download de bundles usa ticket temporário, permitindo download direto pelo browser sem criar um Blob gigante no renderer.
- Ticket de download é aleatório, expira em 60 segundos e é de utilização única.

## Compatibilidade
- Schema interno: 3 (inalterado).
- Dados existentes: compatíveis.
- Atualização incremental suportada a partir da v0.39.19.
