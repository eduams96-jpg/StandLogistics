// Compara as contagens de pessoas e deslocações de cada feira antes (derive da v0.56.1) e agora
// (derive atual, com o modelo people/), numa cópia dos dados reais. A cópia e o worktree temporário
// são apagados no fim. Imprime a tabela das diferenças e termina com 0 mesmo havendo diferenças.
//   node tools/compare-people.mjs [--data <pasta de dados>]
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

const root = path.resolve(import.meta.dirname, '..');
const OLD_TAG = 'v0.56.1';
const DERIVE = 'public/modules/fair-status/derive.js';
const dataDir = realDataDir(root);
if (!hasRealDb(dataDir)) {
  console.log(`Base de dados real não encontrada (${dataDir}).`);
  process.exit(1);
}

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
const FIELDS = [
  'pendingTravel',
  'travelPeople',
  'missingStay',
  'roomUnassigned',
  'stayOpen',
  'docMissing',
  'teamIds',
];
const len = (v) => (Array.isArray(v) ? v.length : Number(v) || 0);
const pick = (d) => Object.fromEntries(FIELDS.map((k) => [k, len(d[k])]));

const tree = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sl-pessoas-wt-')), 'v0561');
git('worktree', 'add', '--detach', tree, OLD_TAG);
let work;
let server;
try {
  const { derive: oldDerive } = await import(pathToFileURL(path.join(tree, DERIVE)).href);
  const { derive: newDerive } = await import(pathToFileURL(path.join(root, DERIVE)).href);
  const copied = await copyRealDb(dataDir, 'sl-pessoas-');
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
    const antigo = pick(oldDerive(structuredClone(ws), { today }));
    const novo = pick(newDerive(structuredClone(ws), { today }));
    const diff = FIELDS.filter((k) => antigo[k] !== novo[k]);
    rows.push({ id, nome: ws.fair?.name || '—', antigo, novo, diff });
  }
  await server.stop();
  server = null;
  removeTempAdmin(copied.copy, admin);

  console.log(['feira', ...FIELDS].join(' | '));
  for (const x of rows) {
    const cells = FIELDS.map((k) =>
      x.antigo[k] === x.novo[k] ? `${x.novo[k]}` : `${x.antigo[k]} -> ${x.novo[k]}`,
    );
    console.log([`${x.nome} [${x.id}]`, ...cells].join(' | '));
  }
  const differ = rows.filter((x) => x.diff.length);
  console.log(
    `\n${rows.length} feira(s); ${differ.length ? `${differ.length} com diferenças face à ${OLD_TAG}` : `contagens iguais à ${OLD_TAG} em todas`}.`,
  );
  for (const p of problems) console.log(`AVISO: ${p}`);
} finally {
  await server?.stop();
  if (work) fs.rmSync(work, { recursive: true, force: true });
  try {
    git('worktree', 'remove', '--force', tree);
  } catch {}
  fs.rmSync(path.dirname(tree), { recursive: true, force: true });
  git('worktree', 'prune');
}
