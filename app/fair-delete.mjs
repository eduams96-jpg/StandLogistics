// Apagar uma feira concluída/arquivada com tudo o que é dela (bloqueia se houver faturas).
import { db, atomicMutation, getRecord, listRecords, deleteRecord, audit, parse, backupNow } from './db.mjs';
import { LINK_TYPES_BY_RECORD, deleteWithLinkedCosts } from './linked-costs.mjs';
import { planFairDeletion } from '../public/modules/fair-delete-plan.js';

function fairRecords(fairId) {
  const out = {};
  for (const r of db.prepare('SELECT type,payload FROM records WHERE fair_id=?').all(String(fairId))) {
    if (String(r.type).startsWith('control_')) continue;
    (out[r.type] ||= []).push(parse(r.payload, {}));
  }
  return out;
}

export function planForFair(fairId) {
  const fair = getRecord('fair', fairId);
  if (!fair) return null;
  return planFairDeletion({
    fairId,
    fair,
    records: fairRecords(fairId),
    invoices: listRecords('invoice', { archived: 'all' }),
  });
}

// `afterBackup` (opcional) corre entre o backup e a mutação; serve para testar a revalidação.
export async function deleteFairCascade(fairId, userId = null, { afterBackup = null } = {}) {
  const plan = planForFair(fairId);
  if (!plan) return { ok: false, reason: 'not_found', invoiced: [] };
  if (plan.blocked) return { ok: false, reason: plan.reason, invoiced: plan.invoiced };
  await backupNow('before_fair_delete');
  if (afterBackup) await afterBackup();
  const result = atomicMutation(() => {
    // Durante o backup podem ter entrado pedidos (fatura nova, feira reaberta): recalcula o plano.
    const fresh = planForFair(fairId);
    if (!fresh) return { ok: false, reason: 'not_found', invoiced: [] };
    if (fresh.blocked) return { ok: false, reason: fresh.reason, invoiced: fresh.invoiced };
    let n = 0;
    for (const d of fresh.deletes) {
      if (!getRecord(d.type, d.id)) continue; // já saiu com um custo ligado
      if (LINK_TYPES_BY_RECORD[d.type]) deleteWithLinkedCosts(d.type, d.id, userId);
      else deleteRecord(d.type, d.id, userId);
      n++;
    }
    // Anexos da feira que não pertenciam a nenhum registo apagado.
    for (const a of db
      .prepare('SELECT id FROM attachments WHERE archived=0 AND fair_id=?')
      .all(String(fairId))) {
      db.prepare('UPDATE attachments SET archived=1 WHERE id=?').run(a.id);
      audit(userId, 'attachment', a.id, 'archive', null, { reason: 'fair_deleted', id: String(fairId) });
    }
    return { ok: true, deleted: n };
  }, 'delete_fair');
  return result;
}
