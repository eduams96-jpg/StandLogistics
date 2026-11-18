// Compara os KPIs do dinheiro antes (v0.58: soma à mão no Financeiro; fórmula antiga de
// procurementLifecycleReport nas Compras) e agora (moneyOverview, fairMoney no servidor), numa cópia
// dos dados reais. A cópia é apagada no fim. Termina com 0 mesmo havendo diferenças.
//   node tools/compare-money-page.mjs [--data <pasta de dados>]
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { spawnServer } from './lib/spawn-server.mjs';
import { realDataDir, hasRealDb } from './lib/real-data-dir.mjs';
import { copyRealDb, addTempAdmin, removeTempAdmin, loginTempAdmin } from './lib/real-copy.mjs';

const root = path.resolve(import.meta.dirname, '..');
const dataDir = realDataDir(root);
if (!hasRealDb(dataDir)) {
  console.log(`Base de dados real não encontrada (${dataDir}).`);
  process.exit(1);
}

const num = (v) => Number(v) || 0;
const r2 = (n) => Math.round(num(n) * 100) / 100;
const sum = (list) => list.reduce((s, x) => s + num(x.amount), 0);
const isPaid = (x) => ['Paga', 'Pago'].includes(x.status || x.state);
const eur = (n) => num(n).toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Fórmula da v0.58 (procurementLifecycleReport e Financeiro): somas simples dos registos ativos. */
function oldKpis(budgets, costs, invoices) {
  const planned = sum(budgets);
  const awarded = sum(costs.filter((x) => x.costStage === 'Adjudicado'));
  const spent = sum(costs.filter((x) => x.costStage !== 'Adjudicado'));
  return {
    planned: r2(planned),
    awarded: r2(awarded),
    spent: r2(spent),
    invoiced: r2(sum(invoices)),
    paid: r2(sum(invoices.filter(isPaid))),
    remaining: r2(planned - awarded - spent),
  };
}
const NEW_TO_OLD = {
  orcamentado: 'planned',
  adjudicado: 'awarded',
  gasto: 'spent',
  faturado: 'invoiced',
  pago: 'paid',
  saldo: 'remaining',
};
const line = (label, o, n) => {
  const d = r2(n - o);
  return `  ${label.padEnd(12)} antigo ${eur(o).padStart(14)} → novo ${eur(n).padStart(14)}${d ? `  (${d > 0 ? '+' : ''}${eur(d)})` : ''}`;
};

const { work, copyDir, copy } = await copyRealDb(dataDir, 'sl-dinheiro-pagina-');
let server;
try {
  const db = new DatabaseSync(path.toNamespacedPath(copy), { readOnly: true });
  const load = (type) =>
    db
      .prepare('SELECT payload FROM records WHERE type=? AND archived=0')
      .all(type)
      .map((x) => JSON.parse(x.payload))
      .filter((x) => !x.archived);
  const budgets = load('budget');
  const costs = load('cost');
  const invoices = load('invoice');
  const fairsAll = db
    .prepare("SELECT payload FROM records WHERE type='fair'")
    .all()
    .map((x) => JSON.parse(x.payload));
  db.close();

  const admin = addTempAdmin(copy);
  server = await spawnServer({
    dataDir: copyDir,
    env: { STAND_BACKUP_DIR: path.join(work, 'backups'), STAND_LOGIN_FILE: path.join(work, 'login.txt') },
  });
  const token = await loginTempAdmin(server.apiUrl, admin);
  const get = async (p) => {
    const r = await fetch(`${server.apiUrl}${p}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw Error(`${p} ${r.status}`);
    return r.json();
  };
  const money = await get('/money/overview');
  const proc = await get('/procurement/overview');
  await server.stop();
  server = null;
  removeTempAdmin(copy, admin);

  const old = oldKpis(budgets, costs, invoices);
  console.log(
    'KPIs globais — Financeiro (soma à mão, v0.58) e Compras (fórmula antiga) vs. novo (moneyOverview)',
  );
  for (const [nk, ok] of Object.entries(NEW_TO_OLD)) console.log(line(nk, old[ok], money.totals[nk]));
  console.log(`  comprometido ${eur(money.totals.comprometido)} · por pagar ${eur(money.totals.porPagar)}`);
  console.log(`  Compras (procurementLifecycleReport novo): ${JSON.stringify(proc.totals)}`);
  const consistent = Object.entries(NEW_TO_OLD).every(([nk, ok]) => proc.totals[ok] === money.totals[nk]);
  console.log(`  Compras bate com moneyOverview: ${consistent ? 'sim' : 'NÃO'}`);

  console.log('\nPor feira — fairMoney (ficha) vs. linha nova das Compras (e valor antigo)');
  let rowDiffs = 0;
  let oldDiffs = 0;
  for (const f of money.fairs) {
    const row = proc.fairs.find((x) => x.fairId === f.fairId);
    const mine = (x) => String(x.fairId ?? '') === f.fairId;
    const o = oldKpis(budgets.filter(mine), costs.filter(mine), invoices.filter(mine));
    const same = row && Object.entries(NEW_TO_OLD).every(([nk, ok]) => row[ok] === r2(f.money.totais[nk]));
    if (!same) rowDiffs++;
    const diffOld = Object.entries(NEW_TO_OLD).filter(([nk, ok]) => o[ok] !== r2(f.money.totais[nk]));
    if (diffOld.length) oldDiffs++;
    console.log(
      `\n${f.name} [${f.fairId}] — linha nova ${same ? 'igual ao fairMoney' : 'DIFERENTE do fairMoney'}`,
    );
    for (const [nk, ok] of Object.entries(NEW_TO_OLD))
      console.log(
        `  ${nk.padEnd(12)} fairMoney ${eur(f.money.totais[nk]).padStart(14)} | linha ${eur(row?.[ok]).padStart(14)} | v0.58 ${eur(o[ok]).padStart(14)}`,
      );
  }
  const missing = proc.fairs.filter((x) => !money.fairs.some((f) => f.fairId === x.fairId));
  for (const x of missing)
    console.log(`\n${x.name} [${x.fairId}] — só nas Compras (sem orçamento, custos nem faturas)`);
  const arch = fairsAll.filter((f) => f.archived).length;
  console.log(
    `\n${money.fairs.length} feira(s) com dinheiro (${arch} arquivada(s) fora); ${rowDiffs} linha(s) das Compras diferente(s) do fairMoney; ` +
      `${oldDiffs} feira(s) com valores diferentes da v0.58.`,
  );
} finally {
  await server?.stop();
  fs.rmSync(work, { recursive: true, force: true });
}
