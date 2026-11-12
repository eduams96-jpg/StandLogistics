# v0.33.0 Lite — Multiutilizador, email automático e acesso remoto preparado

Inclui integralmente v0.32.0 e v0.32.1.

## Utilizadores e perfis
- **Admin**: acesso total, utilizadores, regras, backups e restauro;
- **Editor**: pode criar/editar dados operacionais, mas não gerir segurança/backups;
- **Consulta**: apenas leitura.

As permissões são validadas no servidor, não apenas escondidas na interface.

## Email SMTP no Windows
- `CONFIGURAR-EMAIL.bat` guia a configuração;
- password cifrada com Windows DPAPI para o utilizador atual;
- suporte para STARTTLS e TLS direto;
- envio manual pelo Centro de Comunicação;
- resumo automático diário de alertas, opcional.

Também é suportada configuração avançada por variáveis `STAND_SMTP_*`.

## Acesso em rede
- endereços LAN continuam visíveis nas Definições;
- endereços Tailscale (100.64.0.0/10) são detetados e identificados automaticamente;
- permite usar outro PC ou telemóvel ligado à mesma LAN/Tailscale.

## Segurança operacional
- backups/restauro apenas Admin;
- utilizadores só podem ser geridos por Admin;
- Consulta não pode criar, editar, eliminar ou disparar automações que alterem estado;
- Editor não pode gerir utilizadores ou restaurar backups.
