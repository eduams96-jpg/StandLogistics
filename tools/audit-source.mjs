import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  files = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!e.name.startsWith('.tmp') && !['data', 'updates', 'backups', 'node_modules'].includes(e.name))
        walk(full);
    } else if (/\.(?:mjs|js|cjs)$/.test(e.name)) files.push(full);
  }
}
for (const d of ['app', 'public', 'desktop', 'tools', 'tests']) walk(path.join(root, d));
const problems = [];
let imports = 0;
for (const file of files) {
  const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (r.status !== 0) problems.push({ file, error: r.stderr });
  if (file.startsWith(path.join(root, 'tests') + path.sep)) continue;
  const text = fs.readFileSync(file, 'utf8');
  const pattern = file.endsWith('lazy-ui.js')
    ? /['"](\.\/[^'"]+)['"]/g
    : /(?:from\s*|import\s*\()\s*['"](\.[^'"]+)['"]/g;
  for (const m of text.matchAll(pattern)) {
    if (m[1].includes('${')) continue;
    imports++;
    const target = path.resolve(path.dirname(file), m[1].split('?')[0]);
    if (!fs.existsSync(target)) problems.push({ file, target, error: 'missing relative import' });
  }
}
const report = { checked: files.length, relativeImports: imports, problems };
fs.writeFileSync(path.join(root, 'tests', 'CURRENT-SOURCE-AUDIT.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
process.exitCode = problems.length ? 1 : 0;
