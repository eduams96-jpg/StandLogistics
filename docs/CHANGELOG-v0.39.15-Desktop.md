# Stand Logistics v0.39.15 Desktop

## Resiliência e integridade
- CRUD genérico usa savepoints SQLite para tornar alteração + auditoria uma única unidade atómica.
- Ações diretas sobre utilizadores e anexos seguem a mesma proteção.
- Crash stress: 30 mortes abruptas consecutivas terminaram com 0 registos sem auditoria e `integrity_check = ok`.

## Restore e memória
- Restore passa a copiar dados diretamente entre bases SQLite com `ATTACH` e `INSERT ... SELECT`.
- No dataset extremo (~103 mil registos / ~128 mil auditorias), um restore caiu de ~3,53 s e ~356 MB de pico para ~1,39 s e ~140 MB.
- Três restores consecutivos ficaram abaixo de ~283 MB de pico no teste repetido.

## Performance operacional
- Centro Operacional usa índices em memória por Feira em vez de filtrar todas as coleções para cada Feira.
- Saúde dos Dados deixa de analisar/parsing os mesmos registos duas vezes e usa `quick_check` no ecrã normal.
- `diagnostics()` mantém `integrity_check` completo para diagnóstico profundo.

## Compatibilidade
- Schema SQLite: 3 (sem migração).
- Upgrade suportado diretamente a partir da v0.39.14.
