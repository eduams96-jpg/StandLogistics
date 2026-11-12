# Changelog — v0.30.9 Lite

## Objetivo

A v0.30.9 é uma ronda de endurecimento. Em vez de acrescentar módulos de negócio, foi preparada para uso prolongado e recuperação segura.

## Saúde do Sistema

Nova área em **Definições** com diagnóstico automático de:
- integridade SQLite (`PRAGMA integrity_check`);
- relações órfãs entre Feira, Projeto, Trabalhador, Fornecedor, Custo e Fatura;
- anexos cujo ficheiro físico desapareceu;
- diferenças de tamanho entre metadata e disco;
- Feiras concluídas sem snapshot;
- possíveis Trabalhadores duplicados;
- possíveis Fornecedores duplicados;
- contagem por tipo de dados;
- tamanho da base;
- tamanho dos ficheiros;
- número de backups;
- dimensão do audit log.

## Recuperação por backup

Os backups existentes aparecem em **Definições** e podem ser restaurados.

Antes de restaurar:
1. é criado automaticamente um novo backup de segurança do estado atual;
2. o backup escolhido é validado com `integrity_check`;
3. os ficheiros são preparados numa pasta temporária;
4. a base SQLite é restaurada numa transação;
5. a pasta de ficheiros é trocada apenas depois da restauração da base;
6. é executado novo diagnóstico.

Depois do restauro é necessário voltar a fazer login porque as sessões são deliberadamente limpas.

## Stress de 3 anos

Foi criado e executado um cenário sintético com:
- 150 trabalhadores;
- 108 Feiras;
- 324 Projetos;
- 1 512 atribuições de equipa;
- 648 viagens;
- 3 024 tarefas;
- 1 512 requisitos;
- 648 linhas de orçamento;
- 2 160 custos;
- 450 documentos;
- 30 ficheiros físicos.

Resultados no ambiente de teste:
- geração da massa de dados: ~733 ms;
- backup completo: ~18 ms;
- restauro: ~226 ms;
- ciclo total: ~1.19 s.

O teste introduziu ainda propositadamente:
- Projeto órfão;
- trabalhador inexistente numa equipa;
- fatura ligada a custo inexistente;
- ficheiro físico desaparecido;
- trabalhador com nome duplicado.

O diagnóstico detetou **4 problemas bloqueantes e 1 aviso**. Depois da limpeza voltou a estado íntegro.

## Backup → destruição → restauro

O teste:
1. guardou o estado completo;
2. apagou famílias inteiras de registos;
3. apagou um ficheiro físico;
4. restaurou o backup;
5. comparou as contagens por tipo;
6. comparou o hash do ficheiro restaurado.

Resultado: contagens e ficheiro recuperados corretamente.

## Ciclo de Feira

Também foi repetido no dataset pesado:
- encerrar;
- criar snapshot;
- reabrir.

Resultado: PASS.
