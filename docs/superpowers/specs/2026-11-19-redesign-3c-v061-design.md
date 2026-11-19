# Redesign 3c — v0.61: o que se vê (spec curta)

Decisões marcadas **[minha]** são chamadas minhas (o utilizador pediu para avançar sem perguntas); ficam para ele rever no fim.

## Intenção
Última etapa do redesign. A v0.60 arrumou o código sem mudar nada; a v0.61 trata do que se vê e se usa: CSS limpo, acessibilidade básica e os bugs "Para depois" acumulados. Termina com a revisão geral do redesign.

## Objetivos
1. Estilos em linha (`style="…"`, 718 ocorrências em `public/**/*.js`) passam a classes em `public/styles/*.css`, **só nos ecrãs**. Impressões (`fair-printables.js`, mapas, PDFs) e e-mails **ficam como estão** (precisam de estilo em linha).
2. Acessibilidade: separadores com `role=tablist/tab/tabpanel`, `aria-selected` e navegação por setas (Home/End); foco preso e devolvido ao abrir/fechar janelas e painel lateral (`modal-host.js`, `ask-dialog.js`); rótulos nos botões só com ícone.
3. Bugs "Para depois" das secções 33, 35 e 37 (lista no plano) e as notas `docs/superpowers/notes/2026-11-19-para-v061.md` (código morto, imports da fachada, `__pl` duplicado, reencaminhamentos de `detail.js`).
4. Orçamento do arranque: refazer a referência no início (a margem está gasta) e arrumar o resto.
5. Revisão geral do redesign com o utilizador no fim.

## Fora de âmbito / anti-objetivos
- Nenhuma mudança de comportamento nem de dados; nenhuma migração.
- Não tocar em impressões nem e-mails. Não mudar o aspeto de forma perceptível: **a prova é o screens-sweep + `snapshot-behaviour`** (HTML pode mudar só nos atributos `style`→`class`).
- Setup.exe **não** por defeito (decisão do utilizador de 2026-10-29: distribuição só por `.slupdate`); só se ele pedir na revisão.

## Abordagens
- **A. Tudo de uma vez por ficheiro** — rápido, mas revisão enorme e risco visual.
- **B. Por lotes, do mais denso para o menos, com fotografia de ecrãs antes/depois em cada lote** [minha escolha] — cada lote é pequeno, verificável e reversível; casa com o processo da v0.60 (subagente por tarefa + revisão).
- **C. Só os 10 ficheiros mais densos e deixar o resto** — barato, mas deixa a regra a meio.

Escolho B. Estilos dinâmicos (valores calculados em JS: larguras de barras, cores por estado) ficam em linha ou passam a variáveis CSS (`style="--w:42%"` + classe) **[minha]**.

## Regras de implementação
- Classes novas com prefixo da área (`fp-`, `mny-`, `trp-`…); CSS em `public/styles/*.css` + `node tools/build-css-bundle.mjs`.
- Um teste novo de contrato: nenhum `style="` estático nos módulos de ecrã, exceto lista explícita (impressões/e-mails/dinâmicos) **[minha]**. Substitui o `css-bundle-smoke` textual por um que verifica ligação do bundle e que as classes usadas existem.
- `snapshot-behaviour` contra a tag v0.60.1 (APIs: 0 diferenças).
- Antes do lançamento: git limpo, ≥ 3 GB livres, VM desligada; `release-notes/v0.61.0.txt`.

## Deixado ao construtor
Ordem exata dos lotes, nomes das classes, e como agrupar os "Para depois" por área.
