// Proteções do release: o pacote só leva a aplicação, e o release.mjs recusa avançar com o git por guardar.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const tmp = path.join(root, 'tests', '.tmp-release-guard');
const fail = (m) => {
  throw Error(m);
};
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const node = (args, opts) =>
  spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 120000, ...opts });

try {
  // 1. O pacote gerado não leva dependências de desenvolvimento, testes, documentação nem o git.
  const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
  const work = path.join(tmp, 'pacote');
  const prep = node(['tools/prepare-release.mjs'], {
    cwd: root,
    env: { ...process.env, STAND_RELEASE_WORK: work, STAND_RELEASE_VERSION: version },
  });
  if (prep.status !== 0) fail(`prepare-release falhou:\n${prep.stdout}\n${prep.stderr}`);
  const pkg = JSON.parse(fs.readFileSync(path.join(work, `StandLogistics_v${version}.slupdate`), 'utf8'));
  const leaked = pkg.files
    .map((f) => f.path)
    .filter((p) => /^(node_modules|tests|docs|\.git|\.superpowers)\//.test(p) || /(^|\/)\.prettier/.test(p));
  if (leaked.length) fail(`O pacote leva ficheiros de desenvolvimento: ${leaked.slice(0, 5).join(', ')}`);
  if (pkg.files.some((p) => p.path.includes('node_modules'))) fail('O pacote leva node_modules');

  // 2. release.mjs com alterações por guardar no git: pára antes de mexer em qualquer ficheiro.
  const repo = path.join(tmp, 'repo');
  fs.mkdirSync(path.join(repo, 'tools'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'release-notes'));
  fs.copyFileSync(path.join(root, 'tools', 'release.mjs'), path.join(repo, 'tools', 'release.mjs'));
  fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({ version: '1.0.0' }));
  fs.writeFileSync(path.join(repo, 'release-notes', 'v9.9.9.txt'), 'Teste\n');
  const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8' });
  git('init', '-q');
  git('add', '-A');
  git('-c', 'user.name=Teste', '-c', 'user.email=teste@stand.local', 'commit', '-q', '-m', 'base');
  fs.writeFileSync(path.join(repo, 'por-guardar.txt'), 'alteração');
  const r = node(['tools/release.mjs', '9.9.9'], { cwd: repo });
  if (r.status === 0) fail('release.mjs avançou com alterações por guardar');
  if (!`${r.stdout}${r.stderr}`.includes('Há alterações por guardar no git')) {
    fail(`Mensagem errada:\n${r.stdout}\n${r.stderr}`);
  }
  if (JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8')).version !== '1.0.0') {
    fail('release.mjs mudou a versão antes de recusar');
  }
  console.log('PASS release-guards-smoke');
} finally {
  if (process.env.STAND_KEEP_TEST_DATA !== '1') fs.rmSync(tmp, { recursive: true, force: true });
}
