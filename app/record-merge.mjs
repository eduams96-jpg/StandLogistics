// Concorrência otimista para PATCH /api/records/:type/:id (auditoria F2.3).
// Cada gravação incrementa `_rev`. Um PATCH feito sobre uma versão antiga (body._rev ou If-Match)
// não apaga as alterações de outra pessoa/janela: junta-se campo a campo com a versão atual,
// e só é recusado (409) se o mesmo campo foi alterado dos dois lados para valores diferentes.
const IGNORED = new Set(['_rev', 'id', 'updatedAt', 'updated_at', 'createdAt', 'created_at']);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * @param {{ current: object, base: object|null, body: object }} args
 *   current = registo como está agora; base = registo na versão que o cliente leu (null se desconhecida);
 *   body = o que o cliente enviou (normalmente o objeto completo antigo com as suas alterações).
 *   lastWriteWins = nos campos que colidem fica o valor do cliente (usado quando as outras versões são do
 *   mesmo utilizador, ex.: gravações automáticas seguidas feitas a partir do mesmo objeto antigo).
 * @returns {{ merged: object, conflict: string[] }} conflict vazio = pode gravar `merged`.
 */
export function mergeStalePatch({ current = {}, base = null, body = {}, lastWriteWins = false }) {
  if (!base)
    return lastWriteWins
      ? { merged: { ...current, ...body }, conflict: [] }
      : { merged: null, conflict: ['*'] };
  const merged = { ...current };
  const conflict = [];
  for (const k of Object.keys(body)) {
    if (IGNORED.has(k)) continue;
    if (same(body[k], base[k])) continue; // o cliente não mexeu neste campo
    if (!same(current[k], base[k]) && !same(current[k], body[k]) && !lastWriteWins) conflict.push(k);
    else merged[k] = body[k];
  }
  return conflict.length ? { merged: null, conflict } : { merged, conflict };
}

/** Versão que o cliente diz ter lido: cabeçalho If-Match (número, aspas opcionais) ou body._rev. */
export function clientRevision(req, body = {}) {
  const raw = req?.headers?.['if-match'] ?? body?._rev;
  const n = Number(
    String(raw ?? '')
      .replace(/^W\//, '')
      .replace(/"/g, ''),
  );
  return Number.isInteger(n) && n > 0 ? n : 0;
}

export function conflictMessage(fields = []) {
  const list = fields.filter((x) => x !== '*');
  return (
    `Outra pessoa alterou este registo entretanto${list.length ? ` (${list.join(', ')})` : ''}. ` +
    'Fecha, volta a abrir e repete a alteração.'
  );
}
