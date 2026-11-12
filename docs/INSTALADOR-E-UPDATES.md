# Instalador e atualizações

## v0.36.2 — modo Desktop local

Para corrigir uma instalação v0.36.0/v0.36.1 que esteja bloqueada no login, executa diretamente:

`StandLogistics-Setup-v0.36.2-Desktop.exe`

Não é necessário desinstalar primeiro. O Setup substitui apenas o programa e preserva `%LOCALAPPDATA%\Stand Logistics`. Ao abrir, o Electron cria uma sessão local automaticamente e não apresenta email/password.

Depois desta transição, as versões normais continuam a ser instaladas por ficheiro `.slupdate` através de **↻ Atualizar aplicação**.

A autenticação/multiutilizador fica em pausa no Desktop, mas a API continua protegida e a sessão automática só pode ser emitida localmente em modo Electron.

---

# Instalador e atualizações — Desktop

## v0.36.1

A aplicação principal é Electron e é instalada como uma aplicação Windows normal.

### Setup
`StandLogistics-Setup-v0.36.1-Desktop.exe`

Instala em `%LOCALAPPDATA%\Programs\Stand Logistics`.

Na primeira instalação, o Setup transfere o runtime Electron x64 e valida o respetivo SHA-256 antes de prosseguir. Os dados ficam sempre separados em `%LOCALAPPDATA%\Stand Logistics`.

### Primeiro arranque
Uma instalação nova não recebe uma password aleatória. A própria aplicação pede:

1. nome da empresa;
2. nome do administrador;
3. email;
4. password escolhida pelo utilizador.

A configuração inicial só pode ser criada localmente no PC onde o Stand Logistics está instalado. Depois da criação, a conta Admin fica sujeita à autenticação normal.

### Recuperação da v0.36.0
Se existir a situação específica da v0.36.0 em que foi criado `admin@stand.local`, o ficheiro `PRIMEIRO-LOGIN.txt` não existe e a instalação nunca foi realmente usada, a v0.36.1 converte-a novamente num primeiro arranque para o utilizador poder definir as próprias credenciais. Bases já utilizadas não são alteradas.

### Updates
As versões seguintes são distribuídas normalmente como `.slupdate` e instaladas dentro da aplicação.

O atualizador Desktop faz snapshot do código atual, cria backup dos dados, fecha a aplicação, aplica o pacote, reinicia e aguarda um sinal de arranque saudável. Se esse sinal não surgir, o snapshot anterior é restaurado automaticamente.

### Atualização do próprio runtime Electron
As atualizações `.slupdate` destinam-se ao código da aplicação. Uma futura troca importante da versão do runtime Electron pode exigir um novo Setup Desktop; os dados continuam separados e são preservados.
