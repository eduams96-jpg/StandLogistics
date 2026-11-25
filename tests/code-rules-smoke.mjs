// Regras de código (teste de estrutura, como o structure-budget; está em SOURCE_READERS):
// 1. no programa desktop (Electron) window.prompt() não funciona — o browser usa askText
//    (public/modules/ask-dialog.js); antes em feedback-round3-v050;
// 2. plurais: nada de "${n} feira(s)" nos textos — usa-se __pl(n, singular, plural), definido ou importado no
//    próprio módulo; antes em review-round2-v049.
import fs from 'node:fs';
import path from 'node:path';
import { listSourceFiles } from '../tools/lib/import-graph.mjs';

const root = path.resolve(import.meta.dirname, '..');
// prompt( solto, window.prompt( ou globalThis.prompt( — mas não obj.prompt( (ex.: ai.prompt) nem askPrompt(.
export const PROMPT = /(?:(?<![\w$.])(?:window|globalThis|self)\s*\.\s*|(?<![\w$.]))prompt\s*\(/;
const errors = [];
for (const rel of listSourceFiles(root).filter((f) => /^(public|app)\//.test(f))) {
  const text = fs.readFileSync(path.join(root, rel), 'utf8');
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1'); // sem comentários
  if (rel.startsWith('public/') && PROMPT.test(code)) errors.push(`${rel}: window.prompt`);
  if (/\$\{[^{}`]{1,90}\} [A-Za-zÀ-ÿ]+\((s|es|is|ns|ões)\)/.test(text))
    errors.push(`${rel}: plural "(s)" depois de um número`);
  const usesPl = /(?<![\w$.])__pl\s*\(/.test(text);
  const hasPl = /(?:const|let|var|function)\s+__pl\b|import\s*\{[^}]*\b__pl\b[^}]*\}\s*from/.test(text);
  if (usesPl && !hasPl) errors.push(`${rel}: usa __pl sem o definir nem importar`);
}
if (errors.length) {
  console.error(`code-rules-smoke: ${errors.length} problema(s)\n${errors.join('\n')}`);
  process.exit(1);
}
console.log('PASS code-rules-smoke');
