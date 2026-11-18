// Documentos obrigatórios em falta (regras da feira × equipa). Puro: browser e servidor.
import { active, day } from '../fair-status/text.js';

// Fim da feira para validades: desmontagem, senão fim do evento, senão início.
export const fairEnd = (fair = {}) => day(fair.dismantleEnd || fair.eventEnd || fair.eventStart);

// Todas as regras da feira (ou globais); validade até ao fim da desmontagem.
export function documentMissing(data, teamIds) {
  const fair = data.fair || {};
  const fid = String(fair.id ?? '');
  const rules = active(data.fair_doc_rule).filter((r) => !r.fairId || String(r.fairId) === fid);
  const types = [...new Set(rules.flatMap((r) => r.types || []))];
  if (!types.length) return [];
  const end = fairEnd(fair);
  const valid = (expiry) => !end || (day(expiry) && day(expiry) >= end);
  const docs = new Set();
  for (const doc of active(data.documents)) {
    if (doc.expiry && end && day(doc.expiry) < end) continue;
    docs.add(`${doc.workerId}|${String(doc.type || '').toLowerCase()}`);
  }
  const workers = new Map(active(data.workers).map((w) => [String(w.id), w]));
  const missing = [];
  for (const wid of teamIds) {
    const w = workers.get(wid);
    if (!w) continue;
    for (const type of types) {
      const ok =
        type === 'CC ou Passaporte'
          ? (w.ccNumber && valid(w.ccExpiry)) || (w.passportNumber && valid(w.passportExpiry))
          : docs.has(`${wid}|${String(type).toLowerCase()}`);
      if (!ok) missing.push({ workerId: wid, type });
    }
  }
  return missing;
}
