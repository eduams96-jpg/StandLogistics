// Pacote por pessoa (v0.93 2C): POST /api/comm/packs/:fairId/:workerId junta a documentação da pessoa num
// PDF e devolve-o (pdf), envia-o por SMTP (email) ou devolve um .eml com o PDF anexado (eml).
// GET /api/comm/packs/:fairId: pré-visualização do ecrã «Pacotes por pessoa» (documentos de cada pessoa, com
// os ficheiros em falta ou num formato que o pacote não junta).
import fs from 'node:fs';
import path from 'node:path';
import { db, FILES_DIR, getRecord, listRecords, upsertRecord, audit } from '../db.mjs';
import { safeName } from '../attachment-helpers.mjs';
import { buildPackPdf, packFormatOk, UNSUPPORTED_FORMAT } from '../comm-pack-pdf.mjs';
import { buildMimeMessage, rfc5987, sendMail, smtpStatus } from '../smtp.mjs';
import {
  DOC_KINDS,
  DOC_KIND_LABELS,
  packForPerson,
  packDocLabels,
  recordPeople,
} from '../../public/modules/comm-packs.js';

const MAX_INPUT_BYTES = 60 * 1024 * 1024;
const MAX_ITEMS = 80;
const MAX_PAGES = 300;
// Muitos servidores de e-mail recusam mensagens acima de ~25 MB (o base64 soma um terço).
const MAX_EMAIL_PDF_BYTES = 20 * 1024 * 1024;
const CHANNELS = { pdf: 'pacote', email: 'smtp', eml: 'mailto' };
const str = (v) => String(v ?? '').trim();

function fairAttachments(fairId, entityIds) {
  const ids = [...new Set(entityIds.map(String).filter(Boolean))];
  const inIds = ids.length
    ? ` OR (entity_type IN ('travel','accommodation','project') AND entity_id IN (${ids.map(() => '?').join(',')}))`
    : '';
  const rows = db
    .prepare(
      `SELECT * FROM attachments WHERE archived=0 AND (fair_id=? OR (entity_type='fair' AND entity_id=?)${inIds}) ORDER BY created_at`,
    )
    .all(fairId, fairId, ...ids);
  // Nunca anexos de outra feira, mesmo pendurados num registo desta.
  return rows.filter((a) => !a.fair_id || String(a.fair_id) === fairId);
}

// Só ficheiros dentro da pasta de dados (o caminho vem da base, nunca do pedido).
function readAttachment(a) {
  const full = path.resolve(FILES_DIR, String(a.relative_path || ''));
  if (!full.startsWith(FILES_DIR + path.sep)) return { error: 'caminho inválido' };
  try {
    const st = fs.statSync(full);
    if (!st.isFile()) return { error: 'ficheiro em falta' };
    return { full, size: st.size };
  } catch {
    return { error: 'ficheiro em falta' };
  }
}

