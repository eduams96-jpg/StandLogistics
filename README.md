# Stand Logistics

Aplicação Windows (Electron, PT-PT) para gestão operacional de feiras e stands: equipa, deslocações, transporte e carga, dinheiro (custos, compras e faturas), documentos, comunicação e alertas. Os dados ficam numa base SQLite local, separada do programa; as atualizações fazem-se dentro da aplicação com pacotes `.slupdate`.

**Versão atual: 0.93.0** — ver [Releases](../../releases) e `release-notes/` (um ficheiro por versão).

## Instalar e atualizar

- **Primeira instalação / máquina nova:** correr `StandLogistics_vX.Y.Z_Setup.exe` (instala em `Program Files (x86)\Stand Logistics`, pede permissão de administrador, descarrega e verifica o runtime Electron). Os dados ficam em `%LOCALAPPDATA%\Stand Logistics\data` e não são tocados pelo instalador.
- **Atualizar:** Definições → Atualizar aplicação → escolher o `StandLogistics_vX.Y.Z.slupdate`. A aplicação faz cópia de segurança antes e permite reverter.
- Cada release traz um `SHA256SUMS.txt` para verificar os ficheiros.

Mais detalhe em `docs/ATUALIZACOES-E-INSTALACAO.md` e `docs/INSTALADOR-E-UPDATES.md`.

## Estrutura

| Pasta | Conteúdo |
| --- | --- |
| `app/` | Servidor Node (rotas em `app/routes/`, base de dados, e-mail, automações) |
| `public/` | Interface (módulos ES em `public/modules/`, CSS em `public/styles/`) |
| `desktop/` | Casca Electron, atualizador e instalador em Go |
| `launcher/`, `*.bat` | Scripts de arranque/diagnóstico para a versão sem instalador |
| `tools/` | Build, release, auditorias e testes E2E |
| `tests/` | Suite de testes (smoke, unitários, E2E Playwright) |
| `docs/` | Arquitetura, backups, e-mail, recuperação; `docs/superpowers/` tem specs e planos do redesign |
| `release-notes/` | Notas de cada versão |

## Desenvolver

Requisitos: Node, Go (`GO111MODULE=off`) e PowerShell.

```powershell
npm install                      # playwright, prettier, pdf-lib
node tools/run-suite.mjs         # suite completa (~6 min + E2E); --fast salta os E2E
node tools/build-css-bundle.mjs  # depois de editar public/styles/*.css
go test ./desktop/updater ./desktop/installer
```

Nunca arrancar o Electron do projeto sem `STAND_DESKTOP_DATA_ROOT` apontado a uma pasta temporária: sem isso abre os dados reais do utilizador.

## Publicar uma versão

1. Escrever `release-notes/vX.Y.Z.txt`.
2. Árvore git limpa, memória livre suficiente e `node tools/release.mjs X.Y.Z` (sobe a versão, corre a suite, constrói e valida o `.slupdate`, faz commit e tag).
3. Setup, só quando for preciso: `tools/build-release.ps1` (gera `build/release/..._Setup.exe`; reescreve `desktop/installer/payload.zip`, que deve ser commitado).
4. `gh release create vX.Y.Z` com Setup, `.slupdate` e `SHA256SUMS.txt`.

O histórico de trabalho e decisões está em `ESTADO-PROJETO.md` (fora deste repositório, na pasta de projeto).
