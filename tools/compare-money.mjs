// Compara o dinheiro de cada feira antes (v0.55: soma simples dos orçamentos e custos ativos) e agora
// (fairMoney, o modelo da ficha v0.56), numa cópia dos dados reais. A cópia é apagada no fim.
//   node tools/compare-money.mjs [--data <pasta de dados>]
// Escreve tests/CURRENT-MONEY-COMPARE.json e um resumo no ecrã: só nomes/ids das feiras e valores.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { spawnServer } from './lib/spawn-server.mjs';
import { realDataDir, hasRealDb } from './lib/real-data-dir.mjs';
import { copyRealDb, addTempAdmin, removeTempAdmin, loginTempAdmin } from './lib/real-copy.mjs';
import { fairMoney } from '../public/modules/money/fair-money.js';
import { OTHER } from '../public/modules/money/rubrics.js';
import { localDay } from '../public/modules/fair-status/text.js';

const root = path.resolve(import.meta.dirname, '..');
const reportFile = path.join(root, 'tests', 'CURRENT-MONEY-COMPARE.json');
const dataDir = realDataDir(root);
if (!hasRealDb(dataDir)) {
  console.log(`Base de dados real não encontrada (${dataDir}).`);
  process.exit(1);
}

const num = (v) => Number(v) || 0;
const r2 = (n) => Math.round(num(n) * 100) / 100;
const live = (list) => (list || []).filter((x) => x && !x.archived);
const plainSum = (list) => r2(live(list).reduce((s, x) => s + num(x.amount), 0));
const eur = (n) => num(n).toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Uma linha do relatório a partir do workspace da feira (o mesmo objeto que a ficha recebe). */
function moneyCompareRow(ws, today) {
  const fm = fairMoney(ws, { today });
  const T = fm.totais;
  const outras = fm.rubricas.find((r) => r.rubrica === OTHER);
  const old = { orcamentado: plainSum(ws.budget), comprometido: plainSum(ws.cost) };
  const now = { orcamentado: r2(T.orcamentado), comprometido: r2(T.comprometido) };
  return {
    fairId: ws.fair.id,
    nome: ws.fair.name || '—',
    arquivada: !!ws.fair.archived,
    antigo: old,
    novo: now,
    diferenca: {
      orcamentado: r2(now.orcamentado - old.orcamentado),
      comprometido: r2(now.comprometido - old.comprometido),
    },
    outrasDespesas: { orcamentado: r2(outras?.orcamentado), comprometido: r2(outras?.comprometido) },
    faturado: r2(T.faturado),
    pago: r2(T.pago),
    faturasSemCusto: fm.faturasSemCusto.length,
    vencidas: fm.vencidas.length,
  };
}

const { work, copyDir, copy } = await copyRealDb(dataDir, 'sl-dinheiro-');
let server;
try {
  const db = new DatabaseSync(path.toNamespacedPath(copy), { readOnly: true });
  const fairIds = db
    .prepare("SELECT id FROM records WHERE type='fair' ORDER BY id")
    .all()
    .map((x) => x.id);
  db.close();
  const admin = addTempAdmin(copy);
  server = await spawnServer({
    dataDir: copyDir,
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
    rows.push(moneyCompareRow(await r.json(), today));
  }
  await server.stop();
  server = null;
  removeTempAdmin(copy, admin);

  const differ = rows.filter((x) => x.diferenca.orcamentado || x.diferenca.comprometido);
  fs.writeFileSync(
    reportFile,
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        today,
        fairs: rows.length,
        differ: differ.length,
        problems,
        rows,
      },
      null,
      2,
    ),
  );
  for (const x of rows) {
    const d = (k) => (x.diferenca[k] ? ` (${x.diferenca[k] > 0 ? '+' : ''}${eur(x.diferenca[k])})` : '');
    console.log(`\n${x.nome} [${x.fairId}]${x.arquivada ? ' — arquivada' : ''}`);
    console.log(
      `  Orçamento:    antigo ${eur(x.antigo.orcamentado)} → novo ${eur(x.novo.orcamentado)}${d('orcamentado')}`,
    );
    console.log(
      `  Comprometido: antigo ${eur(x.antigo.comprometido)} → novo ${eur(x.novo.comprometido)}${d('comprometido')}`,
    );
    console.log(
      `  Outras despesas ${eur(x.outrasDespesas.comprometido)} · Faturado ${eur(x.faturado)} · ` +
        `faturas sem custo ${x.faturasSemCusto} · vencidas ${x.vencidas}`,
    );
  }
  console.log(
    `\n${rows.length} feira(s); ${differ.length ? `${differ.length} com totais diferentes da v0.55` : 'totais iguais à v0.55 em todas'}.`,
  );
  for (const p of problems) console.log(`AVISO: ${p}`);
  process.exitCode = problems.length ? 1 : 0;
} finally {
  await server?.stop();
  fs.rmSync(work, { recursive: true, force: true });
}
