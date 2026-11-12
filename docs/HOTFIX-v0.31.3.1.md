# Hotfix v0.31.3.1

Corrige o teste `preflight-recovery-smoke.mjs` no Windows.

O teste anterior terminava o servidor com `SIGTERM` e esperava apenas 500 ms. Em Windows isso podia deixar o processo/ficheiros WAL ainda em transição. Nessa situação, o SQLite podia recuperar pelo WAL e o teste concluía que faltava a pasta `data/recovery`, apesar de os dados terem sido recuperados.

O novo teste:
- usa o endpoint de encerramento controlado da própria aplicação;
- espera efetivamente pela saída do processo;
- remove WAL/SHM antes de introduzir corrupção artificial;
- confirma a cópia em `data/recovery`;
- volta a arrancar e confirma o registo restaurado.

Não altera a lógica normal dos teus dados; é uma correção do teste de recuperação em Windows.
