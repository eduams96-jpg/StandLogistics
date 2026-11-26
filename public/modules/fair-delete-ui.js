// Eliminar uma feira concluída/arquivada: pede o nome da feira e apaga em cascata (DELETE /api/fairs/:id).
import { askText } from './ask-dialog.js';

/** Devolve true se a feira foi eliminada. */
export async function deleteFairFlow(fair, { api, toast }) {
  const name = String(fair?.name || '').trim();
  const typed = await askText(
    `Eliminar a feira «${name}» e todos os registos dela (viagens, tarefas, custos, arquivo)? Os anexos da feira também deixam de aparecer nas listas.\n` +
      'É feito um backup antes. Para confirmar, escreva o nome da feira.',
  );
  if (typed === null) return false;
  if (typed.trim() !== name) {
    toast('O nome não coincide. A feira não foi eliminada.');
    return false;
  }
  try {
    const r = await api('/fairs/' + encodeURIComponent(fair.id), { method: 'DELETE' });
    toast(`Feira eliminada (${r.deleted} registos).`);
    return true;
  } catch (e) {
    toast(e.message || 'Não foi possível eliminar a feira.');
    return false;
  }
}
