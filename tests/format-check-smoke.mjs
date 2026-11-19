// Todo o código JS/MJS/CJS (app/ desktop/ public/ tools/ tests/) está formatado pelo Prettier
// (configuração em .prettierrc, exceções em .prettierignore). Corrige com:
//   node node_modules/prettier/bin/prettier.cjs --write <ficheiro>
import fs from 'node:fs';
import path from 'node:path';
import * as prettier from 'prettier';

const root = path.resolve(import.meta.dirname, '..');
const DIRS = ['app', 'desktop', 'public', 'tools', 'tests'];

function listCode(dir, out = []) {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) {
      if (e.name !== 'node_modules' && !e.name.startsWith('.tmp-')) listCode(rel, out);
    } else if (/\.(m|c)?js$/.test(e.name)) out.push(rel);
  }
  return out;
}

const files = DIRS.filter((d) => fs.existsSync(path.join(root, d))).flatMap((d) => listCode(d));
const ignorePath = path.join(root, '.prettierignore');
const bad = [];
for (const rel of files.sort()) {
  const file = path.join(root, rel);
  const info = await prettier.getFileInfo(file, { ignorePath });
  if (info.ignored) continue;
  const options = { ...(await prettier.resolveConfig(file)), filepath: file };
  const ok = await prettier.check(fs.readFileSync(file, 'utf8'), options);
  if (!ok) bad.push(rel);
}
if (bad.length) {
  console.error(`Por formatar: ${bad.join(', ')}`);
  process.exit(1);
}
// O atualizador já instalado nos PCs lê app/version.mjs com esta regex (desktop/updater/main.go).
const versionSrc = fs.readFileSync(path.join(root, 'app/version.mjs'), 'utf8');
if (!/APP_VERSION=['"]([^'"]+)['"]/.test(versionSrc)) {
  console.error("app/version.mjs tem de manter APP_VERSION='x.y.z' sem espaços (atualizador instalado).");
  process.exit(1);
}
console.log(`PASS format-check-smoke (${files.length} ficheiros)`);
