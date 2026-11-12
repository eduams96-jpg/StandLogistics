# Nota v0.36.2

No **Electron Desktop**, o login e o multiutilizador estão temporariamente **em pausa**. A aplicação abre em modo local automático no PC principal. A infraestrutura descrita abaixo permanece disponível para uma futura reativação.

# Acesso noutro PC / telemóvel

## Mesma rede Wi-Fi / LAN

Abre **Definições → Acesso local / rede** e usa um dos endereços LAN apresentados.

O PC principal tem de:
- estar ligado;
- ter o Stand Logistics a correr;
- permitir a ligação na firewall do Windows.

## Fora da rede local

A recomendação é usar **Tailscale** nos dois dispositivos. Quando o servidor deteta um IPv4 Tailscale, mostra-o identificado nas Definições.

Não abras diretamente a porta 3030 para a Internet através do router.

## Utilizadores

Cria utilizadores separados em **Definições → Utilizadores**.

Perfis:
- Admin;
- Editor;
- Consulta.

Evita partilhar a password de Administrador entre várias pessoas.
