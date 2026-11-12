// Compara a preparação e a prontidão antigas (Hoje até à v0.52) com o modelo único "O que falta",
// numa cópia dos dados reais. Só imprime no ecrã; a cópia é apagada no fim.
//   node tools/compare-preparation.mjs [--data <pasta>]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DatabaseSync, backup } from 'node:sqlite';
import { realDataDir, hasRealDb, DB_FILE } from './lib/real-data-dir.mjs';

const root = path.resolve(import.meta.dirname, '..');

if (process.env.SL_COMPARE_CHILD === '1') {
  // Processo filho: STAND_DATA_DIR aponta para a cópia; db.mjs abre-a ao ser importado.
  const { operationalCommandCenter } = await import('../app/operations.mjs');
  const { fairStatusFor, sharedWorkspaceLists } = await import('../app/fair-workspace.mjs');
  const today = new Date().toISOString().slice(0, 10);
  const shared = sharedWorkspaceLists();
  const rows = operationalCommandCenter().fairs.map((r) => {
    const st = fairStatusFor(r.fairId, { today, shared });
    return {
      nome: r.name,
      inicio: r.start || '—',
      antiga: r.score,
      prontidaoAntiga: r.readiness,
      fase: st.fase,
      nova: st.preparacao.pct,
      semaforo: st.semaforo.label,
      areasOk: `${st.semaforo.ok}/10`,
      pendencias: st.pendencias.filter((p) => p.gravidade !== 'info').map((p) => p.texto),
    };
  });
  process.stdout.write(JSON.stringify(rows));
  process.exit(0);
}

const dataDir = realDataDir(root);
if (!hasRealDb(dataDir)) {
  console.log(`Base de dados real não encontrada (${dataDir}).`);
  process.exit(1);
}
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-preparacao-'));
try {
  const copyDir = path.join(work, 'data');
  fs.mkdirSync(copyDir);
  const source = new DatabaseSync(path.toNamespacedPath(path.join(dataDir, DB_FILE)), { readOnly: true });
  await backup(source, path.toNamespacedPath(path.join(copyDir, DB_FILE)));
  source.close();
  const r = spawnSync(process.execPath, [import.meta.filename], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...process.env,
      SL_COMPARE_CHILD: '1',
      NODE_NO_WARNINGS: '1',
      STAND_DATA_DIR: copyDir,
      STAND_BACKUP_DIR: path.join(work, 'backups'),
      STAND_DISABLE_EXTERNAL_BACKUP: '1',
    },
  });
  if (r.status !== 0) throw Error(`Falhou o cálculo: ${r.stderr}`);
  const rows = JSON.parse(r.stdout.slice(r.stdout.indexOf('[')));
  const READY = { setup: 'Por configurar', critical: 'Crítico', attention: 'Atenção', ready: 'Em dia' };
  for (const x of rows) {
    console.log(`\n${x.nome} (início ${x.inicio}) — fase: ${x.fase}`);
    console.log(
      `  Preparação: antiga ${x.antiga}% → nova ${x.nova}% (${x.nova - x.antiga >= 0 ? '+' : ''}${x.nova - x.antiga})`,
    );
    console.log(
      `  Estado: antigo ${READY[x.prontidaoAntiga] || x.prontidaoAntiga} → novo ${x.semaforo} · ${x.areasOk} áreas em dia`,
    );
    console.log(
      `  O que falta (${x.pendencias.length}): ${x.pendencias.slice(0, 8).join('; ')}${x.pendencias.length > 8 ? '; …' : ''}`,
    );
  }
  if (!rows.length) console.log('Sem feiras ativas.');
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
