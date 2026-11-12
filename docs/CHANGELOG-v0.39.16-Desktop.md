# Stand Logistics v0.39.16 Desktop

## Polimento de fluxos
- Custos ganham mudança de estado inline entre Adjudicado e Gasto.
- Pedidos ganham estado inline seguro; registos adjudicados ficam bloqueados.
- Faturas ganham mudança de estado inline com sincronização do custo associado.
- Financeiro ganha filtros rápidos através dos KPIs, contador de resultados e botão Limpar.

## Planeamento
- Tarefas e requisitos podem ser adiados +1 dia no Foco agora e na vista Lista.
- O adiamento atualiza o prazo diretamente sem abrir o modal da entidade.

## Feira
- Estado sem bloqueios passa a painel compacto, removendo ruído visual.
- Resumo da Feira deixa de repetir Equipa/Viagens/Pontos e passa a mostrar Projetos, Ficheiros, Orçamento, Comprometido e distância até ao início operacional.

## Arquitetura
- Novo módulo `public/modules/workflow-polish.js` e `public/styles/workflow-polish.css`.
- Schema SQLite mantém-se em 3; upgrade direto suportado a partir da v0.39.15.

- Custos ligados a faturas ficam bloqueados para alteração/eliminação direta, evitando divergências com o estado da fatura.
