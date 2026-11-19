import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const file = path.resolve(process.argv[2] || '');
if (!file || !fs.existsSync(file)) {
  console.error('Uso: node tools/migration-rehearsal.mjs <pacote.json>');
  process.exit(2);
}
let pkg;
try {
  pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch (e) {
  console.error('JSON inválido:', e.message);
  process.exit(2);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const tmp = path.join(os.tmpdir(), `stand-logistics-migration-${process.pid}-${Date.now()}`);
fs.mkdirSync(tmp, { recursive: true });
const port = 31500 + (process.pid % 500);
const loginFile = path.join(tmp, 'login.txt');
const env = {
  ...process.env,
  STAND_PORT: String(port),
  STAND_HOST: '127.0.0.1',
  NODE_NO_WARNINGS: '1',
  STAND_DATA_DIR: path.join(tmp, 'data'),
  STAND_BACKUP_DIR: path.join(tmp, 'backups'),
  STAND_LOGIN_FILE: loginFile,
  STAND_DISABLE_EXTERNAL_BACKUP: '1',
};
const child = spawn(process.execPath, ['app/server.mjs'], {
  cwd: root,
  env,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '';
child.stdout.on('data', (d) => (logs += d));
child.stderr.on('data', (d) => (logs += d));
const base = `http://127.0.0.1:${port}/api`;
let token = '';

async function wait() {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(base + '/health');
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('O servidor temporário não iniciou.');
}
async function call(route, opt = {}) {
  const headers = { ...(opt.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (opt.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    opt.body = JSON.stringify(opt.json);
  }
  const r = await fetch(base + route, { ...opt, headers });
  let body;
  try {
    body = await r.json();
  } catch {
    body = {};
  }
  if (!r.ok) throw new Error(`${route}: HTTP ${r.status} ${JSON.stringify(body)}`);
  return body;
}
function printCounts(title, counts) {
  console.log('\n' + title);
  for (const [k, v] of Object.entries(counts || {})) console.log(`  ${k.padEnd(18)} ${v}`);
}
let report = { sourceFile: file, startedAt: new Date().toISOString(), ok: false };
try {
  await wait();
  const login = fs.readFileSync(loginFile, 'utf8');
  const email = login.match(/Email: (.+)/)?.[1]?.trim(),
    password = login.match(/Password: (.+)/)?.[1]?.trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;

  console.log('\n==============================================');
  console.log(' STAND LOGISTICS — ENSAIO DE MIGRAÇÃO REAL');
  console.log('==============================================');
  console.log('Origem:', path.basename(file));
  console.log('Ambiente: TEMPORÁRIO — os teus dados reais não são alterados.');

  const preview = await call('/migration/preview', { method: 'POST', json: pkg });
  report.preview = preview;
  printCounts('CONTAGENS NA ORIGEM', preview.counts);
  console.log(
    `\nRegistos: ${preview.total} | Binários: ${preview.binaryFiles || 0} | Manifesto: ${preview.fileManifestCount || 0}`,
  );
  console.log(
    `Integridade origem: ${preview.integrity?.errors || 0} erro(s), ${preview.integrity?.warnings || 0} aviso(s)`,
  );
  if (!preview.ok) throw new Error('O pacote tem erros de integridade na origem.');

  const imported = await call('/migration/import', { method: 'POST', json: pkg });
  report.import = imported;
  const audit = imported.audit || (await call('/migration/audit', { method: 'POST', json: pkg }));
  report.audit = audit;
  report.ok = !!audit.ok;
  report.completedAt = new Date().toISOString();

  console.log('\nAUDITORIA');
  console.log('  IDs em falta:        ', audit.missing?.length || 0);
  console.log('  Registos diferentes: ', audit.mismatched?.length || 0);
  console.log('  Binários em falta:   ', audit.files?.missingBinary?.length || 0);
  console.log('  Manifesto em falta:  ', audit.files?.missingManifest?.length || 0);
  console.log('  Problemas integridade:', audit.diagnostics?.issues?.length || 0);
  console.log('  Avisos:               ', audit.diagnostics?.warnings?.length || 0);
  console.log('\nFINANCEIRO');
  for (const k of Object.keys(audit.finance?.source || {}))
    console.log(
      `  ${k.padEnd(12)} origem ${audit.finance.source[k]} | destino ${audit.finance.target[k]} | diferença ${audit.finance.difference[k]}`,
    );

  const reportDir = path.join(root, 'migration-reports');
  fs.mkdirSync(reportDir, { recursive: true });
  const reportPath = path.join(reportDir, `AUDITORIA-${stamp}.json`);
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log('\nRelatório:', reportPath);
  console.log(
    report.ok
      ? '\n✅ MIGRAÇÃO VALIDADA NO AMBIENTE TEMPORÁRIO'
      : '\n❌ MIGRAÇÃO COM DIFERENÇAS — NÃO USAR COMO MIGRAÇÃO DEFINITIVA',
  );
  process.exitCode = report.ok ? 0 : 1;
} catch (e) {
  report.error = e?.message || String(e);
  report.completedAt = new Date().toISOString();
  fs.mkdirSync(path.join(root, 'migration-reports'), { recursive: true });
  const reportPath = path.join(root, 'migration-reports', `AUDITORIA-FALHOU-${stamp}.json`);
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.error('\n❌ ENSAIO FALHOU:', report.error);
  if (logs.trim()) console.error('\nServidor temporário:\n' + logs.slice(-5000));
  console.error('Relatório:', reportPath);
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => {
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {}
    process.exit(process.exitCode || 0);
  }, 250);
}
