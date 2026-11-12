// Dados de uma feira tal como a ficha os recebe (GET /api/fairs/:id/workspace). Usado pelo handler
// da ficha e pelo modelo "O que falta" no servidor (Hoje e resumo semanal), para os dois verem o mesmo.
import { db, listRecords, listFairRecordsByTypes } from './db.mjs';
import { fairStatus } from '../public/modules/fair-status/index.js';

const REMOTE_TYPES = [
  'contact',
  'occurrence',
  'rfq',
  'invoice',
  'fair_doc_rule',
  'fair_checklist',
  'fair_attendance',
  'fair_closeout',
  'fair_transport_doc',
];
const FULL_TYPES = ['project', 'travel', 'accommodation', 'truck', 'requirement', 'task', 'budget', 'cost'];

const attachmentRow = (r) => ({ ...r, size: Number(r.size), archived: !!r.archived });

// Listas globais que não dependem da feira; o Hoje passa-as uma vez para todas as feiras.
export function sharedWorkspaceLists() {
  return {
    allFairs: listRecords('fair', { archived: 'all' }),
    suppliers: listRecords('supplier', { archived: 'all' }),
    allTeam: listRecords('fair_team', { archived: 'all' }),
    availability: listRecords('availability', { archived: 'all' }),
    workers: listRecords('worker', { archived: 'all' }),
    documents: listRecords('document', { archived: 'all' }),
  };
}

export function fairWorkspace(fairId, { baseOps = false, shared = sharedWorkspaceLists() } = {}) {
  const fair = shared.allFairs.find((x) => String(x.id) === String(fairId));
  if (!fair) return null;
  const out = { mode: baseOps ? 'ops' : 'full', fair, suppliers: shared.suppliers };
  const byFair = listFairRecordsByTypes(fairId, REMOTE_TYPES, { archived: 'all' });
  for (const type of REMOTE_TYPES) out[type] = byFair[type] || [];
  out.files = db
    .prepare(
      `SELECT * FROM attachments WHERE archived=0 AND (fair_id=? OR (entity_type='fair' AND entity_id=?)) ORDER BY created_at DESC`,
    )
    .all(String(fairId), String(fairId))
    .map(attachmentRow);
  if (!baseOps) {
    const byFull = listFairRecordsByTypes(fairId, FULL_TYPES, { archived: 'all' });
    out.allFairs = shared.allFairs;
    out.allTeam = shared.allTeam;
    out.availability = shared.availability;
    out.workers = shared.workers;
    out.documents = shared.documents;
    out.fair_team = shared.allTeam.filter((x) => String(x.fairId) === String(fairId));
    for (const type of FULL_TYPES) out[type] = byFull[type] || [];
  }
  return out;
}

// Estado "O que falta" de uma feira no servidor.
export function fairStatusFor(fairId, { today, shared } = {}) {
  const ws = fairWorkspace(fairId, { shared });
  return ws ? fairStatus(ws, { today }) : null;
}

// Linhas do Hoje (operationalCommandCenter): preparação, prontidão e pendências do modelo único.
export function applyFairStatus(rows, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const shared = sharedWorkspaceLists();
  for (const row of rows) {
    const st = fairStatusFor(row.fairId, { today, shared });
    if (!st) continue;
    const open = st.pendencias.filter((p) => p.gravidade !== 'info');
    row.score = st.preparacao.pct;
    row.configured = st.preparacao.configurada;
    row.readiness = !st.preparacao.configurada
      ? 'setup'
      : { bad: 'critical', warn: 'attention', ok: 'ready' }[st.semaforo.estado];
    row.status = {
      semaforo: st.semaforo,
      pendencias: open.length,
      fase: st.fase,
      pendenciasLista: open.map(({ area, texto, gravidade, prazo }) => ({ area, texto, gravidade, prazo })),
    };
  }
  return rows;
}

// Resultado de operationalCommandCenter (Hoje): aplica o modelo e recalcula os totais por prontidão.
export function withFairStatus(command) {
  applyFairStatus(command.fairs || []);
  const count = { critical: 0, attention: 0, ready: 0, setup: 0 };
  for (const f of command.fairs || []) count[f.readiness] = (count[f.readiness] || 0) + 1;
  Object.assign(command.summary || {}, {
    criticalFairs: count.critical,
    attentionFairs: count.attention,
    readyFairs: count.ready,
    setupFairs: count.setup,
  });
  return command;
}
