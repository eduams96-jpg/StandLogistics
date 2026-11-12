# v0.35.1 Lite — Instalador + atualizações integradas

## Instalação Windows

- Novo `StandLogistics-Setup-v0.35.1.exe`.
- Instala em `%LOCALAPPDATA%\Stand Logistics`.
- Cria atalhos no Ambiente de Trabalho e Menu Iniciar.
- Regista o Stand Logistics nas aplicações instaladas do Windows.
- Mantém dados existentes numa reparação/reinstalação.
- Se a instalação de destino estiver vazia, consegue detetar uma cópia portátil anterior no mesmo diretório do instalador ou no Ambiente de Trabalho e oferece copiar os dados.
- Prepara o runtime Node portátil; se não existir, usa o instalador oficial já existente no projeto.

## Atualizações como no Equilíbrio

- Botão lateral **↻ Atualizar aplicação**.
- A atualização é fornecida num único ficheiro `.slupdate`.
- O Stand Logistics valida o pacote antes de o disponibilizar para instalação.
- São verificados formato, versão, compatibilidade de schema, tamanho e SHA-256 de todos os ficheiros.
- A área **Definições > Versão & Atualizações** mostra versão instalada, pacote preparado, notas da versão, histórico e resultado do último processo.

## Segurança da atualização

Antes de atualizar:

1. é criado um backup normal da base e dos anexos;
2. o servidor encerra de forma controlada;
3. um helper independente cria um snapshot dos ficheiros do programa que serão substituídos;
4. apenas os ficheiros da aplicação são atualizados;
5. `data`, `backups`, `runtime`, `updates`, relatórios e configurações locais ficam protegidos;
6. o Stand Logistics volta a arrancar automaticamente.

Se a substituição falhar a meio, o helper repõe automaticamente o programa anterior. Depois de arrancar a nova versão, o helper espera ainda pelo `/api/health`; se a nova versão não ficar saudável dentro da janela de segurança, encerra-a, restaura o snapshot anterior e volta a arrancar a versão anterior.

## Rollback

Quando o schema continua compatível, a aplicação apresenta **↶ Voltar para vX**. O rollback substitui apenas o programa. É criado um novo backup dos dados antes de iniciar.

## Compatibilidade

A v0.35.1 é a versão de transição para o novo modelo. Depois de instalares esta versão pelo Setup, as versões seguintes deixam de exigir ZIPs completos: basta abrir o Stand Logistics e selecionar o `.slupdate` recebido.
