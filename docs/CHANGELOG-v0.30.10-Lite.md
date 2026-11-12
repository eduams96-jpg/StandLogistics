# v0.30.10 Lite — Migração auditada

- endpoint `/api/migration/audit`;
- comparação ID a ID entre origem e destino;
- deteção de registos em falta;
- deteção de payloads diferentes;
- comparação dos totais financeiros;
- reconciliação de binários por SHA-256;
- reconciliação do manifesto quando contém identificadores/hashes utilizáveis;
- diagnóstico de integridade após importação;
- backup automático pré-migração;
- backup automático pós-migração, distinguindo validada/atenção;
- interface de Migração com relatório pós-importação;
- `TESTAR-MIGRACAO-REAL.bat` para ensaiar um backup real da v0.20.65 numa base temporária sem tocar nos dados de produção.
