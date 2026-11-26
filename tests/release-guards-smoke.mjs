// Proteções do release: o pacote só leva a aplicação, e o release.mjs recusa avançar com o git por guardar.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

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
  // De node_modules só entram as dependências de execução listadas (pdf-lib), nunca as de desenvolvimento.
  const { RUNTIME_NODE_MODULES } = await import('../tools/lib/runtime-files.mjs');
  const runtime = new Set(RUNTIME_NODE_MODULES);
  const leaked = pkg.files
    .map((f) => f.path)
    .filter((p) => !runtime.has(p))
    .filter((p) => /^(node_modules|tests|docs|\.git|\.superpowers)\//.test(p) || /(^|\/)\.prettier/.test(p));
  if (leaked.length) fail(`O pacote leva ficheiros de desenvolvimento: ${leaked.slice(0, 5).join(', ')}`);
  if (pkg.files.some((p) => p.path.includes('node_modules') && !runtime.has(p.path)))
    fail('O pacote leva node_modules além das dependências de execução');
  for (const name of RUNTIME_NODE_MODULES)
    if (!pkg.files.some((f) => f.path === name)) fail(`O pacote não leva ${name}`);
  // O pacote funciona sozinho: cópia fora do repositório (sem cair no node_modules de desenvolvimento).
  // Lá, `pdf-lib` simples não resolve (só vai dist/pdf-lib.min.js); todos os módulos de app/ carregam
  // (um import de 'pdf-lib' simples falharia aqui) e o PDF do pacote por pessoa é gerado.
  const payloadApp = path.join(work, 'payload', 'resources', 'app');
  const isolatedApp = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-payload-'));
  try {
    fs.cpSync(payloadApp, isolatedApp, { recursive: true });
    const modules = fs
      .readdirSync(path.join(isolatedApp, 'app'), { recursive: true })
      .map((f) => String(f).replace(/\\/g, '/'))
      // server.mjs e preflight.mjs são programas (arrancam/saem), não módulos.
      .filter((f) => f.endsWith('.mjs') && !['server.mjs', 'preflight.mjs'].includes(f))
      .map((f) => pathToFileURL(path.join(isolatedApp, 'app', f)).href);
    const pdfModule = pathToFileURL(path.join(isolatedApp, 'app', 'comm-pack-pdf.mjs')).href;
    const script =
      `import { createRequire } from 'node:module';` +
      `const req = createRequire(${JSON.stringify(pdfModule)});` +
      `try { req.resolve('pdf-lib'); console.log('bare pdf-lib resolve'); process.exit(3); } catch {}` +
      `for (const m of ${JSON.stringify(modules)}) await import(m);` +
      `const r = await (await import(${JSON.stringify(pdfModule)})).buildPackPdf({ infoLines: ['Feira: Teste'], files: [] });` +
      `if (!(r.pdf.length > 500)) process.exit(1); console.log('pdf ok'); process.exit(0);`;
    const isolated = node(['--input-type=module', '-e', script], {
      cwd: isolatedApp,
      env: {
        ...process.env,
        STAND_DATA_DIR: path.join(isolatedApp, '.data'),
        STAND_CONFIG_DIR: path.join(isolatedApp, '.data'),
        STAND_BACKUP_DIR: path.join(isolatedApp, '.backups'),
        STAND_UPDATE_DIR: path.join(isolatedApp, '.updates'),
        STAND_LOGIN_FILE: path.join(isolatedApp, '.data', 'login.txt'),
      },
    });
    if (isolated.status !== 0 || !isolated.stdout.includes('pdf ok'))
      fail(`O pacote não funciona sozinho (${isolated.status}):\n${isolated.stdout}\n${isolated.stderr}`);
  } finally {
    fs.rmSync(isolatedApp, { recursive: true, force: true });
  }
  const pkgBytes = fs.statSync(path.join(work, `StandLogistics_v${version}.slupdate`)).size;
  const { MAX_PACKAGE_BYTES } = await import('../app/update.mjs');
  if (pkgBytes > MAX_PACKAGE_BYTES * 0.8) fail(`Pacote perto do limite: ${pkgBytes} bytes`);

  // 2. release.mjs num repositório mínimo: cada recusa acontece sem deixar a versão alterada.
  const repo = path.join(tmp, 'repo');
  const VERSION_FILES = ['package.json', 'VERSION.txt', 'app/version.mjs', 'public/index.html'];
  for (const d of ['tools/lib', 'release-notes', 'app', 'public'])
    fs.mkdirSync(path.join(repo, d), { recursive: true });
  for (const f of ['tools/release.mjs', 'tools/lib/real-data-dir.mjs']) {
    fs.copyFileSync(path.join(root, f), path.join(repo, f));
  }
  fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({ version: '1.0.0' }));
  fs.writeFileSync(path.join(repo, 'VERSION.txt'), '1.0.0');
  fs.writeFileSync(path.join(repo, 'app/version.mjs'), "export const VERSION='1.0.0';");
  fs.writeFileSync(path.join(repo, 'public/index.html'), '<p>v1.0.0</p>');
  fs.writeFileSync(path.join(repo, 'release-notes', 'v9.9.9.txt'), 'Teste\n');
  const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8' });
  git('init', '-q');
  git('add', '-A');
  git('-c', 'user.name=Teste', '-c', 'user.email=teste@stand.local', 'commit', '-q', '-m', 'base');
  const noData = path.join(tmp, 'sem-dados');
  fs.mkdirSync(noData);
  const release = (...args) =>
    node(['tools/release.mjs', '9.9.9', ...args], {
      cwd: repo,
      env: { ...process.env, STAND_DATA_DIR: noData, STAND_RELEASE_OUTPUTS: path.join(tmp, 'outputs') },
    });
  const expectRefusal = (r, message, what) => {
    if (r.status === 0) fail(`release.mjs avançou: ${what}`);
    if (!`${r.stdout}${r.stderr}`.includes(message))
      fail(`${what} — mensagem errada:\n${r.stdout}\n${r.stderr}`);
    for (const f of VERSION_FILES) {
      if (!fs.readFileSync(path.join(repo, f), 'utf8').includes('1.0.0'))
        fail(`${what}: ${f} ficou com a versão alterada`);
    }
    if (fs.existsSync(path.join(tmp, 'outputs'))) fail(`${what}: escreveu em outputs`);
  };

  fs.writeFileSync(path.join(repo, 'por-guardar.txt'), 'alteração');
  expectRefusal(release(), 'Há alterações por guardar no git', 'git por guardar');
  fs.rmSync(path.join(repo, 'por-guardar.txt'));

  git('tag', 'v9.9.9');
  expectRefusal(release(), 'A tag v9.9.9 já existe', 'tag repetida');
  git('tag', '-d', 'v9.9.9');

  expectRefusal(release(), 'Base de dados real não encontrada', 'sem base real');

  // A suite falha (não existe tools/run-suite.mjs aqui): a subida de versão é desfeita.
  expectRefusal(release('--skip-migration'), 'A suite falhou', 'suite a falhar');
  if (git('status', '--porcelain').trim()) fail('Depois da falha o git ficou com alterações por guardar');
  console.log('PASS release-guards-smoke');
} finally {
  if (process.env.STAND_KEEP_TEST_DATA !== '1') fs.rmSync(tmp, { recursive: true, force: true });
}
