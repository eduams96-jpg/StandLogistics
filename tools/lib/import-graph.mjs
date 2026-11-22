// Grafo de imports relativos estáticos (import … from caminho, export … from caminho, import caminho).
// Imports dinâmicos — import(caminho) — não contam: são o carregamento diferido.
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const SOURCE_DIRS = ['public', 'app', 'desktop', 'tools'];
const STATIC_IMPORT = /(?:^|[;\s}])(?:import|export)\s*(?:[^'"();]*?\sfrom\s*)?['"](\.{1,2}\/[^'"]+)['"]/g;

export function listSourceFiles(root) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) {
        if (e.name !== 'node_modules' && rel !== 'public/v2') walk(rel);
      } else if (/\.(m|c)?js$/.test(e.name)) out.push(rel);
    }
  };
  for (const d of SOURCE_DIRS) if (fs.existsSync(path.join(root, d))) walk(d);
  return out.sort();
}

export function staticImports(root, rel) {
  const text = fs.readFileSync(path.join(root, rel), 'utf8');
  const deps = new Set();
  for (const m of text.matchAll(STATIC_IMPORT)) {
    deps.add(path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1])));
  }
  return [...deps].filter((d) => fs.existsSync(path.join(root, d)));
}

export function buildGraph(root, files) {
  return new Map(files.map((f) => [f, staticImports(root, f)]));
}

function startupFiles(root, entry) {
  const seen = new Set();
  const visit = (f) => {
    if (seen.has(f)) return;
    seen.add(f);
    staticImports(root, f).forEach(visit);
  };
  visit(entry);
  return [...seen].sort();
}

export function startupBytes(root, entry) {
  return startupFiles(root, entry).reduce((n, f) => n + fs.statSync(path.join(root, f)).size, 0);
}

// Tamanho comprimido (gzip) de todo o JS que carrega no arranque (ficheiros ordenados por caminho).
export function startupGzip(root, entry) {
  const parts = startupFiles(root, entry).map((f) => fs.readFileSync(path.join(root, f)));
  return gzipSync(Buffer.concat(parts)).length;
}

export function findCycles(graph) {
  const cycles = [];
  const state = new Map();
  const stack = [];
  const visit = (f) => {
    state.set(f, 'open');
    stack.push(f);
    for (const d of graph.get(f) || []) {
      if (state.get(d) === 'open') cycles.push([...stack.slice(stack.indexOf(d)), d]);
      else if (!state.has(d)) visit(d);
    }
    stack.pop();
    state.set(f, 'done');
  };
  for (const f of graph.keys()) if (!state.has(f)) visit(f);
  return cycles;
}

// Imports dinâmicos com caminho literal — import(caminho) — e os nomes que o código usa do módulo:
// const {a, b: c} = await import(…) · (await import(…)).a · import(…).then((m) => m.a) / .then(({a}) => …)
// · const m = await import(…); m.a(…) · const [{a}, …] = await Promise.all([import(…), …]).
const DYNAMIC_IMPORT = /\bimport\s*\(\s*(['"`])(\.{1,2}\/[^'"`]+)\1\s*\)/g;

export function dynamicImports(root, rel) {
  const text = fs.readFileSync(path.join(root, rel), 'utf8');
  return [...text.matchAll(DYNAMIC_IMPORT)].map((m) => ({
    spec: m[2],
    target: path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[2])),
    names: namesUsedFrom(text, m.index, m.index + m[0].length),
  }));
}

function destructuredNames(pattern) {
  return pattern
    .replace(/^\{|\}$/g, '')
    .split(',')
    .map((p) => p.split(/[:=]/)[0].trim())
    .filter((n) => /^[A-Za-z_$][\w$]*$/.test(n));
}

// Partes de nível 0 separadas por vírgulas (ignora texto entre aspas e parênteses/chaves).
function topLevelParts(text) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
    } else if (c === "'" || c === '"' || c === '`') quote = c;
    else if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (c === ',' && depth === 0) {
      parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(text.slice(start).trim());
  return parts;
}

