# Configurar email SMTP

## Windows — recomendado

Executa:

`CONFIGURAR-EMAIL.bat`

O assistente pede:
- servidor SMTP;
- porta;
- utilizador;
- remetente;
- tipo de TLS;
- password / App Password.

A password é guardada cifrada por **Windows DPAPI**, ligada ao utilizador Windows que fez a configuração.

Depois fecha e volta a abrir o Stand Logistics.

## Exemplos típicos

Microsoft 365 / Outlook empresarial costuma usar:
- servidor: `smtp.office365.com`
- porta: `587`
- TLS direto: Não (STARTTLS)

Outros fornecedores podem usar porta 465 com TLS direto.

## Configuração avançada

Também podes usar variáveis de ambiente:
- `STAND_SMTP_HOST`
- `STAND_SMTP_PORT`
- `STAND_SMTP_USER`
- `STAND_SMTP_PASS`
- `STAND_SMTP_FROM`
- `STAND_SMTP_SECURE`

As políticas do fornecedor podem exigir App Password, SMTP AUTH ou outras permissões. O Stand Logistics não contorna essas políticas.
