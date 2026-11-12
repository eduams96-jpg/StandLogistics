// Grafo de imports relativos estáticos (import … from './x.js', export … from, import './x.js').
// Imports dinâmicos — import('./x.js') — não contam: são o carregamento diferido.
import fs from 'node:fs';
import path from 'node:path';

const SOURCE_DIRS = ['public', 'app', 'desktop', 'tools'];
const STATIC_IMPORT = /(?:^|[;\s}])(?:import|export)\s*(?:[^'"();]*?\sfrom\s*)?['"](\.{1,2}\/[^'"]+)['"]/g;

export function listSourceFiles(root) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) {
        if (e.name !== 'node_modules') walk(rel);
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

export function startupBytes(root, entry) {
  const seen = new Set();
  const visit = (f) => {
    if (seen.has(f)) return;
    seen.add(f);
    staticImports(root, f).forEach(visit);
  };
  visit(entry);
  return [...seen].reduce((n, f) => n + fs.statSync(path.join(root, f)).size, 0);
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
