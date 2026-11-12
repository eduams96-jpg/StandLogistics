# v0.39.1 Desktop — Polimento profundo da interface

## Interface global
- Sistema visual unificado com cores, superfícies, bordas, sombras e estados consistentes.
- Correção das variáveis de tema em falta nos componentes introduzidos na v0.39.
- Melhor hierarquia visual no cabeçalho, menu lateral, cartões, KPIs, tabelas e barras de ferramentas.
- Legibilidade reforçada em textos auxiliares, linhas de tabela, etiquetas e formulários.
- Estados hover, focus-visible, active e disabled consistentes em toda a aplicação.
- Melhor comportamento em janelas de largura média/estreita sem alterar os fluxos existentes.

## Navegação e utilização
- Menu lateral mais legível, com indicação ativa mais clara e tooltips/labels quando recolhido.
- Cabeçalho mais compacto e responsivo, mantendo Pesquisa, Novo, Favoritos e Alertas prioritários.
- Estado de carregamento visual em navegação entre áreas.
- Título da janela passa a refletir a área atualmente aberta.
- Navegação por teclado e atributos de acessibilidade reforçados.

## Modais e formulários
- Modais com contraste, profundidade e espaçamento melhorados.
- Clique no fundo fecha o modal, `Esc` continua disponível e o foco regressa ao controlo anterior.
- Contenção do foco por `Tab` dentro do modal.
- Campos, selects e textareas com foco e hover mais claros.

## Robustez
- Toasts consecutivos deixam de competir entre temporizadores.
- Estado ativo da navegação exposto com `aria-current`.
- Sem alterações ao schema SQLite (continua schema 3).
- Sem alteração destrutiva aos dados ou aos módulos operacionais.
