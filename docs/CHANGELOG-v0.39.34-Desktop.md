# Stand Logistics v0.39.34 Desktop

- Definições: workspace único em `/ui/workspace/settings` para rede, diagnóstico, backups, SMTP, sistema e utilizadores.
- Anexos: download individual por ticket one-shot + stream direto, sem Blob completo no renderer.
- Feira: índice documental, delegação de eventos e PATCH mínimo para estados inline.
- Central de Ficheiros: render window de 100 linhas, pesquisa indexada, seleção persistente e delegação de ações.
- Renderer: cache read-through para JSON de preferências e medição lazy de duração por página.
- Diagnóstico: tempos médios/máximos de renderização visíveis nas Definições.
- Testes: 900 leituras no soak test prolongado e budgets permanentes de memória/arranque.
- Schema SQLite: 3 (inalterado); sem migração de dados.
