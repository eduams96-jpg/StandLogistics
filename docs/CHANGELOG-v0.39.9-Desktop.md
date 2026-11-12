# Stand Logistics v0.39.9 Desktop

## Capacidade Anual previsional

- Nova leitura de utilização operacional estimada por trabalhador e por mês.
- Sobrecarga considera simultaneamente dias atribuídos a Feiras e dias de indisponibilidade.
- Resumo anual identifica picos, meses em atenção e capacidade livre.
- Feiras dos próximos 180 dias são analisadas para equipa em falta, sobreposições e indisponibilidades.
- Possíveis reforços são sugeridos apenas com base na disponibilidade do calendário; função e competências continuam a exigir validação humana.
- Detalhe mensal permite navegar rapidamente para trabalhador e Feira.
- Filtros de Capacidade persistem entre visitas.

## Arquitetura

- Novo `public/modules/capacity-planning.js`.
- Novo `public/styles/capacity-planning.css`.
- A lógica previsional foi retirada do bloco monolítico do `app.js`.

## Compatibilidade

- Schema de dados: 3 (sem alteração).
- Atualização direta suportada a partir da v0.39.8 Desktop.
