# Stand Logistics v0.39.11 Desktop

## Competências & certificações

- A ficha do trabalhador passa a guardar competências técnicas e certificações.
- Cada certificação pode incluir entidade emissora, número/referência e data de validade.
- Certificações sem data são tratadas como permanentes.
- A lista de Trabalhadores mostra o estado das qualificações e permite filtrar certificações válidas, a caducar, caducadas ou em falta.
- A pesquisa global inclui competências e certificações.

## Planeamento qualificado

- Cada necessidade de equipa pode exigir competências e certificações específicas.
- A cobertura válida exige função compatível, disponibilidade no calendário e todos os requisitos técnicos.
- Uma certificação tem de permanecer válida até ao último dia operacional da Feira.
- Pessoas atribuídas que não cumpram os requisitos são sinalizadas e deixam de preencher a vaga.
- Sugestões de reforço são filtradas por função, competências e certificações válidas.
- Necessidades com a mesma função mas requisitos técnicos diferentes permanecem separadas para evitar falsas coberturas.

## Arquitetura

- Novo `public/modules/workforce-qualifications.js`.
- Novo `public/styles/workforce-qualifications.css`.
- Dados continuam guardados nos payloads genéricos dos trabalhadores/Feiras; schema SQLite permanece em 3.
