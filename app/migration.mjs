import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { db, now, upsertRecord, j, FILES_DIR, audit, listRecords, diagnostics } from './db.mjs';
import { newId } from './security.mjs';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;

const STORE_MAP = {
  standFairs: 'fair',
  standProjects: 'project',
  standWorkers: 'worker',
  standFairTeam: 'fair_team',
  standTravel20: 'travel',
  standFairAccommodation: 'accommodation',
  standFairLogistics: 'truck',
  standFairRequirementsV2: 'requirement',
  standFairTasks: 'task',
  standFairBudgets: 'budget',
  standCosts: 'cost',
  standFairContacts: 'contact',
  standFairOccurrences: 'occurrence',
  standSuppliersV43: 'supplier',
  standDocuments: 'document',
  standFairArchivesV38: 'fair_archive',
  standRFQsV60: 'rfq',
  standInvoicesV61: 'invoice',
};
const rows = (data, key) => (Array.isArray(data?.[key]) ? data[key] : []);
const safe = (n) =>
  String(n || 'file')
    .replace(/[^\p{L}\p{N}._-]+/gu, '_')
    .slice(0, 150) || 'file';
const hash = (b) => createHash('sha256').update(b).digest('hex');
function normalize(input) {
  if (input?.kind === 'migration-package') return { ...input, _legacyFiles: [] };
  if (input?.kind === 'complete-backup' && input?.app === 'Stand Logistics Manager') {
    return {
      kind: 'migration-package',
      sourceVersion: input.version || 'v0.20 backup',
      exportedAt: input.exportedAt,
      integrity: { errors: 0, warnings: 0 },
      fileManifest: [],
      data: input.localStorage || {},
      _legacyFiles: [
        ...(input.workerFiles || []).map((x) => ({ ...x, _source: 'worker-idb' })),
        ...(input.fairFiles || []).map((x) => ({ ...x, _source: 'fair-idb' })),
      ],
    };
  }
  throw new Error('O ficheiro não é um pacote de migração nem um backup completo válido do Stand Logistics.');
}
function embeddedFiles(pkg) {
  const d = pkg.data || {},
    out = [],
    projects = new Map(rows(d, 'standProjects').map((x) => [String(x.id), x]));
  const fairOf = (x) => x.fairId || projects.get(String(x.projectId || ''))?.fairId || '';
  for (const x of rows(d, 'standTravel20'))
    if (x.attachmentData)
      out.push({
        _source: 'travel-b64',
        id: `travel:${x.id}`,
        fairId: fairOf(x),
        entityType: 'travel',
        entityId: x.id,
        name: x.attachmentName || 'anexo-viagem',
        type: x.attachmentType || 'application/octet-stream',
        data: x.attachmentData,
      });
  for (const x of rows(d, 'standFairRequirementsV2'))
    if (x.attachment?.data)
      out.push({
        _source: 'requirement-b64',
        id: `req:${x.id}`,
        fairId: x.fairId,
        entityType: 'requirement',
        entityId: x.id,
        name: x.attachment.name || x.title || 'anexo-requisito',
        type: x.attachment.type || 'application/octet-stream',
        data: x.attachment.data,
      });
  for (const x of rows(d, 'standFairAccommodation'))
    if (x.attachment?.data)
      out.push({
        _source: 'accommodation-b64',
        id: `stay:${x.id}`,
        fairId: x.fairId,
        entityType: 'accommodation',
        entityId: x.id,
        name: x.attachment.name || x.hotel || 'anexo-alojamento',
        type: x.attachment.type || 'application/octet-stream',
        data: x.attachment.data,
      });
  for (const x of rows(d, 'standFairLogistics'))
    (x.attachments || []).forEach((a, i) => {
      if (a?.data)
        out.push({
          _source: 'truck-b64',
          id: `truck:${x.id}:${i}`,
          fairId: x.fairId,
          entityType: 'truck',
          entityId: x.id,
          name: a.name || `anexo-${i + 1}`,
          type: a.type || 'application/octet-stream',
          data: a.data,
        });
    });
  for (const r of rows(d, 'standRFQsV60'))
    for (const [sid, q] of Object.entries(r.quotes || {}))
      if (q?.attachment?.data)
        out.push({
          _source: 'rfq-b64',
          id: `rfq:${r.id}:${sid}`,
          fairId: r.fairId,
          supplierId: sid,
          entityType: 'rfq',
          entityId: r.id,
          name: q.attachment.name || 'proposta',
          type: q.attachment.type || 'application/octet-stream',
          data: q.attachment.data,
        });
  for (const x of rows(d, 'standInvoicesV61'))
    if (x.attachment?.data)
      out.push({
        _source: 'invoice-b64',
        id: `invoice:${x.id}`,
        fairId: x.fairId,
        supplierId: x.supplierId,
        entityType: 'invoice',
        entityId: x.id,
        name: x.attachment.name || x.number || 'fatura',
        type: x.attachment.type || 'application/octet-stream',
        data: x.attachment.data,
      });
  return out;
}
function allLegacyFiles(pkg) {
  const extras = (pkg._legacyFiles || []).map((x) =>
    x._source === 'worker-idb'
      ? {
          ...x,
          entityType: x.entityType || 'worker',
          entityId: x.entityId || x.workerId,
          workerId: x.workerId,
          name: x.name || 'ficheiro',
          type: x.type || 'application/octet-stream',
        }
      : {
          ...x,
          entityType: 'fair',
          entityId: x.fairId,
          fairId: x.fairId,
          name: x.name || 'documento-feira',
          type: x.type || 'application/octet-stream',
        },
  );
  return [...extras, ...embeddedFiles(pkg)].filter((x) => x.data);
}
export function previewMigration(input) {
  const pkg = normalize(input),
    integrity = pkg.integrity || {},
    counts = {};
  let total = 0;
  for (const [store, type] of Object.entries(STORE_MAP)) {
    counts[type] = rows(pkg.data, store).length;
    total += counts[type];
  }
  const binaryFiles = allLegacyFiles(pkg).length;
  return {
    ok: !Number(integrity.errors || 0),
    kind: input.kind,
    sourceVersion: pkg.sourceVersion || 'desconhecida',
    exportedAt: pkg.exportedAt || null,
    total,
    counts,
    integrity,
    fileManifestCount: Array.isArray(pkg.fileManifest) ? pkg.fileManifest.length : 0,
    binaryFiles,
  };
}
function saveLegacyFile(x, userId) {
  const data = Buffer.from(String(x.data || ''), 'base64');
  if (!data.length) return { skipped: true };
  if (data.length > 25 * 1024 * 1024) return { skipped: true, reason: 'file_too_large', name: x.name };
  const entityType = x.entityType || 'other',
    entityId = String(x.entityId || x.id || 'legacy'),
    sha = hash(data);
  const duplicate = db
    .prepare('SELECT id FROM attachments WHERE entity_type=? AND entity_id=? AND sha256=? AND archived=0')
    .get(entityType, entityId, sha);
  if (duplicate) return { skipped: true, duplicate: true };
  const id = String(x.id || newId('att')),
    dir = path.join(FILES_DIR, safe(entityType), safe(entityId));
  fs.mkdirSync(dir, { recursive: true });
  const rel = path.join(safe(entityType), safe(entityId), `${safe(id)}-${safe(x.name || 'file')}`),
    dest = path.join(FILES_DIR, rel);
  fs.writeFileSync(dest, data);
  const row = {
    id,
    fair_id: x.fairId || null,
    worker_id: x.workerId || null,
    supplier_id: x.supplierId || null,
    entity_type: entityType,
    entity_id: entityId,
    category: x.docType || x.category || x._source || null,
    file_name: x.name || 'file',
    mime_type: x.type || 'application/octet-stream',
    size: data.length,
    sha256: sha,
    relative_path: rel,
    archived: 0,
    created_at: x.addedAt || now(),
  };
  db.prepare(
    `INSERT INTO attachments(id,fair_id,worker_id,supplier_id,entity_type,entity_id,category,file_name,mime_type,size,sha256,relative_path,archived,created_at) ` +
      `VALUES(@id,@fair_id,@worker_id,@supplier_id,@entity_type,@entity_id,@category,@file_name,@mime_type,@size,@sha256,@relative_path,@archived,@created_at) ` +
      `ON CONFLICT(id) DO NOTHING`,
  ).run(row);
  audit(userId, 'attachment', id, 'migration', null, row);
  return { saved: true, id };
}
export function importMigration(input, userId) {
  const pkg = normalize(input),
    prev = previewMigration(input);
  if (!prev.ok)
    throw new Error(
      `O pacote tem ${__pl(pkg.integrity.errors, 'erro', 'erros')} de integridade. Corrige primeiro na v0.20.65.`,
    );
  const runId = newId('mig'),
    created = now();
  db.prepare(
    'INSERT INTO migration_runs(id,source_version,source_exported_at,status,counts,errors,created_at) VALUES(?,?,?,?,?,?,?)',
  ).run(runId, pkg.sourceVersion || '', pkg.exportedAt || null, 'running', '{}', '[]', created);
  try {
    db.exec('BEGIN IMMEDIATE');
    const imported = {};
    for (const [store, type] of Object.entries(STORE_MAP)) {
      const list = rows(pkg.data, store);
      for (const item of list) upsertRecord(type, item, userId, 'migration');
      imported[type] = list.length;
    }
    for (const key of ['standDocumentRulesV36', 'standAlertStateV39', 'standFairFileMeta'])
      if (pkg.data?.[key] !== undefined)
        db.prepare(
          `INSERT INTO settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`,
        ).run(key, j(pkg.data[key]), now());
    db.exec('COMMIT');
    let files = 0,
      filesSkipped = 0;
    for (const x of allLegacyFiles(pkg)) {
      const r = saveLegacyFile(x, userId);
      if (r.saved) files++;
      else filesSkipped++;
    }
    imported.attachments = files;
    imported.attachmentsSkipped = filesSkipped;
    db.prepare('UPDATE migration_runs SET status=?,counts=?,completed_at=? WHERE id=?').run(
      'completed',
      j(imported),
      now(),
      runId,
    );
    return { ok: true, runId, imported, sourceVersion: pkg.sourceVersion || '' };
  } catch (e) {
    try {
      db.exec('ROLLBACK');
    } catch {}
    db.prepare('UPDATE migration_runs SET status=?,errors=?,completed_at=? WHERE id=?').run(
      'failed',
      j([{ message: e.message }]),
      now(),
      runId,
    );
    throw e;
  }
}

