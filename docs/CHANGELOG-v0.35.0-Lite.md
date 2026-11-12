# v0.35.0 Lite — Instalação, atualizações e migrações internas

## Instalação Windows

`INSTALAR-STAND-LOGISTICS.bat` instala por defeito em `%LOCALAPPDATA%\Stand Logistics`, cria as pastas locais e o atalho no Ambiente de Trabalho.

## Atualização segura

`ATUALIZAR-STAND-LOGISTICS.bat` permite selecionar o ZIP da versão nova e:

1. encerra corretamente o servidor;
2. preserva `data`, `backups`, `runtime` e configurações locais;
3. cria uma cópia de segurança dos dados;
4. cria snapshot do programa para rollback;
5. valida que o ZIP contém uma aplicação Stand Logistics;
6. substitui apenas os ficheiros de programa;
7. guarda histórico em `data/update-history.json`;
8. volta a iniciar o programa.

## Schema interno

Foi criado o registo `app_migrations` e o Stand Logistics passa a aplicar migrações internas versionadas no arranque. Nesta versão são criados índices adicionais de auditoria, relações operacionais e anexos.

A interface de Definições mostra versão, schema e histórico de atualização disponível.
