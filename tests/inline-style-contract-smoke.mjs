// Contrato de estilos inline (teste de estrutura; lê public/ — está em SOURCE_READERS do no-source-text-tests-smoke):
// conta os `style="` estáticos (sem `${` dentro do atributo) de cada public/**/*.js e compara com o teto
// fixado em tools/inline-style-allowlist.json. O teto só desce: cada lote do redesign baixa o dos
// ficheiros que migra para classes. Ficheiros novos entram com 0 (não aparecem na allowlist).
// "permanent" = HTML de impressão, e-mail, PDF ou mapa, que tem de levar o estilo no próprio documento.
// Para fixar tetos novos depois de baixar estilos: node tests/inline-style-contract-smoke.mjs --update
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const publicDir = path.join(root, 'public');
const allowlistFile = path.join(root, 'tools', 'inline-style-allowlist.json');

function jsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return jsFiles(full);
    return e.name.endsWith('.js') ? [full] : [];
  });
}

export function staticInlineStyles(text) {
  let n = 0;
  for (const m of text.matchAll(/style="([^"]*)"?/g)) if (!m[1].includes('${')) n++;
  return n;
}

const counts = {};
for (const file of jsFiles(publicDir).sort()) {
  const n = staticInlineStyles(fs.readFileSync(file, 'utf8'));
  if (n) counts[path.relative(publicDir, file).split(path.sep).join('/')] = n;
}

const allow = JSON.parse(fs.readFileSync(allowlistFile, 'utf8'));
const errors = [];

if (process.argv.includes('--update')) {
  const next = {};
  for (const [file, n] of Object.entries(counts))
    next[file] = allow[file] === 'permanent' ? 'permanent' : Math.min(n, allow[file] ?? n);
  fs.writeFileSync(allowlistFile, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`inline-style-allowlist atualizada: ${Object.keys(next).length} ficheiros`);
  process.exit(0);
}

for (const [file, n] of Object.entries(counts)) {
  const cap = allow[file];
  if (cap === undefined)
    errors.push(`${file}: ${n} style="..." estático(s) e não está na allowlist (teto 0)`);
  else if (cap !== 'permanent' && n > cap) errors.push(`${file}: ${n} style="..." estático(s), teto ${cap}`);
}
for (const [file, cap] of Object.entries(allow)) {
  if (cap !== 'permanent' && !Number.isInteger(cap)) errors.push(`${file}: valor inválido ${cap}`);
  else if (!fs.existsSync(path.join(publicDir, file)))
    errors.push(`${file}: está na allowlist mas não existe`);
  else if (cap !== 'permanent' && (counts[file] ?? 0) < cap)
    errors.push(`${file}: tem ${counts[file] ?? 0} style="..." e o teto é ${cap}; baixa o teto (--update)`);
}

if (errors.length) {
  console.error(`inline-style-contract-smoke: ${errors.length} problema(s)\n${errors.join('\n')}`);
  process.exit(1);
}
const permanent = Object.values(allow).filter((v) => v === 'permanent').length;
const total = Object.entries(counts).reduce((s, [f, n]) => s + (allow[f] === 'permanent' ? 0 : n), 0);
console.log('PASS', JSON.stringify({ files: Object.keys(counts).length, permanent, ceilingTotal: total }));