function canonical(v) {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v).sort()) if (v[k] !== undefined) out[k] = canonical(v[k]);
    return out;
  }
  return v;
}
function objectHash(v) {
  return createHash('sha256')
    .update(JSON.stringify(canonical(v)))
    .digest('hex');
}
function financeTotals(data) {
  const total = (key, field = 'amount') => rows(data, key).reduce((n, x) => n + Number(x?.[field] || 0), 0);
  return {
    budget: total('standFairBudgets'),
    cost: total('standCosts'),
    invoice: total('standInvoicesV61'),
    awarded: total('standRFQsV60', 'awardedAmount'),
  };
}
export function auditMigration(input) {
  const pkg = normalize(input),
    preview = previewMigration(input),
    types = {},
    missing = [],
    mismatched = [];
  for (const [store, type] of Object.entries(STORE_MAP)) {
    const source = rows(pkg.data, store),
      target = listRecords(type, { archived: 'all' });
    const targetById = new Map(target.map((x) => [String(x.id), x]));
    let matched = 0;
    for (const src of source) {
      if (src?.id == null) continue;
      const id = String(src.id),
        dst = targetById.get(id);
      if (!dst) {
        missing.push({ type, id, label: src.name || src.projectName || src.title || src.number || id });
        continue;
      }
      matched++;
      const expected = { ...src, id },
        { _rev, ...rest } = dst, // _rev é a versão interna (record-merge.mjs), não vem da origem
        actual = { ...rest, id };
      if (objectHash(expected) !== objectHash(actual))
        mismatched.push({
          type,
          id,
          label: src.name || src.projectName || src.title || src.number || id,
          sourceHash: objectHash(expected),
          targetHash: objectHash(actual),
        });
    }
    types[type] = {
      expected: source.length,
      targetTotal: target.length,
      matched,
      missing: source.filter((x) => x?.id != null).length - matched,
      mismatched: mismatched.filter((x) => x.type === type).length,
    };
  }
  const expectedFiles = allLegacyFiles(pkg).map((x) => {
    const data = Buffer.from(String(x.data || ''), 'base64');
    return {
      entityType: x.entityType || 'other',
      entityId: String(x.entityId || x.id || 'legacy'),
      name: x.name || 'file',
      sha256: hash(data),
      size: data.length,
    };
  });
  const targetAttachments = db.prepare('SELECT * FROM attachments WHERE archived=0').all();
  const fileMissing = [];
  for (const f of expectedFiles) {
    const hit = targetAttachments.find(
      (a) =>
        a.entity_type === f.entityType && String(a.entity_id) === String(f.entityId) && a.sha256 === f.sha256,
    );
    if (!hit) fileMissing.push(f);
  }
  const manifestMissing = [];
  for (const m of Array.isArray(pkg.fileManifest) ? pkg.fileManifest : []) {
    const sha = String(m.sha256 || m.hash || ''),
      id = String(m.id || m.attachmentId || ''),
      entityType = String(m.entityType || m.entity_type || ''),
      entityId = String(m.entityId || m.entity_id || '');
    if (!sha && !id) continue;
    const hit = targetAttachments.find(
      (a) =>
        (sha && a.sha256 === sha) ||
        (id && String(a.id) === id) ||
        (entityType &&
          entityId &&
          a.entity_type === entityType &&
          String(a.entity_id) === entityId &&
          (!sha || a.sha256 === sha)),
    );
    if (!hit)
      manifestMissing.push({ id, sha256: sha, entityType, entityId, name: m.name || m.fileName || '' });
  }
  const diag = diagnostics(),
    targetFinance = {
      budget: listRecords('budget', { archived: 'all' })
        .filter((x) => rows(pkg.data, 'standFairBudgets').some((s) => String(s.id) === String(x.id)))
        .reduce((n, x) => n + Number(x.amount || 0), 0),
      cost: listRecords('cost', { archived: 'all' })
        .filter((x) => rows(pkg.data, 'standCosts').some((s) => String(s.id) === String(x.id)))
        .reduce((n, x) => n + Number(x.amount || 0), 0),
      invoice: listRecords('invoice', { archived: 'all' })
        .filter((x) => rows(pkg.data, 'standInvoicesV61').some((s) => String(s.id) === String(x.id)))
        .reduce((n, x) => n + Number(x.amount || 0), 0),
      awarded: listRecords('rfq', { archived: 'all' })
        .filter((x) => rows(pkg.data, 'standRFQsV60').some((s) => String(s.id) === String(x.id)))
        .reduce((n, x) => n + Number(x.awardedAmount || 0), 0),
    },
    sourceFinance = financeTotals(pkg.data);
  const financeDiff = Object.fromEntries(
    Object.keys(sourceFinance).map((k) => [k, Number((targetFinance[k] - sourceFinance[k]).toFixed(2))]),
  );
  const ok =
    preview.ok &&
    missing.length === 0 &&
    mismatched.length === 0 &&
    fileMissing.length === 0 &&
    manifestMissing.length === 0 &&
    Object.values(financeDiff).every((x) => Math.abs(x) < 0.005) &&
    diag.issues.length === 0;
  return {
    ok,
    sourceVersion: pkg.sourceVersion || '',
    preview,
    types,
    missing,
    mismatched,
    files: {
      expectedBinary: expectedFiles.length,
      missingBinary: fileMissing,
      manifestCount: Array.isArray(pkg.fileManifest) ? pkg.fileManifest.length : 0,
      missingManifest: manifestMissing,
    },
    finance: { source: sourceFinance, target: targetFinance, difference: financeDiff },
    diagnostics: { ok: diag.ok, issues: diag.issues, warnings: diag.warnings },
    auditedAt: now(),
  };
}
