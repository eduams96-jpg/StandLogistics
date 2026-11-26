import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { RUNTIME_NODE_MODULES } from './lib/runtime-files.mjs';
const root = path.resolve(import.meta.dirname, '..'),
  out = path.resolve(process.env.STAND_RELEASE_WORK),
  version = process.env.STAND_RELEASE_VERSION;
if (!out || !version) throw Error('STAND_RELEASE_WORK and STAND_RELEASE_VERSION required');
const notesFile = path.join(root, 'release-notes', `v${version}.txt`);
if (!fs.existsSync(notesFile)) throw Error(`Notas de versão em falta: release-notes/v${version}.txt`);
const releaseNotes = fs
  .readFileSync(notesFile, 'utf8')
  .split('\n')
  .map((l) => l.trim())
  .filter(Boolean);
if (!releaseNotes.length) throw Error(`Notas de versão vazias: release-notes/v${version}.txt`);
const sourceVersion = JSON.parse(fs.readFileSync(path.join(root, 'package.json'))).version;
const app = path.join(out, 'payload', 'resources', 'app');
fs.mkdirSync(app, { recursive: true });
for (const name of [
  'app',
  'public',
  'assets',
  'desktop/main.cjs',
  'desktop/preload.cjs',
  'desktop/pdf-export.cjs',
  'desktop/data-dir.cjs',
  'desktop/bin',
  'package.json',
  'VERSION.txt',
])
  fs.cpSync(path.join(root, name), path.join(app, name), { recursive: true });
// Dependências de execução: só os ficheiros usados (pdf-lib: bundle UMD que já inclui pako, tslib e
// @pdf-lib/*). Lista fechada em tools/lib/runtime-files.mjs; o release-guards-smoke recusa o resto.
for (const name of RUNTIME_NODE_MODULES) {
  if (!fs.existsSync(path.join(root, name))) throw Error(`Dependência em falta (npm ci): ${name}`);
  fs.mkdirSync(path.dirname(path.join(app, name)), { recursive: true });
  fs.copyFileSync(path.join(root, name), path.join(app, name));
}
for (const name of ['app/version.mjs', 'public/index.html', 'package.json', 'VERSION.txt']) {
  const file = path.join(app, name);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll(sourceVersion, version));
}
fs.mkdirSync(path.join(out, 'payload', 'resources', 'updater'), { recursive: true });
fs.copyFileSync(
  path.join(root, 'desktop', 'bin', 'StandLogisticsDesktopUpdater.exe'),
  path.join(out, 'payload', 'resources', 'updater', 'StandLogisticsDesktopUpdater.exe'),
);
fs.copyFileSync(
  path.join(root, 'assets', 'StandLogistics.ico'),
  path.join(out, 'payload', 'Stand Logistics.ico'),
);
const files = [];
function walk(dir, prefix = '') {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name),
      rel = prefix + e.name;
    if (e.isDirectory()) walk(p, rel + '/');
    else {
      const b = fs.readFileSync(p);
      files.push({
        path: rel,
        size: b.length,
        sha256: createHash('sha256').update(b).digest('hex'),
        dataBase64: b.toString('base64'),
      });
    }
  }
}
walk(app);
// Ficheiros que versões anteriores instalaram e esta já não traz (auditoria F2.7): o atualizador apaga-os.
// tools/release-shipped-paths.json guarda todos os caminhos alguma vez publicados (só cresce; o
// release.mjs faz commit dele). Nunca se remove um caminho que esta versão traz.
const shippedFile = path.join(root, 'tools', 'release-shipped-paths.json');
const shipped = fs.existsSync(shippedFile) ? JSON.parse(fs.readFileSync(shippedFile, 'utf8')) : [];
const current = new Set(files.map((x) => x.path));
const remove = shipped.filter((p) => !current.has(p)).sort();
const allShipped = [...new Set([...shipped, ...current])].sort();
if (allShipped.length !== shipped.length)
  fs.writeFileSync(shippedFile, JSON.stringify(allShipped, null, 1) + '\n');
const pkg = {
  format: 'stand-logistics-update-v1',
  product: 'Stand Logistics',
  version,
  versionTag: version + '-desktop',
  schemaVersion: 3,
  minVersion: '0.40.2',
  rollbackSafe: true,
  publishedAt: new Date().toISOString(),
  releaseNotes,
  files,
  remove,
};
fs.writeFileSync(path.join(out, `StandLogistics_v${version}.slupdate`), JSON.stringify(pkg));
fs.mkdirSync(path.join(out, 'installer'), { recursive: true });
fs.writeFileSync(
  path.join(out, 'installer', 'main.go'),
  fs
    .readFileSync(path.join(root, 'desktop', 'installer', 'main.go'), 'utf8')
    .replace(/const appVersion = "[^"]+"/, `const appVersion = "${version}"`),
);
fs.writeFileSync(
  path.join(out, 'manifest.json'),
  JSON.stringify({ version, schema: 3, files: files.map(({ dataBase64, ...f }) => f) }, null, 2),
);
console.log(
  JSON.stringify({
    version,
    files: files.length,
    packageBytes: fs.statSync(path.join(out, `StandLogistics_v${version}.slupdate`)).size,
  }),
);
