// Nenhum teste lê código-fonte (public/, app/, desktop/) como texto, exceto os testes de estrutura
// listados em SOURCE_READERS. Os testes verificam comportamento (funções importadas, APIs, e2e);
// a forma do código (formatação, divisão em ficheiros) não pode partir testes.
// Deteção simples: cada chamada readFileSync/readFile cujo caminho aponta para public/, app/ ou desktop/
// (literal, path.join(…, 'public'|'app'|'desktop', …), new URL('../public/…'), ou variável/parâmetro
// definido com um destes). Ler tests/e2e/helpers/*, fixtures e JSON de dados não conta.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

export const SOURCE_READERS = [
  'structure-budget-smoke.mjs', // linhas e tamanhos de cada ficheiro (regras de estrutura)
  'format-check-smoke.mjs', // Prettier sobre os ficheiros de código
  'lazy-boundaries-smoke.mjs', // grafo de imports: o que carrega no arranque e o que carrega à vez
  'no-source-text-tests-smoke.mjs', // este teste
  // Só verifica a ligação do CSS: index.html pede o bundle, o bundle está em dia com as folhas e as classes
  // novas usadas pelos módulos existem nele. O efeito no ecrã é do screens-sweep (e2e).
  'css-bundle-smoke.mjs',
  // Contrato de estilos inline: conta `style="` estáticos em public/**/*.js e compara com os tetos da allowlist.
  'inline-style-contract-smoke.mjs',
  // Regra de código para todo o browser (Electron sem window.prompt), como as regras do structure-budget.
  'code-rules-smoke.mjs',
];

const SOURCE_DIR = '(?:public|app|desktop)';
// 'public/x', "./app/x", `../desktop/x`, '/public/x'
const LITERAL_PATH = new RegExp(`['"\`](?:\\.{1,2}/|/)*${SOURCE_DIR}/`);
// path.join(root, 'public', …) / path.resolve(…, "app", …)
const SEGMENT = new RegExp(`['"]${SOURCE_DIR}['"]`);
const READ_CALL = /\b(?:readFileSync|readFile|createReadStream|openSync)\s*\(/g;
// `${root}/public/…`, `${__dirname}/../app/…`
const TEMPLATE_PATH = new RegExp(
  String.raw`\$\{\s*(?:root|rootDir|ROOT|repoRoot|__dirname|import\.meta\.dirname)\s*\}[\\/](?:\.\.[\\/])*${SOURCE_DIR}[\\/]`,
);
// path.join('public', …) / path.resolve('app/…') relativos à pasta atual (a suite corre na raiz).
const CWD_SEGMENT = new RegExp(`^['"]${SOURCE_DIR}(?:/[^'"]*)?['"]$`);

function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
}

// Lê uma expressão a partir de `start` até à primeira vírgula/ponto e vírgula/fecho no nível 0.
function readExpr(text, start) {
  let depth = 0;
  let quote = null;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') quote = c;
    else if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) {
      if (depth === 0) return text.slice(start, i);
      depth--;
    } else if ((c === ',' || c === ';') && depth === 0) return text.slice(start, i);
    else if (
      c === '\n' &&
      depth === 0 &&
      /[\w)\]'"`]\s*$/.test(text.slice(start, i)) &&
      /^\s*[\w$]+\s*=/.test(text.slice(i + 1, i + 80))
    )
      return text.slice(start, i);
  }
  return text.slice(start);
}

