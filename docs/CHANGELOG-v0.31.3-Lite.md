# v0.31.3 Lite

## v0.30.10 — Migração auditada
- ensaio real em base temporária;
- comparação ID a ID;
- comparação de payloads;
- reconciliação financeira;
- verificação de ficheiros por SHA-256;
- backups pré/pós migração.

## v0.31 — experiência Windows
- `Stand Logistics.vbs` como launcher silencioso;
- arranque sem consola;
- janela tipo aplicação via Microsoft Edge quando disponível;
- deteção de servidor já ativo;
- atalho do Ambiente de Trabalho com ícone próprio;
- encerramento controlado;
- ficheiro de controlo/PID;
- preflight antes do arranque.

## v0.31.2 — auditoria de paridade
- documento explícito do que já foi portado;
- diferenças ainda existentes face à v0.20.65;
- checklist para período de utilização paralela.

## v0.31.3 — segurança operacional
- backup marcado como saudável/não saudável;
- verificação completa de ficheiros por SHA-256;
- verificação semanal automática do último backup;
- último backup saudável visível nas Definições;
- botão “Abrir pasta de dados”;
- recuperação automática apenas em caso de corrupção SQLite no arranque;
- estado anterior preservado em `data/recovery`;
- teste de shutdown controlado.

## Limite desta fase
O período de utilização paralela não pode ser simulado: depende dos teus dados e do uso diário real.
A automação externa v0.32 continua deliberadamente desativada até sabermos quais os alertas/emails que realmente queres receber.
