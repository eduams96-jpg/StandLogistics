// Compara duas fotografias de tools/snapshot-behaviour.mjs e imprime as rotas/páginas diferentes.
// Uso: node tools/compare-snapshots.mjs <antes.json> <depois.json>   (código de saída 1 se houver diferenças)
//
// HTML: normaliza só o espaço ENTRE etiquetas (`>\s+<` -> `><`) e no início/fim; o texto dentro dos
// elementos não é normalizado. JSON das rotas: comparação exata (incluindo a ordem das chaves).
//
// Padrões mascarados (relógio): lista explícita, aplicada ao HTML e ao JSON antes de comparar.
const MASKS = [
  // Carimbos de "agora" que o servidor devolve em cada pedido (só estas chaves, não datas de dados).
  [/"(generatedAt|checkedAt|lastRunAt|lastSeenAt|firstSeenAt)":"[^"]*"/g, '"$1":"<hora>"'],
  // Pasta temporária da cópia de dados (nome aleatório) que aparece em caminhos devolvidos pela API.
  [/sl-snap-[A-Za-z0-9]+/g, 'sl-snap-<tmp>'],
  // Hora do dia dos eventos da página Atividade (na base --demo os eventos nascem na hora da semente).
  [/(<time>\d{4}-\d{2}-\d{2} )\d{2}:\d{2}/g, '$1<hh:mm>'],
  // Hora (minuto) de "agora" nos cartões "Última atualização" de Alertas e Atividade.
  [/(<b class="small-kpi">\d{2}\/\d{2}\/\d{4}<\/b><small>)\d{2}:\d{2}/g, '$1<hh:mm>'],
  // Definições mostra a pasta do programa (a árvore --root, diferente antes/depois) e a memória do processo.
  [/Programa: <b>[^<]*<\/b>/g, 'Programa: <b><raiz></b>'],
  [/<b>[\d.]+ [KMG]B<\/b> RSS · <b>[\d.]+ [KMG]B<\/b> heap/g, '<memória> RSS · heap'],
  // Cartão "Performance da sessão" (tempos de renderização e a sua ordem variam de execução para execução).
  [/(<h4>Performance da sessão<\/h4>)[\s\S]*?<\/section>/g, '$1<tempos></section>'],
  // Nome da pasta do backup feito no arranque do servidor (carimbo + id aleatório).
  [/\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-bkp_[0-9a-f-]+/g, '<backup>'],
  // Data e hora (com segundos) desse backup, mostrada em Definições.
  [/\d{2}\/\d{2}\/\d{4} · \d{2}:\d{2}:\d{2}/g, '<data · hora>'],
  // Ids com UUID gerados pelo servidor ao criar registos (na base --demo mudam em cada execução).
  // Tem de ficar depois dos padrões que contêm UUIDs (ex.: nome do backup).
  [/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '<uuid>'],
  // Porta do servidor (muda em cada arranque) nos endereços de rede mostrados em Definições.
  [/(http:\/\/[A-Za-z0-9.\-]+):\d{2,5}\b/g, '$1:<porta>'],
];
import fs from 'node:fs';

const [beforeFile, afterFile] = process.argv.slice(2);
if (!beforeFile || !afterFile) {
  console.error('Uso: node tools/compare-snapshots.mjs <antes.json> <depois.json>');
  process.exit(2);
}
const before = JSON.parse(fs.readFileSync(beforeFile, 'utf8'));
const after = JSON.parse(fs.readFileSync(afterFile, 'utf8'));

// Endereços IP da máquina: máscara só dentro do bloco "Acesso local / rede" de Definições
// (a lista de adaptadores muda de execução para execução); não se aplica ao resto da página.
const NETWORK_BLOCK = /(<div class="network">)([\s\S]*?)(<\/div>)/g;
const IPV4 = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g;
const maskNetwork = (s) => s.replace(NETWORK_BLOCK, (_, a, body, z) => a + body.replace(IPV4, '<ip>') + z);
const mask = (s) => maskNetwork(MASKS.reduce((acc, [re, to]) => acc.replace(re, to), s));
const normHtml = (s) => mask(String(s).replace(/>\s+</g, '><').trim());
const normJson = (v) => mask(JSON.stringify(v));

function firstDiff(a, b) {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const cut = (s) => JSON.stringify(s.slice(Math.max(0, i - 60), i + 100));
  return `posição ${i}: antes ${cut(a)} | depois ${cut(b)}`;
}

let diffs = 0;
function compareGroup(group, norm) {
  const a = before[group] || {};
  const b = after[group] || {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!(key in a)) (console.log(`[${group}] ${key}: só existe depois`), diffs++);
    else if (!(key in b)) (console.log(`[${group}] ${key}: só existe antes`), diffs++);
    else {
      const x = norm(a[key]);
      const y = norm(b[key]);
      if (x !== y) {
        diffs++;
        console.log(`[${group}] ${key}: diferente (${firstDiff(x, y)})`);
      }
    }
  }
  return Object.keys({ ...a, ...b }).length;
}

const nApi = compareGroup('api', normJson);
const nPages = compareGroup('pages', normHtml);
// Erros de página do browser (pageerror) por página; fotografias antigas sem o campo contam como vazias.
const nErr = compareGroup('pageErrors', normJson);
console.log(
  `${nApi} rotas e ${nPages} páginas comparadas (${nErr} com erros de página): ${diffs} diferenças`,
);
process.exit(diffs ? 1 : 0);
