import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..');
const results = [];
const fast = process.argv.includes('--fast');
const e2eDir = path.join(root, 'tests', 'e2e');
const e2eTests =
  fast || !fs.existsSync(e2eDir)
    ? []
    : fs
        .readdirSync(e2eDir)
        .filter((n) => n.endsWith('.e2e.mjs'))
        .sort()
        .map((n) => path.join('e2e', n));
// Testes antigos primeiro; depois os e2e (servidor + browser), em série. --fast salta os e2e.
for (const name of [
  ...fs
    .readdirSync(path.join(root, 'tests'))
    .filter((n) => n.endsWith('.mjs'))
    .sort(),
  ...e2eTests,
]) {
  const started = Date.now();
  const r = spawnSync(process.execPath, [path.join(root, 'tests', name)], {
    cwd: root,
    encoding: 'utf8',
    timeout: name.startsWith('e2e') ? 420000 : 180000,
    env: { ...process.env, NODE_NO_WARNINGS: '1', STAND_CLASSIC_UI: name.includes('ui-v2') ? '0' : '1' },
    maxBuffer: 8 * 1024 * 1024,
  });
  const result = {
    name,
    passed: r.status === 0,
    status: r.status,
    durationMs: Date.now() - started,
    stdout: r.stdout,
    stderr: r.stderr,
    error: r.error?.message,
  };
  results.push(result);
  fs.writeFileSync(
    path.join(root, 'tests', 'CURRENT-SUITE.json'),
    JSON.stringify(
      {
        startedAt: new Date().toISOString(),
        passed: results.filter((r) => r.passed).length,
        failed: results.filter((r) => !r.passed).length,
        results,
      },
      null,
      2,
    ),
  );
  console.log(`${result.passed ? 'PASS' : 'FAIL'} ${name} ${result.durationMs}ms`);
}
// Os testes criam pastas temporárias (tests/.tmp-*) com bases de dados de ensaio; remove-as no fim, a menos que STAND_KEEP_TEST_DATA=1.
if (process.env.STAND_KEEP_TEST_DATA !== '1')
  for (const n of fs.readdirSync(path.join(root, 'tests')).filter((n) => n.startsWith('.tmp-')))
    fs.rmSync(path.join(root, 'tests', n), { recursive: true, force: true });
process.exitCode = results.some((r) => !r.passed) ? 1 : 0;
