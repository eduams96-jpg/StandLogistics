# Arquitetura Desktop

## Processos

### Electron main
`desktop/main.cjs`

Responsável por:
- janela;
- single instance;
- iniciar/parar backend;
- logs do Desktop;
- políticas de navegação externa;
- disponibilizar integrações mínimas através do preload.

### Renderer
A interface existente continua em `public/`, servida apenas pelo backend local.

O renderer não tem acesso direto ao Node:
- `nodeIntegration: false`;
- `contextIsolation: true`;
- `sandbox: true`.

### Backend
`app/server.mjs` corre num processo separado usando o próprio executável Electron com `ELECTRON_RUN_AS_NODE=1`.

Não existe dependência de uma instalação externa do Node.

## Persistência

`%LOCALAPPDATA%\Stand Logistics\data`

Contém SQLite, anexos, estado de atualização e configurações de SMTP.

`%LOCALAPPDATA%\Stand Logistics\backups`

Contém os backups.

`%LOCALAPPDATA%\Stand Logistics\updates`

Contém pacotes temporários e snapshots de rollback.

## Atualizações

O backend valida e faz staging do `.slupdate`.

O helper Desktop é copiado para `%TEMP%`, para poder substituir `resources/app` depois de o Electron ser fechado.

O helper não substitui:
- base de dados;
- anexos;
- backups;
- configurações do utilizador.
