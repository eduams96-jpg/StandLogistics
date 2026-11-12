# Instalação e atualização — v0.41.2 RC1

Preparação a partir de DEV-SL-001-R3 validada. Ainda não é uma entrega aprovada dos pacotes finais.

## Setup Windows

Executar `StandLogistics_v0.41.2_Setup.exe` com o mesmo utilizador Windows e pastas existentes. Programa: `%LOCALAPPDATA%\Programs\Stand Logistics`; dados: `%LOCALAPPDATA%\Stand Logistics`. Não extrair a fonte por cima dos dados. O Setup descarrega Electron (~118 MB), confere SHA-256 e confirma o arranque. O ZIP fonte serve para desenvolvimento/reprodução, não é o instalador.

O Setup instala o helper nativo/uninstaller corrigido. Bloqueios Win32 5/32 na substituição permitem novas operações por até cinco segundos, sucesso apenas pela operação real; persistência dá erro claro e preserva a original. Não matar processos externos nem alterar permissões para contornar o erro.

## Updates por versão

| Origem | Caminho efetivo |
|---|---|
| Instalação limpa | Setup |
| 0.40.2 original | Setup ou `launcher/Atualizar-v0402.bat` + `Transicao-v0402.ps1` + `StandLogistics_v0.41.2.slupdate` juntos, aplicação aberta |
| 0.41.0/0.41.1 | Definições → Atualizar aplicação, selecionar `.slupdate`; Setup por cima também é alvo da matriz |

Na 0.40.2, a transição usa a API e o helper originais e corrige o contexto de arranque sem substituir o executável original antes da operação. Não usar o botão antigo como equivalente ao caminho de transição. O pacote exige pelo menos 0.40.2.

O `.slupdate` substitui ficheiros da aplicação e o updater nela incluído. **Não atualiza o uninstaller nativo já instalado**; para receber essa correção usar Setup. Dados, configuração, backups e anexos são separados da pasta do programa. Rollback da aplicação não reverte os registos pessoais.

## Matriz, evidência e limites

QA final deve validar bytes RC1: instalação limpa, 0.40.2 construída da fonte original em runtime isolado (sem afirmar instalador histórico), e Setups publicados 0.41.0/0.41.1 ativos. Inclui preservação de registos/anexos, update real, rollback, falhas/interrupções e desinstalação. R3 passou gates independentes, mas isso não substitui aceitação dos pacotes 0.41.2.

0.40.0 fora da matriz por indisponibilidade da original e decisão registada da Direção, sem teste aprovado. Versão atualmente instalada pelo utilizador não confirmada. Testes com dados sintéticos; teste real do utilizador pendente. Relatórios antigos preservados como evidência histórica.

## Reprodução

`tools/build-release.ps1 -Destination <pasta>` com Node e Go disponíveis. Suite `node tools/run-suite.mjs`; auditoria `node tools/audit-source.mjs`; nativos/vet com GO111MODULE=off. Usar perfis, dados e instalações isolados e recursos sequenciais. Alterações RC1 limitadas a identificadores/documentação/notas do pacote; schema 3/interface/arquitetura preservados.