// Nomes usados do resultado da chamada text[start, end) (um import(…) ou loadUiModule(…)).
export function namesUsedFrom(text, start, end) {
  const before = text.slice(Math.max(0, start - 2000), start);
  const after = text.slice(end, end + 600);
  const names = new Set();
  const memberUses = (v, from) => {
    const rest = text.slice(from, from + 600);
    const id = v.replace(/\$/g, '\\$');
    const stop = rest.search(new RegExp(String.raw`(?<![\w$.])${id}\s*=(?!=)`));
    for (const u of (stop >= 0 ? rest.slice(0, stop) : rest).matchAll(
      new RegExp(String.raw`(?<![\w$.])${id}\s*\.\s*([A-Za-z_$][\w$]*)`, 'g'),
    ))
      names.add(u[1]);
  };
  const then = after.match(
    /^\s*\.\s*then\s*\(\s*(?:async\s*)?(?:\(\s*(\{[^}]*\}|[\w$]+)\s*\)|([\w$]+))\s*=>/,
  );
  if (then) {
    const param = then[1] || then[2];
    if (param.startsWith('{')) destructuredNames(param).forEach((n) => names.add(n));
    else memberUses(param, end + then[0].length);
  }
  const member = after.match(/^\s*\)\s*\.\s*([A-Za-z_$][\w$]*)/);
  if (member && /\(\s*await\s*$/.test(before)) names.add(member[1]);
  const destructure = before.match(/(?:\bconst|\blet|\bvar|,)\s*(\{[^{}]*\})\s*=\s*await\s*$/);
  if (destructure) destructuredNames(destructure[1]).forEach((n) => names.add(n));
  const variable = before.match(/(?:\bconst\s|\blet\s|\bvar\s|,)\s*([A-Za-z_$][\w$]*)\s*=\s*await\s*$/);
  if (variable) memberUses(variable[1], end);
  const all = before.match(
    /(?:\bconst|\blet|\bvar|,)\s*\[([^\]]*)\]\s*=\s*await\s+Promise\.all\(\s*\[([^\]]*)$/,
  );
  if (all) {
    const index = topLevelParts(all[2]).length - 1;
    const pattern = topLevelParts(all[1])[index] || '';
    if (pattern.startsWith('{')) destructuredNames(pattern).forEach((n) => names.add(n));
    else if (/^[A-Za-z_$][\w$]*$/.test(pattern)) memberUses(pattern, end);
  }
  return [...names];
}

// Declaradores seguintes de `export let a, b` / `export const a = 1, b = 2`: percorre a declaração a
// partir do fim do primeiro nome, até ao `;` (ou fim de linha) de nível 0, e devolve os nomes após cada vírgula.
function extraDeclarators(text, from) {
  const names = [];
  let depth = 0;
  let quote = null;
  let last = '';
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') quote = c;
    else if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (depth === 0 && c === ';') break;
    else if (depth === 0 && c === '\n' && !',=+-*/&|?:'.includes(last)) break;
    else if (depth === 0 && c === ',') {
      const id = text.slice(i + 1).match(/^\s*([A-Za-z_$][\w$]*)/);
      if (id) names.push(id[1]);
    }
    if (!/\s/.test(c)) last = c;
    if (depth < 0) break;
  }
  return names;
}

// Nomes exportados por um módulo ES (export function/const/class, export {a, b as c}, export … from).
export function exportedNames(root, rel) {
  const text = fs.readFileSync(path.join(root, rel), 'utf8');
  const names = new Set();
  for (const m of text.matchAll(
    /\bexport\s+(?:async\s+)?(?:function\s*\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/g,
  ))
    names.add(m[1]);
  for (const m of text.matchAll(/\bexport\s+(?:const|let|var)\s*\{([^}]*)\}\s*=/g))
    destructuredNames(m[1]).forEach((n) => names.add(n));
  for (const m of text.matchAll(/\bexport\s+(?:const|let|var)\s+[A-Za-z_$][\w$]*/g))
    extraDeclarators(text, m.index + m[0].length).forEach((n) => names.add(n));
  for (const m of text.matchAll(/\bexport\s*\{([^}]*)\}/g))
    for (const part of m[1].split(',')) {
      const n = part
        .trim()
        .split(/\s+as\s+/)
        .pop();
      if (n) names.add(n.trim());
    }
  if (/\bexport\s+default\b/.test(text)) names.add('default');
  for (const m of text.matchAll(/\bexport\s*\*\s*from\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const dep = path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1]));
    if (dep !== rel) exportedNames(root, dep).forEach((n) => n !== 'default' && names.add(n));
  }
  return names;
}