// Para a pré-visualização: o ficheiro existe e é PDF/PNG/JPG? (lê só os primeiros bytes)
function unreadableReason(a) {
  const f = readAttachment(a);
  if (f.error) return f.error;
  try {
    const fd = fs.openSync(f.full, 'r');
    try {
      const head = Buffer.alloc(16);
      const n = fs.readSync(fd, head, 0, 16, 0);
      return packFormatOk(head.subarray(0, n)) ? '' : UNSUPPORTED_FORMAT;
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return 'ficheiro em falta';
  }
}

// Dados da feira para os pacotes (equipa, viagens, hotéis, anexos e as pessoas com contactos).
function fairPackData(fairId) {
  const team = listRecords('fair_team', { fairId }),
    travels = listRecords('travel', { fairId }),
    stays = listRecords('accommodation', { fairId }),
    projects = listRecords('project', { fairId });
  const attachments = fairAttachments(
    fairId,
    [...travels, ...stays, ...projects].map((r) => r.id),
  );
  const workers = [...new Set(team.map((t) => str(t.workerId)))]
    .map((id) => getRecord('worker', id))
    .filter(Boolean);
  return { team, travels, stays, attachments, workers };
}

function previewPacks(fairId, fair) {
  const data = fairPackData(fairId);
  const ids = [
    ...new Set([
      ...data.team.map((t) => str(t.workerId)),
      ...[...data.travels, ...data.stays].flatMap((r) => recordPeople(r)),
    ]),
  ].filter(Boolean);
  const byId = new Map(data.attachments.map((a) => [String(a.id), a]));
  const reasons = new Map();
  const people = [];
  for (const id of ids) {
    const w = getRecord('worker', id);
    if (!w || w.archived) continue;
    const pack = packForPerson({ workerId: id, fair, ...data });
    const items = pack.items.slice(0, MAX_ITEMS).map((it) => {
      if (!reasons.has(it.attId)) reasons.set(it.attId, unreadableReason(byId.get(it.attId)));
      const why = reasons.get(it.attId);
      return why ? { ...it, unreadable: why } : it;
    });
    people.push({
      workerId: id,
      name: str(w.name),
      phone: str(w.phone),
      email: str(w.email),
      items,
    });
  }
  people.sort((a, b) => a.name.localeCompare(b.name, 'pt'));
  return { fair: { id: fairId, name: str(fair.name) }, people, smtp: smtpStatus().configured };
}

export async function handleCommPackRoutes(ctx, { req, res, p, method }) {
  const { jsonRes, bad, readJson, auth, requireWrite, send } = ctx;
  const pv = method === 'GET' && p.match(/^\/api\/comm\/packs\/([^/]+)$/);
  if (pv) {
    const u = auth(req, res);
    if (!u) return;
    let fid;
    try {
      fid = decodeURIComponent(pv[1]);
    } catch {
      return bad(res, 400, 'bad_request');
    }
    const fair = getRecord('fair', fid);
    if (!fair) return bad(res, 404, 'fair_not_found');
    return jsonRes(res, 200, { ok: true, ...previewPacks(fid, fair) });
  }
  const m = p.match(/^\/api\/comm\/packs\/([^/]+)\/([^/]+)$/);
  if (!m || method !== 'POST') return false;
  const u = auth(req, res);
  if (!u) return;
  if (!requireWrite(u, res)) return;
  let fairId, workerId;
  try {
    fairId = decodeURIComponent(m[1]);
    workerId = decodeURIComponent(m[2]);
  } catch {
    return bad(res, 400, 'bad_request');
  }
  const b = (await readJson(req)) || {};
  const channel = str(b.channel || 'pdf');
  if (!Object.hasOwn(CHANNELS, channel)) return bad(res, 400, 'channel_invalid');
  const fair = getRecord('fair', fairId);
  if (!fair) return bad(res, 404, 'fair_not_found');
  const worker = getRecord('worker', workerId);
  if (!worker) return bad(res, 404, 'worker_not_found');
  const { team, travels, stays, attachments, workers } = fairPackData(fairId);
  const inTeam = team.some((t) => str(t.workerId) === workerId);
  const inRecords = [...travels, ...stays].some((r) => recordPeople(r).includes(workerId));
  if (!inTeam && !inRecords) return bad(res, 403, 'worker_not_in_fair');

  const include = Array.isArray(b.include)
    ? b.include.map(String).filter((k) => DOC_KINDS.includes(k))
    : DOC_KINDS;
  const exclude = Array.isArray(b.exclude) ? b.exclude.map(String) : [];
  const pack = packForPerson({
    workerId,
    fair,
    travels,
    stays,
    attachments,
    team,
    workers,
    include,
    exclude,
  });
  pack.items = pack.items.slice(0, MAX_ITEMS);
  const byId = new Map(attachments.map((a) => [String(a.id), a]));
  const files = [],
    skipped = [];
  let total = 0;
  for (const it of pack.items) {
    const a = byId.get(it.attId),
      f = readAttachment(a);
    if (f.error) {
      skipped.push({ id: it.attId, name: it.fileName, reason: f.error });
      continue;
    }
    if (total + f.size > MAX_INPUT_BYTES) {
      skipped.push({ id: it.attId, name: it.fileName, reason: 'excede o limite de 60 MB do pacote' });
      continue;
    }
    total += f.size;
    files.push({ id: it.attId, name: it.fileName, mime: a.mime_type, bytes: fs.readFileSync(f.full) });
  }
  const built = await buildPackPdf({
    infoLines: include.includes('info') ? pack.info.lines : [],
    files,
    maxPages: MAX_PAGES,
  });
  skipped.push(...built.skipped);
  const skippedIds = new Set(skipped.map((s) => s.id));
  const sentItems = pack.items.filter((it) => !skippedIds.has(it.attId));
  const docs = packDocLabels({ items: sentItems }, include);
  const fileName = `${str(worker.name) || 'Pessoa'}.pdf`;
  const subject = str(b.subject) || `Documentação — ${str(fair.name) || 'Feira'}`;
  const text =
    str(b.text) ||
    `Olá ${str(worker.name)},\n\nSegue em anexo a tua documentação para ${str(fair.name)}` +
      ` (${docs.join(', ') || DOC_KIND_LABELS.info}).\n`;
  const pdf = Buffer.from(built.pdf);
  const attachment = { filename: fileName, contentType: 'application/pdf', content: pdf };
  const summary = { items: sentItems, missing: pack.missing, skipped };

  if (channel === 'email') {
    if (!smtpStatus().configured) return bad(res, 400, 'smtp_not_configured');
    if (!str(worker.email)) return bad(res, 400, 'worker_email_required');
    if (pdf.length >= MAX_EMAIL_PDF_BYTES)
      return bad(res, 400, 'pack_too_large_for_email', { bytes: pdf.length });
    try {
      await sendMail({ to: worker.email, subject, text, attachments: [attachment] });
    } catch (e) {
      audit(u.id, 'email', str(worker.email), 'send_email_failed', null, { subject, error: e.message });
      return bad(res, 400, e.deliveryUncertain ? 'smtp_delivery_uncertain' : e.message);
    }
  }
  upsertRecord(
    'communication_log',
    {
      // «Preparar» para o WhatsApp descarrega o PDF e abre o wa.me: fica no Histórico como WhatsApp.
      channel: channel === 'pdf' && b.via === 'whatsapp' ? 'whatsapp' : CHANNELS[channel],
      pack: true,
      fairId,
      workerId,
      recipientName: str(worker.name),
      to: channel === 'pdf' ? str(worker.phone) || str(worker.email) : str(worker.email),
      subject,
      templateName: 'Pacote por pessoa',
      docs,
      createdAt: new Date().toISOString(),
    },
    u.id,
  );
  if (channel === 'email') return jsonRes(res, 200, { ok: true, sent: true, ...summary });
  const info = encodeURIComponent(JSON.stringify(summary));
  if (channel === 'eml') {
    const eml = buildMimeMessage({
      from: smtpStatus().from,
      to: str(worker.email),
      subject,
      text,
      attachments: [attachment],
      extraHeaders: ['X-Unsent: 1'],
    });
    return send(res, 200, eml, {
      'Content-Type': 'message/rfc822; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Pack-Info': info,
    });
  }
  const safe = safeName(fileName),
    fallback = safe.replace(/[^\x20-\x7e]/g, '_');
  return send(res, 200, pdf, {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${fallback}"; filename*=UTF-8''${rfc5987(fileName)}`,
    'Cache-Control': 'no-store',
    'X-Pack-Info': info,
  });
}
