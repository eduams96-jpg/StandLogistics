# Stand Logistics v0.39.12 Desktop

## Matriz de competências

- A área Capacidade Anual passa a ter separadores para Carga anual, Matriz de competências e Escassez futura.
- A matriz cruza trabalhadores com competências e certificações registadas.
- As colunas são priorizadas pela procura das Feiras futuras e pela menor cobertura disponível.
- Certificações distinguem estado válido, a caducar, caducado e permanente.

## Escassez futura

- O sistema calcula o pico simultâneo de necessidade para cada perfil técnico no horizonte previsional.
- Compara esse pico com o número de trabalhadores tecnicamente aptos e apresenta a margem estrutural.
- Perfis críticos e em atenção são destacados antes de se transformarem em gaps de Feira.
- O detalhe de um perfil mostra as Feiras que geram a procura, necessidade e gaps existentes.

## Validades futuras

- Certificações a caducar são analisadas no horizonte de 240 dias.
- Casos em que a validade termina antes do fim de uma Feira já atribuída são marcados como bloqueantes.
- O alerta liga diretamente ao trabalhador afetado.

## Arquitetura

- Novo `public/modules/qualification-forecast.js`.
- Novo `public/styles/qualification-forecast.css`.
- O schema SQLite permanece em 3; não existe migração destrutiva de dados.
