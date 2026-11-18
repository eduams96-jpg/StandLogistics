// Compara as pendências de transportes de cada feira antes (v0.57.0) e agora, numa cópia dos dados
// reais, e imprime a soma das adjudicações por perna (só existe no modelo atual). A cópia e o worktree
// temporário são apagados no fim, mesmo com erro. Termina com 0 mesmo havendo diferenças.
//   node tools/compare-transport.mjs [--data <pasta de dados>]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { spawnServer } from './lib/spawn-server.mjs';
import { realDataDir, hasRealDb } from './lib/real-data-dir.mjs';
import { copyRealDb, addTempAdmin, removeTempAdmin, loginTempAdmin } from './lib/real-copy.mjs';
import { localDay } from '../public/modules/fair-status/text.js';
import { fairTransport } from '../public/modules/transport/fair-transport.js';

const root = path.resolve(import.meta.dirname, '..');
const OLD_TAG = 'v0.57.0';
const STATUS = 'public/modules/fair-status/index.js';
const AREA = 'transportes';
const dataDir = realDataDir(root);
if (!hasRealDb(dataDir)) {
  console.log(`Base de dados real não encontrada (${dataDir}).`);
  process.exit(1);
}

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
const eur = (n) => `${Number(n || 0).toLocaleString('pt-PT')} €`;
const textos = (status) => status.pendencias.filter((p) => p.area === AREA).map((p) => p.texto);

try {
  git('rev-parse', '--verify', '--quiet', `refs/tags/${OLD_TAG}`);
} catch {
  console.log(`A tag ${OLD_TAG} não existe neste repositório (git fetch --tags?).`);
  process.exit(1);
}
const tree = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sl-transporte-wt-')), 'v0570');
git('worktree', 'add', '--detach', tree, OLD_TAG);
let work;
let server;
try {
  const { fairStatus: oldStatus } = await import(pathToFileURL(path.join(tree, STATUS)).href);
  const { fairStatus: newStatus } = await import(pathToFileURL(path.join(root, STATUS)).href);
  const copied = await copyRealDb(dataDir, 'sl-transporte-');
  work = copied.work;
  const db = new DatabaseSync(path.toNamespacedPath(copied.copy), { readOnly: true });
  const fairIds = db
    .prepare("SELECT id FROM records WHERE type='fair' ORDER BY id")
    .all()
    .map((x) => x.id);
  db.close();
  const admin = addTempAdmin(copied.copy);
  server = await spawnServer({
    dataDir: copied.copyDir,
    env: { STAND_BACKUP_DIR: path.join(work, 'backups'), STAND_LOGIN_FILE: path.join(work, 'login.txt') },
  });
  const token = await loginTempAdmin(server.apiUrl, admin);
  const today = localDay();
  const rows = [];
  const problems = [];
  for (const id of fairIds) {
    const r = await fetch(`${server.apiUrl}/fairs/${encodeURIComponent(id)}/workspace`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) {
      problems.push(`Feira não abre: ${id} (${r.status})`);
      continue;
    }
    const ws = await r.json();
    const antes = textos(oldStatus(structuredClone(ws), { today }));
    const agora = textos(newStatus(structuredClone(ws), { today }));
    const t = fairTransport(structuredClone(ws), { today });
    const ida = t.pernas.ida.adjudicacao?.valor ?? 0;
    const volta = t.pernas.volta.adjudicacao?.valor ?? 0;
    rows.push({ id, nome: ws.fair?.name || '—', antes, agora, ida, volta });
  }
  await server.stop();
  server = null;
  removeTempAdmin(copied.copy, admin);

  for (const x of rows) {
    console.log(`${x.nome} [${x.id}]`);
    console.log(`  ${OLD_TAG}: ${x.antes.length ? x.antes.join(' | ') : '(sem pendências de transporte)'}`);
    console.log(`  agora: ${x.agora.length ? x.agora.join(' | ') : '(sem pendências de transporte)'}`);
    console.log(`  adjudicado: ida ${eur(x.ida)} + volta ${eur(x.volta)} = ${eur(x.ida + x.volta)}`);
  }
  const differ = rows.filter((x) => x.antes.join('|') !== x.agora.join('|'));
  console.log(
    `\n${rows.length} feira(s); ${differ.length} com pendências de transporte diferentes da ${OLD_TAG}.`,
  );
  for (const p of problems) console.log(`AVISO: ${p}`);
} finally {
  await server?.stop();
  if (work) fs.rmSync(work, { recursive: true, force: true });
  try {
    git('worktree', 'remove', '--force', tree);
  } catch (e) {
    console.log(
      `AVISO: não consegui remover o worktree temporário ${tree}: ${e.message.split(String.fromCharCode(10))[0]}`,
    );
  }
  fs.rmSync(path.dirname(tree), { recursive: true, force: true });
  git('worktree', 'prune');
}