const IMPORT_CALL = /import\s*\(\s*['"`][^'"`]*['"`]\s*\)/g;
const IGNORED = new Set([
  'path',
  'join',
  'resolve',
  'import',
  'meta',
  'url',
  'URL',
  'new',
  'dirname',
  'fs',
  'fsp',
  'process',
]);
const IGNORED_WORDS = new Set([
  'const',
  'let',
  'var',
  'await',
  'async',
  'of',
  'in',
  'utf8',
  'String',
  'fileURLToPath',
  'Buffer',
]);
const escapeRe = (s) => s.replace(/\$/g, '\\$');
const re = (src, flags = 'g') => new RegExp(src, flags);

// Argumentos de uma chamada: `inner` começa logo a seguir ao `(`.
function callArgs(inner) {
  const args = [];
  let i = 0;
  while (i < inner.length) {
    const a = readExpr(inner, i);
    args.push(a.trim());
    i += a.length;
    if (inner[i] !== ',') break;
    i++;
  }
  return args.filter(Boolean);
}

function definitions(text, id) {
  const name = escapeRe(id);
  const out = [];
  for (const m of text.matchAll(re(String.raw`(?<![\w$.])${name}\s*=(?![=>])`)))
    out.push(readExpr(text, m.index + m[0].length));
  for (const m of text.matchAll(re(String.raw`(?<![\w$.])${name}\s*\]?\s*\)?\s+of\s+`)))
    out.push(readExpr(text, m.index + m[0].length));
  return out;
}

// A raiz do repositório: path.resolve(import.meta.dirname, '..'), process.cwd(), …
function isRepoRoot(text, base, depth = 0) {
  if (/^(?:import\.meta\.dirname|__dirname|process\.cwd\(\))$/.test(base)) return true;
  if (!/^[A-Za-z_$][\w$]*$/.test(base) || depth > 4) return false;
  const defs = definitions(text, base);
  if (!defs.length) return /^(?:root|rootDir|ROOT|repoRoot)$/.test(base);
  const ROOT_WORDS =
    /^(?:path|resolve|join|dirname|fileURLToPath|URL|new|import|meta|url|dirname|process|cwd)$/;
  return defs.some((d) => {
    if (!(d.match(/['"`][^'"`]*['"`]/g) || []).every((l) => /^['"`]\.{0,2}['"`]$/.test(l))) return false;
    const ids = (
      d.replace(/['"`][^'"`]*['"`]/g, ' ').match(/(?<![\w$.])[A-Za-z_$][\w$]*(?![\w$])/g) || []
    ).filter((id) => !ROOT_WORDS.test(id));
    return (
      /import\.meta|__dirname|process\.cwd\(\)/.test(d) ||
      (ids.length && ids.every((id) => isRepoRoot(text, id, depth + 1)))
    );
  });
}

function isSourceExpr(text, expr, depth = 0, seen = new Set()) {
  expr = expr.replace(IMPORT_CALL, ' ').trim();
  if (depth > 5) return false;
  const join = expr.match(/^path\s*\.\s*(?:join|resolve)\s*\(/);
  if (join) {
    const [base, ...rest] = callArgs(expr.slice(join[0].length));
    if (!base) return false;
    if (CWD_SEGMENT.test(base) || isSourceExpr(text, base, depth + 1, seen)) return true;
    if (!isRepoRoot(text, base)) return false;
    if (rest[0] && SEGMENT.test(rest[0]) && /^['"]\w+['"]$/.test(rest[0])) return true;
    return rest.some((a) => isSourceExpr(text, a, depth + 1, seen));
  }
  if (LITERAL_PATH.test(expr) || TEMPLATE_PATH.test(expr)) return true;
  for (const m of expr.matchAll(/(?<![\w$.])[A-Za-z_$][\w$]*(?![\w$]|\s*[.(])/g)) {
    const id = m[0];
    if (IGNORED.has(id) || IGNORED_WORDS.has(id) || seen.has(id)) continue;
    seen.add(id);
    const name = escapeRe(id);
    for (const d of definitions(text, id)) if (isSourceExpr(text, d, depth + 1, seen)) return true;
    // parâmetro de função com nome: fn = (id) => …, function fn(id) → argumentos nas chamadas fn(…)
    const fnPatterns = [
      re(
        String.raw`([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(?\s*(?:[\w$]+\s*,\s*)*${name}(?:\s*,\s*[\w$]+(?:\s*=\s*[^,()]+)?)*\s*\)?\s*=>`,
      ),
      re(String.raw`function\s+([A-Za-z_$][\w$]*)\s*\([^)]*?(?<![\w$])${name}(?![\w$])[^)]*\)`),
    ];
    for (const fnRe of fnPatterns) {
      for (const f of text.matchAll(fnRe)) {
        for (const call of text.matchAll(re(String.raw`(?<![\w$.])${escapeRe(f[1])}\s*\(`))) {
          if (call.index === f.index) continue;
          if (isSourceExpr(text, readExpr(text, call.index + call[0].length), depth + 1, seen)) return true;
        }
      }
    }
    // parâmetro de callback anónimo: [ … ].map((id) => …) ou LISTA.map((id) => …)
    const cb = re(
      String.raw`(\]|[\w$]+)\s*\.\s*(?:map|forEach|flatMap|some|every|filter)\s*\(\s*(?:async\s*)?\(?\s*${name}\s*\)?\s*=>`,
    );
    for (const c of text.matchAll(cb)) {
      const list =
        c[1] === ']'
          ? text.slice(Math.max(0, c.index - 600), c.index + 1).match(/\[[^[\]]*\]$/)?.[0] || ''
          : c[1];
      if (isSourceExpr(text, list, depth + 1, seen)) return true;
    }
  }
  return false;
}

export function sourceReads(raw) {
  const text = stripComments(raw);
  const hits = [];
  for (const m of text.matchAll(READ_CALL)) {
    const arg = readExpr(text, m.index + m[0].length);
    if (isSourceExpr(text, arg)) hits.push(arg.trim().replace(/\s+/g, ' ').slice(0, 100));
  }
  return hits;
}

const files = [
  ...fs.readdirSync(path.join(root, 'tests')).filter((n) => n.endsWith('.mjs')),
  ...fs
    .readdirSync(path.join(root, 'tests', 'e2e'))
    .filter((n) => n.endsWith('.mjs'))
    .map((n) => `e2e/${n}`),
].sort();

const offenders = [];
for (const name of files) {
  if (SOURCE_READERS.includes(name)) continue;
  const hits = sourceReads(fs.readFileSync(path.join(root, 'tests', name), 'utf8'));
  if (hits.length) offenders.push(`${name}: ${hits.join(' | ')}`);
}
for (const name of SOURCE_READERS) {
  if (!files.includes(name) && name !== 'format-check-smoke.mjs')
    offenders.push(`${name}: está em SOURCE_READERS mas não existe`);
}

if (offenders.length) {
  console.error(`Testes que leem código-fonte como texto (${offenders.length}):\n${offenders.join('\n')}`);
  process.exit(1);
}
console.log(
  `no-source-text-tests-smoke: ${files.length} testes, nenhum lê código-fonte fora de SOURCE_READERS`,
);
