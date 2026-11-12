# v0.39.3 Desktop — Hoje acionável e Feira progressiva

## Hoje / Centro Operacional
- Nova fila **Faz agora** no topo, alimentada pelo Command Center e ordenada por severidade/prazo.
- Ações rápidas de abrir, concluir e adiar diretamente a partir da prioridade.
- Novo destaque **Feira em foco**, privilegiando operações críticas/que exigem atenção antes das restantes.
- Novo estado operacional global que resume se existem Feiras críticas, em atenção ou sob controlo.
- Os KPIs passam a ter papel secundário: primeiro aparecem decisões e ações, depois métricas.
- O bloco de alertas redundante foi reduzido a **A acompanhar**, mostrando apenas prioridades para além da fila principal.
- Mapa das Feiras ativas mantém o readiness, mas passa a funcionar como visão de portfólio e não como primeira decisão do utilizador.

## Detalhe da Feira
- Novo painel **Preparação operacional** com score e ações recomendadas por impacto.
- Bloqueios de equipa, documentação, alojamento, quartos, viagens, orçamento e pontos abertos passam a ter acesso direto à secção respetiva.
- Novo modo **Visão operacional** por defeito: mantém à vista o que interessa para executar a Feira.
- **Ver tudo** revela Timeline, dados base, contactos, ocorrências e camiões sem remover nenhuma funcionalidade.
- Cabeçalho simplificado: Operações em massa, Dossier e Editar ficam visíveis; ações menos frequentes passam para o menu **Mais**.
- Removida a numeração rígida das 14 secções para permitir ocultação progressiva sem saltos visuais estranhos.

## Arquitetura / manutenção
- Nova camada visual reutilizável em `public/modules/operational-ui.js`.
- Novos estilos isolados em `public/styles/operational-ui.css`.
- O `app.js` mantém a orquestração e handlers existentes, reduzindo o risco de uma refatorização estrutural demasiado agressiva.
- Atalho `Alt+D` passa a identificar corretamente a área unificada **Dados**.

## Compatibilidade
- Schema permanece na versão 3.
- Sem alterações destrutivas aos dados.
- Atualização direta suportada a partir da v0.39.2.
