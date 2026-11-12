# Acesso no telemóvel / casa e backups

## Telemóvel na mesma rede

Abre Stand Logistics no PC. Em **Definições** aparecem os endereços de rede, por exemplo `http://192.168.1.50:3030`.

No telemóvel, ligado ao mesmo Wi‑Fi, abre esse endereço. No primeiro arranque o Windows pode pedir autorização para a Firewall: permite em **redes privadas**.

## Acesso a partir de casa

A opção mais simples e segura é **Tailscale** no PC principal e no telemóvel/PC de casa. Não é necessário abrir portas no router. O PC onde está o Stand Logistics tem de ficar ligado.

## Backups

A base ativa é `data/stand-logistics.db`. Não recomendamos sincronizar diretamente este ficheiro com OneDrive enquanto o programa está aberto.

O programa cria snapshots seguros na pasta `backups`. Para ter também uma cópia no OneDrive/disco externo, executa `CONFIGURAR-BACKUP-EXTERNO.bat` e escolhe a pasta. A partir daí os novos snapshots são copiados para essa localização.
