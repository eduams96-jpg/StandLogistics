import fs from 'node:fs';
import path from 'node:path';

// Que backups apagar. Antes guardavam-se só as 14 pastas mais recentes, de qualquer tipo: com várias
// atualizações seguidas, os backups "pre-update" empurravam os diários para fora e perdia-se o histórico.
// Agora cada tipo tem a sua quota e os diários seguem avô-pai-filho (dias, semanas, meses).
export const RETENTION = {
  dailyDays: 14, // um backup por dia, nos últimos 14 dias com backup
  weekly: 8, // mais um por semana, nas 8 semanas seguintes
  monthly: 6, // mais um por mês, nos 6 meses seguintes
  manual: 10,
  safety: 5, // pre-update, pre-rollback, pre-restore
};

// Só o backup automático diário entra na rotação por dias/semanas/meses. Os de segurança (pre-update,
// pre-rollback, pre-restore, pre-migration) e todos os outros (manual, post-migration-*, ...) contam por
// quantidade, para nunca se perder um backup pedido de propósito só por ser do mesmo dia.
export function backupKind(reason = '') {
  const r = String(reason || '');
  if (r === 'automatic-startup' || !r) return 'daily';
  if (/^pre-/.test(r)) return 'safety';
  return 'manual';
}

const dayOf = (b) => String(b.createdAt || b.name || '').slice(0, 10);
function weekOf(b) {
  const d = new Date(dayOf(b) + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return dayOf(b);
  const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5);
  return monday.toISOString().slice(0, 10);
}
const monthOf = (b) => dayOf(b).slice(0, 7);

/**
 * @param backups [{ name, createdAt, reason }]
 * @param opts { retain?: string[] } nomes que nunca se apagam (ex.: o backup que se está a repor)
 * @returns nomes a apagar
 */
export function backupsToPrune(backups = [], { retain = [], policy = RETENTION } = {}) {
  const sorted = [...backups].sort((a, b) =>
    String(b.createdAt || b.name).localeCompare(String(a.createdAt || a.name)),
  );
  const keep = new Set(retain.filter(Boolean).map(String));
  if (sorted[0]) keep.add(sorted[0].name); // o mais recente fica sempre
  const byKind = { daily: [], manual: [], safety: [] };
  for (const b of sorted) byKind[backupKind(b.reason)].push(b);
  for (const b of byKind.manual.slice(0, policy.manual)) keep.add(b.name);
  for (const b of byKind.safety.slice(0, policy.safety)) keep.add(b.name);
  // Diários: o mais recente de cada dia, depois de cada semana, depois de cada mês.
  const days = new Set(),
    weeks = new Set(),
    months = new Set();
  let weekly = 0,
    monthly = 0;
  const take = (b) => {
    days.add(dayOf(b));
    weeks.add(weekOf(b));
    months.add(monthOf(b));
    keep.add(b.name);
  };
  for (const b of byKind.daily) {
    if (days.has(dayOf(b))) continue;
    if (days.size < policy.dailyDays) take(b);
    else if (!weeks.has(weekOf(b)) && weekly < policy.weekly) {
      weekly++;
      take(b);
    } else if (!months.has(monthOf(b)) && monthly < policy.monthly) {
      monthly++;
      take(b);
    }
  }
  return sorted.filter((b) => !keep.has(b.name)).map((b) => b.name);
}

// Snapshots de rollback do atualizador (updates/rollback): os mais recentes primeiro pelo nome
// (começam por AAAAMMDD-HHMMSS). `protect` é o snapshot de que o "Reverter" atual depende.
export function rollbackSnapshotsToPrune(names = [], { keep = 3, protect = '' } = {}) {
  const sorted = [...names].sort().reverse();
  const kept = new Set(sorted.slice(0, keep));
  if (protect) kept.add(protect);
  return sorted.filter((n) => !kept.has(n));
}

// Aplica backupsToPrune a uma pasta. Só toca em pastas que são backups desta aplicação (nome com data ISO
// e backup.json), porque a pasta de backup externo é escolhida pelo utilizador.
export function pruneBackupFolder(root, retainName = '') {
  const list = [];
  for (const x of fs.readdirSync(root, { withFileTypes: true })) {
    if (!x.isDirectory() || !/^\d{4}-\d{2}-\d{2}T/.test(x.name)) continue;
    let meta = null;
    try {
      meta = JSON.parse(fs.readFileSync(path.join(root, x.name, 'backup.json'), 'utf8'));
    } catch {}
    if (meta) list.push({ name: x.name, createdAt: meta.createdAt || x.name, reason: meta.reason });
  }
  const removed = [];
  for (const name of backupsToPrune(list, { retain: [retainName] }))
    try {
      fs.rmSync(path.join(root, name), { recursive: true, force: true });
      removed.push(name);
    } catch (e) {
      console.warn('[backup retenção]', e.message);
    }
  return removed;
}

// Pastas .pending-* ficam para trás quando a aplicação fecha a meio de um backup.
export function removePendingBackups(root) {
  let removed = 0;
  for (const x of fs.readdirSync(root, { withFileTypes: true }))
    if (x.isDirectory() && x.name.startsWith('.pending-'))
      try {
        fs.rmSync(path.join(root, x.name), { recursive: true, force: true });
        removed++;
      } catch (e) {
        console.warn('[backup pending]', e.message);
      }
  return removed;
}
