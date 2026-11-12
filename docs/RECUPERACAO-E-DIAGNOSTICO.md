# Recuperação e diagnóstico

## Onde está

Abre **Definições & Saúde do Sistema**.

## Verde / OK

Significa que:
- o SQLite respondeu `ok` ao `integrity_check`;
- não foram encontrados problemas bloqueantes nas relações;
- os ficheiros ativos referenciados pela base existem no disco.

Avisos amarelos podem existir sem bloquear o uso. Exemplos: possível duplicado humano ou Feira concluída sem snapshot.

## Restaurar um backup

1. Abre Definições.
2. Escolhe um backup.
3. Carrega em **Restaurar**.
4. Confirma duas vezes.

O programa cria primeiro um backup `pre-restore` do estado atual.

Depois do restauro tens de voltar a entrar.

## Se algo correr mal

Não apagues a pasta `backups`.

Cada restauro conserva o estado anterior como backup de segurança, pelo que podes voltar a uma versão anterior.

## Teste pesado

Para repetir a simulação de 3 anos executa:

`TESTAR-STRESS-3-ANOS.bat`

O teste usa uma base temporária e não toca nos teus dados reais.
