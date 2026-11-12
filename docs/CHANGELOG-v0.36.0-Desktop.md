# v0.36.0 Desktop — Electron

## Aplicação Windows real

- migração do shell anterior para Electron;
- janela própria do Stand Logistics;
- single-instance lock;
- backend Node executado internamente pelo runtime Electron;
- sem VBS/PowerShell/Node externo no uso normal;
- navegação externa protegida;
- `contextIsolation=true`;
- `nodeIntegration=false`;
- `sandbox=true` no renderer.

## Dados separados do programa

Programa:
`%LOCALAPPDATA%\Programs\Stand Logistics`

Dados:
`%LOCALAPPDATA%\Stand Logistics`

O Desktop reutiliza diretamente a base e os anexos da v0.35.x.

## Instalador

- Setup Windows x64;
- sem privilégios de administrador;
- instala por utilizador;
- atalhos Ambiente de Trabalho + Menu Iniciar;
- entrada normal em Aplicações instaladas;
- desinstalador;
- dados preservados na desinstalação;
- runtime Electron obtido no primeiro Setup e validado por SHA-256.

## Atualizador Desktop

- `.slupdate` continua a ser o formato normal;
- snapshot de `resources/app` antes da troca;
- dados fora da área atualizada;
- reinício automático;
- ficheiro de ready/health do Desktop;
- rollback automático se a nova versão não ficar saudável;
- rollback manual compatível continua em Definições.

## Email

- configuração SMTP passou a existir dentro da própria aplicação;
- password protegida pelo Windows/DPAPI.

## Compatibilidade

A API, SQLite, automações, ficheiros, fornecedores, finanças, relatórios e restantes módulos mantêm a lógica funcional da v0.35.1.
