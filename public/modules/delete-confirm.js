// Confirmação de eliminação com as consequências escritas (auditoria F2.5): o que acontece aos custos
// ligados e aos anexos. O servidor calcula-as em GET /api/records/:type/:id/impact.
import { formatMoney } from './money/currency.js';
import { __pl } from './fair-page/pl.js';

const sum = (list) => (list || []).reduce((s, x) => s + (Number(x) || 0), 0);

/** Texto da confirmação. `impacts` = respostas do /impact (uma por registo; null se não houver). Puro. */
export function deleteImpactText(question, impacts = []) {
  const list = impacts.filter(Boolean);
  const deleted = list.flatMap((x) => x.costsDeleted || []);
  const kept = list.flatMap((x) => x.costsKept || []);
  const files = list.reduce((s, x) => s + (Number(x.attachments) || 0), 0);
  const lines = [question];
  if (deleted.length)
    lines.push(
      `• ${deleted.length === 1 ? 'O custo adjudicado ligado' : `${deleted.length} custos adjudicados ligados`} (${formatMoney(sum(deleted))}) ${deleted.length === 1 ? 'sai' : 'saem'} do Dinheiro.`,
    );
  if (kept.length)
    lines.push(
      `• ${__pl(kept.length, 'custo já faturado fica', 'custos já faturados ficam')} no Dinheiro como «Gasto» (${formatMoney(sum(kept))}), sem ligação.`,
    );
  if (files)
    lines.push(`• ${__pl(files, 'anexo deixa', 'anexos deixam')} de aparecer (fica guardado nos backups).`);
  if (lines.length === 1) lines.push('• Não há custos nem anexos ligados.');
  lines.push('Esta ação fica registada no histórico.');
  return lines.join('\n');
}

/** Pergunta e devolve true/false. Se o servidor não responder, pergunta sem o detalhe. */
export async function confirmDelete(api, type, ids, question) {
  const list = (Array.isArray(ids) ? ids : [ids]).map(String);
  const impacts = await Promise.all(
    list.map((id) =>
      api(`/records/${encodeURIComponent(type)}/${encodeURIComponent(id)}/impact`).catch(() => null),
    ),
  );
  return globalThis.confirm(deleteImpactText(question, impacts));
}
