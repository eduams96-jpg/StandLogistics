# Stand Logistics v0.41.1

Ronda de fiabilidade e coerência operacional após a v0.41.0. Schema 3 e dados preservados.

- Restauro transacional e recuperação de interrupções, incluindo a recuperação automática de uma base danificada.
- Restauro de backups saudáveis mesmo quando faltam anexos no estado atual; cópia anterior marcada como incompleta.
- Backups serializados, publicação atómica, validação SHA-256 e proteção do backup selecionado durante retenção.
- Caminhos Windows compridos suportados no fluxo da base, backup, verificação e restauro.
- Importações com validação de datas/referências/passageiros; erros visíveis e proteção contra pedidos duplicados.
- Formulários SMTP e utilizadores com repetição após falha e sem duplicar gravações.
- Base64 e caminhos Windows validados de forma coerente no backend e updater.
- Escolha automática de outra porta quando o arranque Desktop encontra uma colisão.

Validação completa em VALIDACAO-v0.41.1.md e validation-v0.41.1.
