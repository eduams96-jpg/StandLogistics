# Automações & Comunicação

## Como funciona o motor

O Stand Logistics sincroniza as condições operacionais com registos persistentes de automação. O mesmo problema não é criado repetidamente; é atualizado enquanto existir.

Quando a condição desaparece, o alerta é resolvido automaticamente. Um alerta resolvido manualmente mantém-se resolvido para essa ocorrência.

## Severidade

- **Crítico**: normalmente prazo já ultrapassado;
- **Alto**: muito próximo / situação operacional urgente;
- **Médio**: precisa de atenção, mas ainda há margem;
- **Baixo**: aviso antecipado.

## Email automático

Depois de configurar SMTP e ativar **Email automático** nas Regras, o sistema pode enviar um resumo diário com os alertas abertos.

O envio acontece enquanto o Stand Logistics estiver a correr. Não existe serviço cloud externo permanente nesta versão.

## Comunicação

O Centro de Comunicação não envia mensagens WhatsApp por automação. Gera o texto e abre o WhatsApp para o utilizador confirmar o envio.

Email pode funcionar de duas formas:
1. abrir o programa de email (`mailto:`);
2. envio SMTP direto, quando configurado.
