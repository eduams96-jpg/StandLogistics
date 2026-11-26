"""Package a validated release and verify source, update payload and embedded Setup payload."""
import argparse, base64, hashlib, json, shutil, zipfile
from pathlib import Path

def sha(data):
    return hashlib.sha256(data).hexdigest()

def main():
    parser = argparse.ArgumentParser()
    for name in ("source", "release", "output"):
        parser.add_argument("--" + name, required=True, type=Path)
    args = parser.parse_args()
    source, release, output = (p.resolve() for p in (args.source, args.release, args.output))
    version = json.loads((source / "package.json").read_text(encoding="utf-8"))["version"]
    update = release / f"StandLogistics_v{version}.slupdate"
    setup = release / f"StandLogistics_v{version}_Setup.exe"
    package = json.loads(update.read_text(encoding="utf-8"))
    assert package["version"] == version and package["schemaVersion"] == 3
    for item in package["files"]:
        data = (source / item["path"]).read_bytes()
        assert len(data) == item["size"] and sha(data) == item["sha256"], item["path"]
        assert data == base64.b64decode(item["dataBase64"], validate=True), item["path"]
    payload = release / "installer/payload.zip"
    assert payload.read_bytes() in setup.read_bytes(), "Setup does not embed expected payload ZIP"
    with zipfile.ZipFile(payload) as z:
        for item in package["files"]:
            assert sha(z.read("resources/app/" + item["path"])) == item["sha256"]
    assert (source / "desktop/installer/payload.zip").read_bytes() == payload.read_bytes()
    assert (source / "desktop/installer/main.go").read_bytes() == (release / "installer/main.go").read_bytes()
    excluded = {"build", "data", "backups", "updates", "node_modules", "__pycache__", ".git"}
    # Dependências de execução que o pacote leva (pdf-lib) também entram no ZIP de código.
    runtime = {item["path"] for item in package["files"] if item["path"].startswith("node_modules/")}
    files = []
    for p in sorted(source.rglob("*")):
        rel = p.relative_to(source)
        if p.is_file() and (rel.as_posix() in runtime or not any(part in excluded or part.startswith(".tmp") for part in rel.parts)):
            files.append((p, rel.as_posix()))
    manifest = [{"path": name, "size": p.stat().st_size, "sha256": sha(p.read_bytes())} for p, name in files]
    output.mkdir(parents=True, exist_ok=True)
    archive = output / f"StandLogistics_v{version}_Desktop_Source.zip"
    assert not archive.exists(), "Preserve an existing delivered ZIP"
    prefix = f"StandLogistics_v{version}_Desktop/"
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for p, name in files:
            z.write(p, prefix + name)
        z.writestr(prefix + "SOURCE-MANIFEST.json", json.dumps(manifest, indent=2))
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None
        assert set(z.namelist()) == {prefix + x["path"] for x in manifest} | {prefix + "SOURCE-MANIFEST.json"}
        for item in manifest:
            assert sha(z.read(prefix + item["path"])) == item["sha256"], item["path"]
    for artifact in (update, setup):
        target = output / artifact.name
        assert not target.exists(), "Preserve an existing delivered artifact"
        shutil.copy2(artifact, target)
        assert target.read_bytes() == artifact.read_bytes()
    report = source / f"docs/VALIDACAO-v{version}.md"
    report_out = output / f"StandLogistics_v{version}_Validacao.md"
    assert not report_out.exists()
    shutil.copy2(report, report_out)
    artifacts = [archive, output / update.name, output / setup.name, report_out]
    evidence = {"version": version, "schema": 3, "sourceFiles": len(files), "runtimeFiles": len(package["files"]),
                "sourceZipVerified": True, "sourceMatchesUpdateByteExact": True, "setupEmbedsExpectedPayload": True,
                "setupPayloadMatchesUpdate": True, "artifacts": [{"name": p.name, "bytes": p.stat().st_size,
                "sha256": sha(p.read_bytes())} for p in artifacts]}
    (output / f"StandLogistics_v{version}_Verificacao.json").write_text(json.dumps(evidence, indent=2), encoding="utf-8")
    (output / f"StandLogistics_v{version}_SHA256SUMS.txt").write_text("".join(x["sha256"] + "  " + x["name"] + "\n" for x in evidence["artifacts"]), encoding="utf-8")
    print(json.dumps(evidence))

if __name__ == "__main__":
    main()
