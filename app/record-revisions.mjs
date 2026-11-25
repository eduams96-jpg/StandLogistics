// Versões anteriores de um registo, lidas do audit_log (concorrência otimista, ver record-merge.mjs).
import { prep, parse } from './db.mjs';

// O registo tal como ficou na versão `rev` (a partir do audit_log), ou null se já não houver registo dela.
export function recordAtRevision(type, id, rev) {
  const x = prep(
    "SELECT after_state FROM audit_log WHERE entity_type=? AND entity_id=? AND json_extract(after_state,'$._rev')=? ORDER BY id DESC LIMIT 1",
  ).get(type, String(id), Number(rev));
  return x ? parse(x.after_state, null) : null;
}
// Quem gravou as versões posteriores a `rev` (ids de utilizador, sem repetir).
export function revisionAuthorsAfter(type, id, rev) {
  return prep(
    "SELECT DISTINCT COALESCE(user_id,'') u FROM audit_log WHERE entity_type=? AND entity_id=? AND json_extract(after_state,'$._rev')>?",
  )
    .all(type, String(id), Number(rev))
    .map((x) => x.u);
}
