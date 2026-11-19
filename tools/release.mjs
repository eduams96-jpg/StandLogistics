// Gera uma versão completa (.slupdate) num só comando:
//   node tools/release.mjs 0.52.0 [--skip-tests] [--skip-migration]
// Verificações antes de mexer em ficheiros: git sem alterações por guardar, release-notes/vX.Y.Z.txt,
// tag vX.Y.Z ainda livre e base de dados real encontrada (ou --skip-migration explícito).
// Depois: sobe a versão (package.json, VERSION.txt, app/version.mjs, public/index.html); corre a suite;
// verifica a migração com uma cópia dos dados reais; gera o pacote em ../release-vX.Y.Z e valida-o;
// faz o commit "release: vX.Y.Z" e a tag vX.Y.Z; só no fim copia o pacote e o SHA256SUMS para outputs
// (por omissão ../../../outputs, ou STAND_RELEASE_OUTPUTS).
// Se algum passo falhar depois da subida de versão, os 4 ficheiros de versão são repostos.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { realDataDir, hasRealDb } from './lib/real-data-dir.mjs';

const root = path.resolve(import.meta.dirname, '..');
const [version, ...flags] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+$/.test(version || ''))
  throw Error('Uso: node tools/release.mjs X.Y.Z [--skip-tests] [--skip-migration]');
const step = (msg) => console.log(`\n▶ ${msg}`);
const gitRun = (...a) => spawnSync('git', a, { cwd: root, encoding: 'utf8' });
const VERSION_FILES = ['package.json', 'VERSION.txt', 'app/version.mjs', 'public/index.html'];
const skipMigration = flags.includes('--skip-migration');

step('Verificações');
const dirty = gitRun('status', '--porcelain');
if (dirty.status !== 0) throw Error('Este diretório não é um repositório git (git status falhou).');
if (dirty.stdout.trim())
  throw Error('Há alterações por guardar no git — faz commit antes do release.\n' + dirty.stdout);
const notesFile = path.join(root, 'release-notes', `v${version}.txt`);
if (!fs.existsSync(notesFile)) throw Error(`Notas de versão em falta: release-notes/v${version}.txt`);
if (gitRun('rev-parse', '-q', '--verify', `refs/tags/v${version}`).status === 0)
  throw Error(`A tag v${version} já existe — esta versão já foi lançada.`);
const dataDir = realDataDir(root, []);
if (!skipMigration && !hasRealDb(dataDir))
  throw Error(
    `Base de dados real não encontrada (${dataDir}). Define STAND_DATA_DIR ou usa --skip-migration de propósito.`,
  );
console.log('git sem alterações por guardar · notas presentes · tag livre');

step('Versão');
const current = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
if (current !== version) {
  for (const rel of VERSION_FILES) {
    const s = fs.readFileSync(path.join(root, rel), 'utf8');
    if (!s.includes(current)) throw Error(`${rel} não contém a versão atual ${current}`);
  }
  for (const rel of VERSION_FILES) {
    const p = path.join(root, rel);
    fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replaceAll(current, version));
  }
  console.log(`${current} → ${version}`);
} else console.log(`já em ${version}`);

let committed = false;
try {
  if (!flags.includes('--skip-tests')) {
    step('Suite completa');
    const r = spawnSync(process.execPath, [path.join(root, 'tools', 'run-suite.mjs')], {
      cwd: root,
      stdio: 'inherit',
    });
    if (r.status !== 0) throw Error('A suite falhou; versão não gerada.');
  }

  if (skipMigration) console.log('\n⚠ Migração com dados reais saltada (--skip-migration).');
  else {
    step('Migração com dados reais');
    const mig = spawnSync(process.execPath, [path.join(root, 'tools', 'verify-real-migration.mjs')], {
      cwd: root,
      encoding: 'utf8',
    });
    process.stdout.write(mig.stdout || '');
    process.stderr.write(mig.stderr || '');
    if (mig.status !== 0) throw Error('A verificação da migração com dados reais falhou; versão não gerada.');
  }

  step('Pacote');
  const work = path.resolve(root, '..', `release-v${version}`);
  const prep = spawnSync(process.execPath, [path.join(root, 'tools', 'prepare-release.mjs')], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, STAND_RELEASE_WORK: work, STAND_RELEASE_VERSION: version },
  });
  if (prep.status !== 0) throw Error('Falhou a preparação do pacote');
  var name = `StandLogistics_v${version}.slupdate`,
    pkgPath = path.join(work, name);

  step('Validação');
  const { validateUpdateObject } = await import(pathToFileURL(path.join(root, 'app', 'update.mjs')).href);
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  console.log(JSON.stringify(validateUpdateObject(pkg, { allowCurrent: true })));
  const differs = pkg.files
    .filter((f) => {
      const p = path.join(root, f.path);
      return !fs.existsSync(p) || fs.readFileSync(p).toString('base64') !== f.dataBase64;
    })
    .map((f) => f.path);
  if (differs.length) throw Error('Pacote diferente do código-fonte: ' + differs.join(', '));

  step('Git: commit e tag');
  // A subida de versão fica no commit "release: vX.Y.Z" e a tag aponta para o código do pacote.
  for (const args of [
    ['add', '-A'],
    ['commit', '-q', '-m', `release: v${version}`],
    ['tag', `v${version}`],
  ]) {
    const g = gitRun(...args);
    const nothing = args[0] === 'commit' && /nothing to commit/.test(g.stdout);
    if (g.status !== 0 && !nothing) throw Error(`git ${args.join(' ')} falhou: ${g.stderr || g.stdout}`);
    if (args[0] === 'commit') committed = true;
  }
  console.log(`tag v${version} criada`);
} catch (error) {
  if (!committed && current !== version) {
    for (const rel of VERSION_FILES) gitRun('checkout', '--', rel);
    console.error(`\nVersão reposta em ${current} (${VERSION_FILES.join(', ')}).`);
  }
  throw error;
}

step('Outputs');
const outputs = path.resolve(
  process.env.STAND_RELEASE_OUTPUTS || path.join(root, '..', '..', '..', 'outputs'),
);
fs.mkdirSync(outputs, { recursive: true });
fs.copyFileSync(pkgPath, path.join(outputs, name));
const sha = createHash('sha256').update(fs.readFileSync(pkgPath)).digest('hex');
fs.writeFileSync(path.join(outputs, `StandLogistics_v${version}_SHA256SUMS.txt`), `﻿${sha}  ${name}\r\n`);
console.log(`${path.join(outputs, name)}\n${fs.statSync(pkgPath).size} bytes · SHA256 ${sha}`);
