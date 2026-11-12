# v0.32.0 Lite — Motor de automações

## Motor persistente
- avaliação automática a cada 30 minutos enquanto o programa está aberto;
- botão **Verificar agora**;
- histórico persistente em `automation_event`;
- resolução manual;
- reabertura;
- adiar/snooze;
- resolução automática quando a condição deixa de existir.

## Regras cobertas
- Cartão de Cidadão / Passaporte a caducar;
- documentos adicionais a caducar;
- documentos obrigatórios por Feira;
- viagens por registar;
- viagens ainda `Por tratar`;
- alojamento em falta;
- tarefas próximas/vencidas;
- requisitos próximos/vencidos;
- RFQ perto do prazo/vencidos;
- faturas perto do vencimento/vencidas;
- orçamento a 90% ou ultrapassado.

## Horizontes
Por omissão: **45 / 30 / 15 / 7 dias**, configuráveis nas Regras.

## Interface
- sino no topo com contador;
- badge no menu Alertas;
- filtros por severidade, categoria e estado;
- resumo do motor e última execução.
