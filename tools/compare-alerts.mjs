// Compara os alertas automáticos da v0.58.0 com os de agora, numa cópia dos dados reais: imprime os
// ids acrescentados e retirados (com o título) e os ids iguais cujo título mudou. Só calcula os
// alertas (deriveAutomationEvents), não grava nada. A cópia e a pasta temporária são apagadas no fim.
// Termina com 0 mesmo havendo diferenças.
//   node tools/compare-alerts.mjs [--data <pasta de dados>]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { realDataDir, hasRealDb } from './lib/real-data-dir.mjs';
import { copyRealDb } from './lib/real-copy.mjs';

const root = path.resolve(import.meta.dirname, '..');
const OLD_TAG = 'v0.58.0';
const FILE = 'app/automations.mjs';
const dataDir = realDataDir(root);
if (!hasRealDb(dataDir)) {
  console.log(`Base de dados real não encontrada (${dataDir}).`);
  process.exit(1);
}

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
let oldSource;
try {
  oldSource = git('show', `${OLD_TAG}:${FILE}`);
} catch {
  console.log(`A tag ${OLD_TAG} não existe neste repositório (git fetch --tags?).`);
  process.exit(1);
}

const copied = await copyRealDb(dataDir, 'sl-alertas-');
let db;
try {
  // O motor antigo usa o db.mjs de agora (mesma base, sem migração), com o import corrigido.
  const dbUrl = pathToFileURL(path.join(root, 'app', 'db.mjs')).href;
  const oldDir = fs.mkdtempSync(path.join(copied.work, 'v058-'));
  const oldFile = path.join(oldDir, 'automations.mjs');
  fs.writeFileSync(oldFile, oldSource.replace(/from '\.\/db\.mjs'/, `from '${dbUrl}'`));
  process.env.STAND_DATA_DIR = copied.copyDir;
  ({ db } = await import(dbUrl));
  const before = (await import(pathToFileURL(oldFile).href)).deriveAutomationEvents();
  const after = (await import(pathToFileURL(path.join(root, FILE)).href)).deriveAutomationEvents();

  const byId = (list) => new Map(list.map((e) => [e.id, e]));
  const oldMap = byId(before);
  const newMap = byId(after);
  const line = (e) => `  ${e.id}  [${e.type}/${e.severity}] ${e.title}${e.meta ? ' — ' + e.meta : ''}`;
  const sortByTitle = (a, b) => String(a.title).localeCompare(String(b.title), 'pt');
  const added = after.filter((e) => !oldMap.has(e.id)).sort(sortByTitle);
  const removed = before.filter((e) => !newMap.has(e.id)).sort(sortByTitle);
  const retitled = after
    .filter((e) => oldMap.has(e.id) && oldMap.get(e.id).title !== e.title)
    .sort(sortByTitle);
  const remeta = after.filter((e) => oldMap.has(e.id) && oldMap.get(e.id).meta !== e.meta).sort(sortByTitle);

  console.log(`Dados: ${dataDir}`);
  console.log(`${OLD_TAG}: ${before.length} alerta(s); agora: ${after.length} alerta(s).\n`);
  console.log(`Acrescentados (${added.length}):`);
  for (const e of added) console.log(line(e));
  console.log(`\nRetirados (${removed.length}):`);
  for (const e of removed) console.log(line(e));
  console.log(`\nMesmo id, título novo (${retitled.length}):`);
  for (const e of retitled) console.log(`  ${e.id}  ${oldMap.get(e.id).title} → ${e.title}`);
  console.log(`\nMesmo id, detalhe novo (${remeta.length}):`);
  for (const e of remeta) console.log(`  ${e.id}  ${e.title}: ${oldMap.get(e.id).meta} → ${e.meta}`);
  const same = after.filter((e) => oldMap.has(e.id) && !retitled.includes(e) && !remeta.includes(e));
  console.log(`\nSem mudanças (${same.length}):`);
  for (const e of same.sort(sortByTitle)) console.log(line(e));
} finally {
  try {
    db?.close();
  } catch {}
  fs.rmSync(copied.work, { recursive: true, force: true });
}
