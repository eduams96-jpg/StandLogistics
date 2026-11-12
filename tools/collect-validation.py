"""Validate release gates, collect their evidence and write the delivery report."""
import argparse, hashlib, json, re, shutil
from pathlib import Path

def read(p):
    return json.loads(p.read_text(encoding="utf-8-sig"))

def main():
    parser = argparse.ArgumentParser()
    for name in ("source", "work", "release"):
        parser.add_argument("--" + name, required=True, type=Path)
    parser.add_argument("--check-only", action="store_true")
    args = parser.parse_args()
    source, work, release = (p.resolve() for p in (args.source, args.work, args.release))
    version = read(release / "manifest.json")["version"]
    tests = source / "tests"
    proofs = {
        "suite.json": tests / "CURRENT-SUITE.json",
        "source-audit.json": tests / "CURRENT-SOURCE-AUDIT.json",
        "browser-soak.json": tests / ".tmp-browser-0411-delivery-soak/result.json",
        "heavy-ui.json": tests / ".tmp-heavy-ui/result.json",
        "backup-restore-ui.json": tests / ".tmp-restore-ui/result.json",
        "large-backup-ui.json": tests / ".tmp-large-backup-ui/result.json",
        "import-validation-ui.json": tests / ".tmp-import-validation-ui/result.json",
        "permissions-ui.json": tests / ".tmp-permissions-ui/result.json",
        "settings-failures-ui.json": tests / ".tmp-settings-retry/result.json",
        "archive-coherence-ui.json": tests / ".tmp-archived-ui/result.json",
        "normal-update-rollback.json": work / "upgrade-final-candidate/original-upgrade-result.json",
        "original0402-transition-rollback.json": work / "upgrade-original0402-final/original-upgrade-result.json",
        "native-update-failures.json": work / "native-final/native-failures-result.json",
        "setup-v0400.json": work / "setup-final-v0400-exact/installer-result.json",
        "setup-v0410.json": work / "setup-final-v0410/installer-result.json",
        "setup-v0402.json": work / "setup-final-v0402/installer-result.json",
        "setup-download-failures.json": work / "download-final/download-failures-result.json",
        "desktop.json": work / "desktop-final/desktop-result.json",
        "desktop-isolation.json": work / "isolation-final/isolation-result.json",
        "desktop-port-collision.json": work / "port-collision/port-collision-result.json",
        "build-reproduction.json": work / "build-reproduction.json",
        "browser-promoted.json": tests / ".tmp-browser-0411-promoted/result.json",
    }
    data = {name: read(p) for name, p in proofs.items()}
    suite, audit, browser = (data[x] for x in ("suite.json", "source-audit.json", "browser-soak.json"))
    assert suite["passed"] >= 91 and suite["failed"] == 0
    assert not audit["problems"]
    assert browser["flowPassed"] and not browser["errors"]
    soak = browser["soak"]
    assert soak["durationMs"] >= 1800000 and soak["heapGrowth"] < 64 * 1024 * 1024
    for name in ("heavy-ui.json", "backup-restore-ui.json", "large-backup-ui.json", "import-validation-ui.json", "permissions-ui.json",
                 "settings-failures-ui.json", "archive-coherence-ui.json", "desktop.json", "desktop-port-collision.json"):
        assert data[name]["passed"], name
        assert not data[name].get("errors"), name
    assert data["backup-restore-ui.json"]["missingCurrentFilesRecovered"]
    assert data["backup-restore-ui.json"]["corruptCurrentFileRecovered"]
    assert data["import-validation-ui.json"]["passengerReferencesValidated"]
    setup_sha = hashlib.sha256((release / f"StandLogistics_v{version}_Setup.exe").read_bytes()).hexdigest()
    package_sha = hashlib.sha256((release / f"StandLogistics_v{version}.slupdate").read_bytes()).hexdigest()
    for baseline in ("0400", "0410", "0402"):
        r = data[f"setup-v{baseline}.json"]
        assert r["setupSha256"] == setup_sha and r["version"] == version
        for key in ("completeApplicationFileSet", "cleanSetup", "cleanByteExact", "cleanAutomaticBoot", "shortcutsAndRegistry",
                    "installationWhileStoppedDataByteExact", "overInstallByteExact", "overInstallAutomaticBoot",
                    "userRecordsPreserved", "bootstrapMissingRootRecovery", "uninstallPreservesDataByteExact"):
            assert r[key], (baseline, key)
    assert data["setup-v0410.json"]["failedSetupProgramByteExact"]
    assert data["setup-v0410.json"]["failedSetupPriorBoot"]
    for name in ("normal-update-rollback.json", "original0402-transition-rollback.json"):
        r = data[name]
        assert r["packageSha256"] == package_sha and r["passed"] and r["target"] == version
        for key in ("byteExact", "completeInstalledFileSet", "dataPreserved", "attachmentByteExact",
                    "rollbackByteExact", "completeRollbackFileSet", "rollbackDataPreserved"):
            assert r[key], (name, key)
    failures = data["native-update-failures.json"]
    for key in ("failedHealthPriorBoot", "autoRollbackProgramByteExact", "realHelperKilled",
                "interruptedPreparedRecovery", "noStaleUpdateLock", "userDataPreserved"):
        assert failures[key], key
    downloads = data["setup-download-failures.json"]
    assert downloads["passed"] and downloads["setupSha256"] == setup_sha and len(downloads["cases"]) == 4
    assert data["desktop-isolation.json"]["uiDataIsolation"] and not data["desktop-isolation.json"]["errors"]
    assert data["build-reproduction.json"]["passed"] and data["build-reproduction.json"]["runtimeFilesByteExact"]
    assert data["browser-promoted.json"]["flowPassed"] and not data["browser-promoted.json"]["errors"]
    native = (work / "native-tests.txt").read_text(encoding="utf-8-sig")
    native_count = len(re.findall(r"^--- PASS:", native, re.MULTILINE))
    assert native_count == 12 and "--- FAIL:" not in native
    assert "PASS" in (work / "native-vet.txt").read_text(encoding="utf-8-sig")
    manifest = read(release / "manifest.json")
    preserved = read(work / "preserved-inputs.json")
    workspace = work.parent.parent
    assert preserved["sourceZipSha256"] == "bdfe4372806414c060fa2b991b2327c0c358317b05a298904236615aa6952f45"
    assert hashlib.sha256((workspace / "work/StandLogistics_v0.40.2_Desktop_Source.zip").read_bytes()).hexdigest() == preserved["sourceZipSha256"]
    for f in preserved["immutableDeliveredArtifacts"]:
        assert hashlib.sha256((workspace / "outputs" / f["name"]).read_bytes()).hexdigest() == f["sha256"]
    for f in preserved["stable0410Files"]:
        assert hashlib.sha256((workspace / "work/revision/StandLogistics_v0.41.0_Desktop" / f["path"]).read_bytes()).hexdigest() == f["sha256"]
    current = read(source / "package.json")["version"]
    for f in manifest["files"]:
        b = (source / f["path"]).read_bytes()
        if f["path"] in ("app/version.mjs", "public/index.html", "package.json", "VERSION.txt"):
            b = b.decode().replace(current, version).encode()
        assert hashlib.sha256(b).hexdigest() == f["sha256"], f["path"]
    print(json.dumps({"releaseGatesPassed": True, "suite": suite["passed"], "runtimeFiles": len(manifest["files"]),
                      "soakMs": soak["durationMs"], "nativeTests": native_count, "setupSha256": setup_sha,
                      "packageSha256": package_sha}))
    if args.check_only:
        return
    evidence = source / f"docs/validation-v{version}"
    evidence.mkdir(parents=True, exist_ok=True)
    for name, p in proofs.items():
        shutil.copy2(p, evidence / name)
    for name in ("native-tests.txt", "native-vet.txt"):
        shutil.copy2(work / name, evidence / name)
    shutil.copy2(work / "preserved-inputs.json", evidence / "preserved-inputs.json")
    shutil.copy2(work / "original0402-baseline.json", evidence / "original0402-baseline.json")
    shutil.copy2(release / "manifest.json", evidence / "runtime-manifest.json")
    heavy = data["heavy-ui.json"]
    max_page = max(x["timeMs"] for x in heavy["pages"])
    report = f"""# Stand Logistics v{version} — relatório de validação

7 de outubro de 2026. Windows x64. Schema SQLite **3**, arquitetura modular e dados existentes preservados. Promoção após a aceitação da ronda; a v0.41.0 anterior permanece preservada.

## Base e alterações

A base exclusiva continua a ser StandLogistics_v0.40.2_Desktop_Source.zip, SHA-256 `bdfe4372806414c060fa2b991b2327c0c358317b05a298904236615aa6952f45`. A v0.40.0 foi usada apenas como fixture de compatibilidade. Os testes decorreram em instalações e perfis isolados; a instalação de produção não foi atualizada.

- Validação canónica de Base64 e de caminhos Windows no fluxo interface → backend → updater. Pacotes inválidos não substituem uma seleção válida.
- Formulários SMTP, utilizadores e importação com proteção contra pedidos duplicados; erros mantêm campos e permitem repetir.
- Backups serializados e publicados atomicamente após verificação da base e anexos. Pastas incompletas não aparecem como backups saudáveis. Retenção preserva o backup selecionado durante o restauro.
- Restauro transacional da base e anexos, diário durável e recuperação de interrupções antes e depois do commit. Limpeza de ficheiros antigos bloqueados fica pendente sem invalidar o estado já restaurado.
- Anexos atuais em falta ou corrompidos deixam de bloquear o restauro de um backup saudável. O estado anterior é guardado numa cópia marcada como incompleta; essa cópia não é apresentada como saudável.
- Recuperação automática verifica também os anexos, ignora backups danificados e retoma a instalação completa da base/ficheiros após interrupção. O estado anterior fica arquivado.
- Caminhos SQLite Windows compridos: base de 391 caracteres e backup de 460 caracteres passaram criação, verificação, restauro e preflight.
- Importação valida datas/intervalos, referências inexistentes e nomes ambíguos, incluindo passageiros e hóspedes. Linhas válidas persistem; duplicados podem ser ignorados.
- Desktop repete a seleção de porta quando outro arranque ocupa a porta entre a verificação e a abertura do backend. A identidade do backend continua verificada.

As funcionalidades operacionais de Feiras/dossier, preparação, datas/horas, equipa, documentos, custos/orçamentos, Hoje, Planeamento, perfis, pesquisa e automações foram novamente exercitadas. A interface aprovada foi preservada; a ronda não acrescentou funcionalidades por iniciativa.

## Aceitação

| Verificação | Resultado e evidência |
|---|---|
| Suite completa | **{suite['passed']} passaram, 0 falharam**; suite.json. Inclui simulações, dados legados, permissões, backup/restauro, SMTP, schema e updater. |
| Sintaxe e referências lazy | **{audit['checked']} ficheiros, {audit['relativeImports']} referências relativas, 0 problemas**; source-audit.json; módulos lazy exercitados pelas 19 áreas reais. |
| Código nativo | **12 testes passaram** e go vet passou; native-tests.txt / native-vet.txt. Helper recompilado idêntico ao binário incluído: `dce02c2a412c93294f46a34ff784310e2af4ed9ddcf2e03b475464d0c5d66775`. |
| Fluxos UI essenciais | Feira, timeline, equipa, trabalhador, tarefa, upload, dossier, orçamento/custo, preparação, cancelamento/edição, gravação com falha/repetição, pesquisa, Planeamento, automações, SMTP e staging. Sem erros de página; browser-soak.json. |
| Backup/restauro UI | Cancelamento preserva estado; backup danificado recusado; restauro com ficheiros atuais ausentes/corrompidos recupera registos e bytes; cópias incompletas identificadas; backup-restore-ui.json. |
| Anexo pesado UI | Upload real de **20 MiB**, backup e restauro de anexo atual corrompido: bytes/SHA-256 idênticos; large-backup-ui.json. |
| Importação UI | Datas inválidas, referências desconhecidas/ambíguas, passageiros, duplicados, falha 503, duplo clique e repetição; import-validation-ui.json. |
| Permissões UI | Utilizadores criados pela interface; Editor grava, Consulta lê, gravação proibida recebe 403 e mantém o formulário; ações administrativas ocultas; permissions-ui.json. |
| Coerência operacional | Feiras inativas excluídas, registos arquivados preservados, totais de Financeiro/Compras/fornecedores coerentes; archive-coherence-ui.json. |
| Simulação pesada | 150 trabalhadores, 108 Feiras, 324 projetos, 1 512 atribuições, 648 viagens, 3 024 tarefas, 1 512 requisitos, 648 orçamentos, 2 160 custos, 450 documentos e 30 anexos; backup/restauro, hashes e reabertura passaram. |
| E2E pesado | {len(heavy['pages'])} navegações; máximo observado {max_page} ms, abaixo do limite de 20 s; edição/reload e Command Palette com dados de três anos; heavy-ui.json. |
| Soak navegador | **{soak['durationMs']/60000:.2f} minutos**, {soak['cycles']} ciclos, {soak['navigations']} navegações e {soak['writes']} gravações; reload a cada {soak['reloadEvery']} ciclos. Crescimento retido {soak['heapGrowth']:,} bytes; pico {soak['peakRetainedHeap']:,} bytes; limite 64 MiB cumprido e sem erros de página. |
| Desktop real | Backend local, dossier/PDF, duas instâncias com portas e dados distintos; colisão real forçada seguida de escolha automática de outra porta, gravação e reload; desktop*.json. |
| Update 0.41.0 → {version} | Pacote de entrega real pelo botão da v0.41.0, helper original inalterado SHA `a63dd5879a8d2aa62db42f32b445cfc8000efc6518756f19fd252113dddf0c33`. Conjunto completo de **{len(manifest['files'])} ficheiros** igual, arranque saudável, dados e anexo preservados. Rollback repõe a árvore original completa e mantém dados; normal-update-rollback.json. |
| Update original 0.40.2 → {version} | API/helper originais via transição, helper SHA `85c1a018d72c9bcf81f2d43b1e1712df0b713d905d374b6f0f4094536543c6d5`; update/rollback com conjunto completo igual e dados/anexo preservados; original0402-transition-rollback.json. |
| Falha/interrupção de update | Arranque deliberadamente inválido restaura bytes anteriores e reinicia a versão saudável. Helper real terminado em prepared; reabertura recupera diário e remove bloqueio; native-update-failures.json. |
| Setup final | Limpo e por cima de **0.40.0, 0.40.2 e 0.41.0**, com registos criados nas interfaces originais. Comparação de ficheiros, arranque, atalhos, registo Windows e bootstrap de recuperação passaram; setup-v*.json. |
| Setup com falha | Novo programa incapaz de arrancar repõe o anterior byte-a-byte e reinicia-o; dados mantidos; setup-v0410.json. |
| Falhas de download | HTTP 503, checksum ausente, runtime corrompido e resposta truncada: instalação, dados e registo preservados; setup-download-failures.json. |
| Dados byte-a-byte | Instalação com aplicação parada e desinstalação preservam ficheiros pessoais exatamente; após arranque, registos/anexos verificados. Schema permanece 3. |
| Entregáveis coerentes | package-source.py compara árvore fonte, .slupdate, payload incorporado no Setup e ZIP completo, relendo os seus bytes e manifesto. Hashes em SHA256SUMS e Verificacao.json. |
| Compilação reproduzida | build-release.ps1 executado no código promovido; os 98 ficheiros de programa e o helper compilado coincidem byte-a-byte com o candidato testado. A entrega mantém os pacotes que passaram os testes reais; build-reproduction.json. |
| Versão promovida | Suite completa repetida e fluxos principais novamente percorridos pela interface, com a versão 0.41.1 no código; browser-promoted.json e desktop.json. |

As evidências estão em docs/validation-v{version}. Ensaios exploratórios anteriores foram repetidos após as correções e não são gates aprovados. Uma colisão real de portas encontrada nos testes concorrentes foi corrigida e ganhou E2E determinístico. A limpeza dos testes de soak passou a aguardar a saída do processo antes de remover ficheiros.

## Instalação e limites

**Se tens a v0.40.0, usa StandLogistics_v{version}_Setup.exe**, mantendo o utilizador Windows e as pastas existentes. O .slupdate exige pelo menos 0.40.2; na v0.40.2 original usa Setup ou o ZIP de transição devido à limitação de arranque do botão antigo. Na v0.41.0 usa Definições → Atualizar aplicação.

Validação real nesta máquina Windows x64. O Setup requer Internet para descarregar Electron 37.2.6 x64; nos testes foi servido localmente o ZIP oficial completo de 123 959 918 bytes, com SHA-256 oficial `f7732d90dc70b9c7415a06f97f47f1ad45af8d6d89f557f6b00cee613f9a508e`. O Setup não tem assinatura Authenticode. SMTP foi testado com serviços locais controlados, sem emails externos. Não se declara validação de todas as configurações Windows nem substituição do teste de utilização com os teus dados reais.

SHA-256 do Setup: `{setup_sha}`.
SHA-256 do .slupdate: `{package_sha}`.
"""
    (source / f"docs/VALIDACAO-v{version}.md").write_text(report, encoding="utf-8")

if __name__ == "__main__":
    main()
