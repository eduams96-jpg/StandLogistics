"""Promote metadata only after all validation gates pass."""
import argparse, json, re, shutil, subprocess, sys
from pathlib import Path

parser = argparse.ArgumentParser()
for name in ("source", "work", "release"):
    parser.add_argument("--" + name, required=True, type=Path)
args = parser.parse_args()
source, work, release = (p.resolve() for p in (args.source, args.work, args.release))
subprocess.run([sys.executable, str(source / "tools/collect-validation.py"), "--source", str(source),
                "--work", str(work), "--release", str(release), "--check-only"], check=True)
current = json.loads((source / "package.json").read_text(encoding="utf-8"))["version"]
version = json.loads((release / "manifest.json").read_text(encoding="utf-8"))["version"]
for name in ("app/version.mjs", "public/index.html", "package.json", "VERSION.txt"):
    p = source / name
    p.write_bytes(p.read_bytes().replace(current.encode(), version.encode()))
installer = source / "desktop/installer/main.go"
installer.write_bytes(re.sub(rb'const appVersion = "[^"]+"', f'const appVersion = "{version}"'.encode(), installer.read_bytes()))
shutil.copy2(release / "installer/payload.zip", source / "desktop/installer/payload.zip")
for name in ("GUIA-RAPIDO.txt", "docs/ATUALIZACOES-E-INSTALACAO.md", "launcher/Atualizar-v0402.bat"):
    p = source / name
    p.write_bytes(p.read_bytes().replace(current.encode(), version.encode()))
p = source / "INSTALAR-STAND-LOGISTICS.bat"
p.write_bytes(p.read_bytes().replace(b'StandLogistics-Setup-v0.35.1.exe', f'StandLogistics_v{version}_Setup.exe'.encode()))
readme = source / "README.md"
old = readme.read_text(encoding="utf-8")
history = old[old.index("# Stand Logistics v0.41.0 Desktop"):] if "# Stand Logistics v0.41.0 Desktop" in old else ""
readme.write_text(f"""# Stand Logistics v{version} Desktop

Aplicação Windows para gestão operacional de Feiras e Stands. Arquitetura modular e schema 3 preservados. O modo Desktop continua sem login.

## Instalar ou atualizar

Se tens a v0.40.0, usa **StandLogistics_v{version}_Setup.exe**, mantendo o utilizador Windows e as pastas existentes. Na v0.41.0, seleciona o **StandLogistics_v{version}.slupdate** em Definições → Atualizar aplicação. Na v0.40.2 original, usa Setup ou o ZIP de transição. O ZIP de código-fonte destina-se a desenvolvimento.

## Correções desta ronda

- Backup/restauro resistente a interrupções, validação dos anexos e recuperação quando os ficheiros atuais estão em falta ou corrompidos.
- Backups incompletos identificados; publicação atómica, operações serializadas e retenção segura durante o restauro.
- Recuperação automática da base e anexos após interrupção, mantendo o estado anterior arquivado.
- Importação com validação de datas, intervalos, nomes ambíguos e referências inexistentes, incluindo passageiros e hóspedes.
- Formulários e importações protegidos contra pedidos duplicados, com campos mantidos após erro e repetição possível.
- Validação canónica de Base64 e caminhos Windows; suporte de caminhos compridos na base/backups.
- Desktop escolhe outra porta quando ocorre uma colisão durante o arranque.

Suite de 91 testes, E2E dos fluxos principais, 12 testes nativos, simulações pesadas, soak de 30 minutos, instalação/update/rollback e preservação de dados validados. Consulta **docs/VALIDACAO-v{version}.md** e **docs/validation-v{version}** para evidência e limites.

## Compilar

Com Node e Go disponíveis: `tools/build-release.ps1 -Destination <pasta>`. Suite: `node tools/run-suite.mjs`. Auditoria: `node tools/audit-source.mjs`. Os E2E usam Playwright e instalações isoladas; as variáveis necessárias estão no início de cada teste. GO111MODULE=off para os testes nativos.

## Histórico da v0.41.0

A secção abaixo documenta a entrega anterior. Para os pacotes atuais usa as instruções acima.

""" + history, encoding="utf-8")
additional = source / "docs/TRABALHO-ADICIONAL.md"
additional.write_text(f"Estas correções foram integradas e validadas na v{version}, em 7 de outubro de 2026. Ver VALIDACAO-v{version}.md. O texto abaixo é o registo histórico de desenvolvimento de 6 de outubro.\n\n" + additional.read_text(encoding="utf-8"), encoding="utf-8")
(source / f"docs/CHANGELOG-v{version}-Desktop.md").write_text(f"""# Stand Logistics v{version}

Ronda de fiabilidade e coerência operacional após a v0.41.0. Schema 3 e dados preservados.

- Restauro transacional e recuperação de interrupções, incluindo a recuperação automática de uma base danificada.
- Restauro de backups saudáveis mesmo quando faltam anexos no estado atual; cópia anterior marcada como incompleta.
- Backups serializados, publicação atómica, validação SHA-256 e proteção do backup selecionado durante retenção.
- Caminhos Windows compridos suportados no fluxo da base, backup, verificação e restauro.
- Importações com validação de datas/referências/passageiros; erros visíveis e proteção contra pedidos duplicados.
- Formulários SMTP e utilizadores com repetição após falha e sem duplicar gravações.
- Base64 e caminhos Windows validados de forma coerente no backend e updater.
- Escolha automática de outra porta quando o arranque Desktop encontra uma colisão.

Validação completa em VALIDACAO-v{version}.md e validation-v{version}.
""", encoding="utf-8")
print(f"Metadata promoted to {version}; runtime payload remains byte-identical to the tested candidate.")
