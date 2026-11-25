// Retenção de backups e snapshots de rollback (auditoria v0.89, C6).
import assert from 'node:assert/strict';
import { backupsToPrune, rollbackSnapshotsToPrune, backupKind } from '../app/backup-retention.mjs';

const at = (iso) => iso.replace(/[:.]/g, '-') + '-bkp_x';
const day = (n) => new Date(Date.UTC(2026, 10, 25) - n * 864e5).toISOString();

assert.equal(backupKind('automatic-startup'), 'daily');
assert.equal(backupKind('manual'), 'manual');
assert.equal(backupKind('pre-update-0.89.0'), 'safety');
assert.equal(backupKind('pre-restore'), 'safety');
assert.equal(backupKind('post-migration-verified'), 'manual');
assert.equal(backupKind(''), 'daily');

// 1. O caso real: um diário por dia durante 120 dias e, nos últimos 2 dias, 20 atualizações seguidas.
{
  const list = [];
  for (let i = 0; i < 120; i++)
    list.push({ name: at(day(i)), createdAt: day(i), reason: 'automatic-startup' });
  for (let i = 0; i < 20; i++) {
    const t = new Date(Date.parse(day(0)) - i * 3600e3).toISOString();
    list.push({ name: at(t) + i, createdAt: t, reason: `pre-update-0.${70 + i}.0` });
  }
  const pruned = new Set(backupsToPrune(list));
  const kept = list.filter((b) => !pruned.has(b.name));
  const keptDaily = kept.filter((b) => b.reason === 'automatic-startup').map((b) => b.createdAt);
  // os 14 dias mais recentes ficam todos
  for (let i = 0; i < 14; i++) assert.ok(keptDaily.includes(day(i)), `falta o diário de há ${i} dias`);
  // há sempre algo com mais de 7 dias, de 30 dias e de ~4 meses atrás
  assert.ok(keptDaily.some((d) => d <= day(8)));
  assert.ok(keptDaily.some((d) => d <= day(30)));
  assert.ok(
    keptDaily.some((d) => d <= day(100)),
    'um mensal antigo deve ficar',
  );
  // as atualizações não empurram os diários: só ficam as 5 mais recentes
  assert.equal(kept.filter((b) => b.reason.startsWith('pre-update')).length, 5);
  // o total fica limitado
  assert.ok(kept.length <= 14 + 8 + 6 + 5 + 1, `ficaram ${kept.length}`);
}

// 2. O backup a repor e o mais recente nunca se apagam; manuais ficam até 10.
{
  const list = [];
  for (let i = 0; i < 15; i++) list.push({ name: 'm' + i, createdAt: day(i), reason: 'manual' });
  list.push({ name: 'old-safety', createdAt: day(400), reason: 'pre-restore' });
  for (let i = 0; i < 6; i++) list.push({ name: 's' + i, createdAt: day(i), reason: 'pre-update-x' });
  const pruned = backupsToPrune(list, { retain: ['m14'] });
  assert.ok(!pruned.includes('m14'), 'o backup retido não pode ser apagado');
  assert.ok(!pruned.includes('m0'));
  assert.deepEqual(pruned.filter((n) => n.startsWith('m')).sort(), ['m10', 'm11', 'm12', 'm13']);
  assert.ok(pruned.includes('old-safety'));
}

// 3. Snapshots de rollback: ficam os 3 mais recentes e o protegido.
{
  const names = [
    '20261020-081715.660490400-v0.43.0',
    '20261030-081605.916727200-v0.47.0',
    '20261101-123625.048242300-v0.49.0',
    '20261124-100000.000000000-v0.87.0',
    '20261125-090000.000000000-v0.88.0',
    '20261125-130000.000000000-pre-rollback',
  ];
  assert.deepEqual(
    rollbackSnapshotsToPrune(names, { keep: 3, protect: '20261030-081605.916727200-v0.47.0' }).sort(),
    ['20261020-081715.660490400-v0.43.0', '20261101-123625.048242300-v0.49.0'],
  );
}
console.log('PASS backup-retention-smoke');
