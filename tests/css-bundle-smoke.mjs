// Ligação do CSS (teste de estrutura; lê public/ — está em SOURCE_READERS do no-source-text-tests-smoke):
// 1. o index.html pede uma só folha de estilo, /styles.bundle.css;
// 2. o bundle está em dia: cada bloco "source: /x.css" é igual ao ficheiro x.css (tools/build-css-bundle.mjs);
// 3. as classes novas da v0.61 (prefixos fp-, mny-, trp-, fld-, cdc-, sv-, cgp-, sct-, fvh-, qcp-, flt-, fbd-, cfr-, npd-, ivr-, fkb-) usadas nos módulos existem como seletor no bundle.
// Não lista seletores de cada folha (isso fixava a forma do CSS): só garante que nenhum módulo usa uma
// classe nova que o bundle não define. O efeito no ecrã é coberto pelo screens-sweep (e2e).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, 'public', rel), 'utf8');
const index = read('index.html');
const bundle = read('styles.bundle.css');
const errors = [];

const links = [...index.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"/g)].map((m) => m[1]);
if (JSON.stringify(links) !== JSON.stringify(['/styles.bundle.css']))
  errors.push(`index.html deve pedir só /styles.bundle.css (pede ${JSON.stringify(links)})`);

const chunks = new Map();
const parts = bundle.split(/\n\/\* source: (\/[^ ]+) \*\/\n/);
for (let i = 1; i < parts.length; i += 2) chunks.set(parts[i], parts[i + 1].replace(/\n+$/, ''));
for (const [src, text] of chunks) {
  const file = path.join(root, 'public', src);
  if (!fs.existsSync(file)) errors.push(`bundle: ${src} não existe`);
  else if (fs.readFileSync(file, 'utf8').trimEnd() !== text)
    errors.push(`bundle desatualizado: ${src} (corre node tools/build-css-bundle.mjs)`);
}

// Classes dos módulos (class="…" estático) com prefixo dos redesenhos; têm de existir como `.classe` no bundle.
const PREFIXES = [
  'fp-',
  'mny-',
  'trp-',
  'fld-',
  'cdc-',
  'sv-',
  'cgp-',
  'sct-',
  'fvh-',
  'qcp-',
  'flt-',
  'fbd-',
  'cfr-',
  'npd-',
  'ivr-',
  'fkb-',
  'ux-',
  'dcm-',
  'rub-',
  'lgt-',
  'atc-',
  'atn-',
  'clo-',
  'fqt-',
  'stv-',
  'ctv-',
  'cmd-',
  'alr-',
  'dtl-',
  'fcl-',
  'fls-',
  'fob-',
  'qrs-',
  'fap-',
];
const bundleClasses = new Set([...bundle.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]));

function jsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return jsFiles(full);
    return e.name.endsWith('.js') ? [full] : [];
  });
}

export function usedClasses(text) {
  const out = new Set();
  for (const m of text.matchAll(/\bclass="([^"]*)"/g))
    for (const token of m[1].replace(/\$\{[^}]*\}/g, ' ').split(/\s+/))
      if (PREFIXES.some((p) => token.startsWith(p)) && /^[\w-]+$/.test(token) && !token.endsWith('-'))
        out.add(token);
  return out;
}

const sample = usedClasses('<i class="fp-a ${x} mny-c other"><b class="trp-d-${n}">');
if ([...sample].sort().join() !== 'fp-a,mny-c') errors.push('usedClasses: extração de classes avariada');

let used = 0;
for (const file of jsFiles(path.join(root, 'public'))) {
  for (const cls of usedClasses(fs.readFileSync(file, 'utf8'))) {
    used++;
    if (!bundleClasses.has(cls))
      errors.push(`${path.relative(root, file)}: classe .${cls} não existe no bundle`);
  }
}

if (errors.length) {
  console.error(`css-bundle-smoke: ${errors.length} problema(s)\n${errors.join('\n')}`);
  process.exit(1);
}
console.log('PASS', JSON.stringify({ sources: chunks.size, classesUsed: used }));
