// Limites de estrutura (substituem os antigos limites de bytes por ficheiro):
// 1. módulo ≤ 800 linhas; 2. linha ≤ 200 caracteres (exceto linhas com URL ou data:);
// 3. JS de arranque ≤ referência da v0.51.0 × 1,10; 4. sem dependências circulares.
// Ficheiros antigos em tests/structure-legacy.json estão isentos de 1 e 2, mas não podem crescer;
// a lista só pode diminuir.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { buildGraph, startupGzip, findCycles, listSourceFiles } from '../tools/lib/import-graph.mjs';

const root = path.resolve(import.meta.dirname, '..');
const MAX_LINES = 800;
const MAX_LINE = 200;
const legacyPath = path.join(root, 'tests', 'structure-legacy.json');
const legacy = JSON.parse(fs.readFileSync(legacyPath, 'utf8'));
const errors = [];
const warnings = [];

export function lineViolations(text) {
  return text.split(/\r?\n/).filter((l) => l.length > MAX_LINE && !/https?:\/\/|data:/.test(l)).length;
}

for (const rel of listSourceFiles(root)) {
  const file = path.join(root, rel);
  const text = fs.readFileSync(file, 'utf8');
  const lines = text.split(/\r?\n/).length;
  const longLines = lineViolations(text);
  const old = legacy.files[rel];
  if (old) {
    const bytes = fs.statSync(file).size;
    if (bytes > old.bytes)
      errors.push(
        `${rel} cresceu: ${bytes} bytes > ${old.bytes} (ficheiro antigo — parte-o em vez de crescer)`,
      );
    if (lines <= MAX_LINES && !longLines)
      warnings.push(`${rel} já cumpre as regras — retira-o de structure-legacy.json`);
    continue;
  }
  if (lines > MAX_LINES) errors.push(`${rel} tem ${lines} linhas (máx. ${MAX_LINES})`);
  if (longLines) errors.push(`${rel} tem ${longLines} linha(s) com mais de ${MAX_LINE} caracteres`);
}

// A lista de ficheiros antigos só pode diminuir face à primeira versão gravada no git.
try {
  const first = execFileSync(
    'git',
    ['log', '--diff-filter=A', '--format=%H', '--', 'tests/structure-legacy.json'],
    {
      cwd: root,
      encoding: 'utf8',
    },
  )
    .trim()
    .split('\n')
    .pop();
  if (first) {
    const original = JSON.parse(
      execFileSync('git', ['show', `${first}:tests/structure-legacy.json`], { cwd: root, encoding: 'utf8' }),
    );
    for (const rel of Object.keys(legacy.files)) {
      if (!original.files[rel])
        errors.push(`${rel} foi acrescentado a structure-legacy.json (a lista só pode diminuir)`);
    }
  }
} catch {
  warnings.push('git indisponível: não foi possível confirmar que a lista de ficheiros antigos só diminuiu');
}

const startup = startupGzip(root, 'public/app.js');
const limit = Math.floor(legacy.startupGzipBaseline * 1.1);
if (startup > limit)
  errors.push(
    `JS de arranque (gzip): ${startup} bytes > ${limit} (referência ${legacy.startupGzipBaseline} + 10%)`,
  );

const cycles = findCycles(buildGraph(root, listSourceFiles(root)));
for (const c of cycles) errors.push(`Dependência circular: ${c.join(' → ')}`);

for (const w of warnings) console.log(`AVISO ${w}`);
if (errors.length) {
  console.log(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`PASS structure-budget-smoke (arranque gzip ${startup}/${limit} bytes)`);
}
