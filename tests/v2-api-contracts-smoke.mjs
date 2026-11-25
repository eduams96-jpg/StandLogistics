import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { Readable, Writable } from 'node:stream';
import { fmtDate } from '../ui/src/lib/api.js';
import { openProposalPrint } from '../ui/src/lib/proposal-print.js';
import { openTruckManifestPrint } from '../ui/src/lib/truck-manifest.js';
import { localDay } from '../public/modules/fair-status/text.js';
import { APP_SCHEMA_VERSION, UPDATE_FORMAT } from '../app/version.mjs';

const tmp = fs.mkdtempSync(path.join(import.meta.dirname, '.tmp-v2-contracts-'));
process.env.STAND_DESKTOP = '1';
process.env.STAND_CONFIG_DIR = tmp;
process.env.STAND_DATA_DIR = path.join(tmp, 'data');
process.env.STAND_BACKUP_DIR = path.join(tmp, 'backups');
process.env.STAND_UPDATE_DIR = path.join(tmp, 'updates');
process.env.STAND_LOGIN_FILE = path.join(tmp, 'login.txt');

const { db, getRecord } = await import('../app/db.mjs');
const { ctx } = await import('../app/server-context.mjs');
const { handleRecordRoutes } = await import('../app/routes/record-routes.mjs');
const { handleAttachmentRoutes } = await import('../app/routes/attachment-routes.mjs');
const { handleAccessRoutes } = await import('../app/routes/access-routes.mjs');
const { handleOperationsRoutes } = await import('../app/routes/operations-routes.mjs');
const { handleBackupRoutes } = await import('../app/routes/backup-routes.mjs');
const { handleSystemRoutes } = await import('../app/routes/system-routes.mjs');
const { MAX_PACKAGE_BYTES } = await import('../app/update.mjs');

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function call(route, method, url, { json, raw, source, headers = {}, role = 'admin' } = {}) {
  const bytes = raw ?? (json === undefined ? null : Buffer.from(JSON.stringify(json)));
  const req = Readable.from(source || (bytes ? [bytes] : []));
  req.headers = { ...headers, ...(bytes ? { 'content-length': String(bytes.length) } : {}) };
  req.socket = { remoteAddress: '127.0.0.1' };
  const chunks = [];
  const res = new Writable({
    write(chunk, encoding, callback) {
      chunks.push(Buffer.from(chunk));
      callback();
    },
  });
  res.writeHead = (status, headers) => Object.assign(res, { status, headers });
  const finished = once(res, 'finish');
  const urlObject = new URL(url, 'http://localhost');
  const user = { id: 'audit-fixture', role };
  await route({ ...ctx, auth: () => user }, { req, res, url: urlObject, p: urlObject.pathname, method });
  await finished;
  const body = Buffer.concat(chunks);
  return {
    status: res.status,
    headers: res.headers,
    body,
    json: () => JSON.parse(body),
  };
}

try {
  const records = (method, url, options) => call(handleRecordRoutes, method, url, options);
  const attachments = (method, url, options) => call(handleAttachmentRoutes, method, url, options);
  const updates = (method, url, options) => call(handleSystemRoutes, method, url, options);

  assert.equal(fmtDate('2024-02-29'), '29/02/2024');
  assert.equal(fmtDate('2025-02-29'), '-');

  const authRoute = '/api/auth/desktop';
  assert.equal((await call(handleAccessRoutes, 'POST', authRoute)).status, 200);
  const blockedOrigin = await call(handleAccessRoutes, 'POST', authRoute, {
    headers: { origin: 'https://example.test' },
  });
  assert.equal(blockedOrigin.status, 403);

  const fair = await records('POST', '/api/records/fair', { json: { id: 'fair-fixture', name: 'Feira A' } });
  assert.equal(fair.status, 201);
  const forbidden = await records('POST', '/api/records/automation_rules', {
    role: 'editor',
    json: { id: 'main', weeklyEmail: true },
  });
  assert.equal(forbidden.status, 403);
  assert.equal(getRecord('automation_rules', 'main'), null);

  const id = '/api/records/fair/fair-fixture';
  let releaseSlow;
  const ready = Promise.withResolvers();
  const slow = records('PATCH', id, {
    source: (async function* () {
      ready.resolve();
      await new Promise((resolve) => (releaseSlow = resolve));
      yield Buffer.from('{"city":"Porto"}');
    })(),
  });
  await ready.promise;
  assert.equal((await records('PATCH', id, { json: { venue: 'Pavilhão B' } })).status, 200);
  releaseSlow();
  const updated = (await slow).json().item;
  assert.equal(updated.city, 'Porto');
  assert.equal(updated.venue, 'Pavilhão B');

  const day = localDay();
  const create = (type, json) =>
    records('POST', '/api/records/' + type, { json: { fairId: updated.id, ...json } });
  await create('travel', {
    id: 'travel-fixture',
    type: 'Avião',
    departureDate: day,
    origin: 'OPO',
    destination: 'MXP',
    status: 'Confirmado',
    workerIds: ['worker-fixture'],
  });
  await create('accommodation', {
    id: 'stay-fixture',
    name: 'Hotel A',
    checkIn: day,
    checkOut: day,
    workerIds: ['worker-fixture'],
  });
  await create('truck', {
    id: 'truck-fixture',
    leg: 'ida',
    carrier: 'Transportadora A',
    loadingDate: day,
    price: 80,
  });
  await create('task', { id: 'task-open', title: 'Tarefa v2', status: 'Aberta', dueDate: day });
  await create('task', { id: 'task-complete', title: 'Tarefa concluída v2', done: true, dueDate: day });
  await create('fair_team', { id: 'team-fixture', workerId: 'worker-fixture', workerName: 'Operador' });
  await create('fair_attendance', { workerId: 'worker-fixture', date: day, normalHours: 6 });
  const op = (method, route, options) => call(handleOperationsRoutes, method, route, options);
  const agenda = (await op('GET', '/api/operations/today?limit=50&days=7')).json().agenda;
  for (const entityId of ['travel-fixture', 'stay-fixture', 'truck-fixture', 'task-open']) {
    assert.equal(agenda.find((entry) => entry.entityId === entityId)?.date, day, entityId);
  }
  assert.equal(
    agenda.some((entry) => entry.entityId === 'task-complete'),
    false,
  );
  const { fairPeople } = await import('../public/modules/people/fair-people.js');
  const { fairTransport } = await import('../public/modules/transport/fair-transport.js');
  const { fairWorkspace } = await import('../app/fair-workspace.mjs');
  const ws = fairWorkspace(updated.id);
  const person = fairPeople(ws).pessoas[0];
  assert.equal(person.alojamento.checkin, day);
  assert.equal(person.presencas.horas, 6);
  assert.equal(fairPeople(ws).totais.bilhetesPorConfirmar, 0);
  assert.equal(fairTransport(ws).pernas.ida.camioes[0].transportadora, 'Transportadora A');

  async function quote(id, json) {
    await create('fair_transport_doc', { id, docType: 'freight_quote', carrier: id, ...json });
  }
  await quote('q-export', { exportPrice: 140 });
  await quote('q-import', { importPrice: 220, status: 'Adjudicada' });
  await quote('q-alternative', { exportPrice: 160 });
  const award = (id, options) =>
    op('POST', '/api/fairs/fair-fixture/freight-quotes/' + id + '/award', options);
  assert.equal((await award('q-export', { role: 'viewer' })).status, 403);
  assert.equal((await award('q-export')).status, 200);
  assert.equal((await award('q-export')).status, 200);
  const { listRecords } = await import('../app/db.mjs');
  let commitments = listRecords('cost', { fairId: updated.id });
  assert.equal(commitments.length, 1);
  assert.equal(commitments[0].costStage, 'Adjudicado');
  assert.equal(commitments[0].amount, 140);
  assert.equal(getRecord('fair_transport_doc', 'q-import').status, 'Adjudicada');
  assert.equal(getRecord('truck', 'truck-fixture').quoteId, 'q-export');
  assert.equal((await award('q-alternative')).status, 200);
  assert.equal(getRecord('fair_transport_doc', 'q-export').status, 'Recusada');
  assert.equal(getRecord('fair_transport_doc', 'q-import').status, 'Adjudicada');
  commitments = listRecords('cost', { fairId: updated.id });
  assert.equal(commitments.length, 1);
  assert.equal(commitments[0].linkedEntityId, 'q-alternative');
  assert.equal(
    listRecords('requirement', { fairId: updated.id }).filter(
      (item) => item.qiCapaId === 'truck_contract' && item.completed,
    ).length,
    1,
  );

  const bytes = Buffer.alloc(128 * 1024);
  for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
  const params = new URLSearchParams({
    entityId: updated.id,
    entityType: 'fair',
    fairId: updated.id,
    fileName: 'planta-展.pdf',
    mimeType: 'application/pdf',
  });
  const uploaded = await attachments('POST', '/api/attachments/raw?' + params, { raw: bytes });
  assert.equal(uploaded.status, 201);
  const { item } = uploaded.json();
  assert.equal(item.size, bytes.length);
  assert.equal(item.sha256, hash(bytes));
  assert.equal(item.file_name, params.get('fileName'));
  const metadata = await attachments('POST', '/api/attachments', { json: { dataBase64: 'eA==' } });
  assert.equal(metadata.status, 400);
  assert.equal(metadata.json().error, 'attachment_metadata_required');

  const fileRoute = '/api/attachments/' + item.id;
  const ticket = (await attachments('POST', fileRoute + '/download-ticket')).json().ticket;
  const download = await attachments('GET', '/api/attachments/download?ticket=' + ticket + '&inline=1');
  assert.equal(download.status, 200);
  assert.equal(download.headers['Content-Type'], 'application/pdf');
  assert.match(download.headers['Content-Disposition'], /filename\*=UTF-8''planta-%E5%B1%95\.pdf/);
  assert.deepEqual(download.body, bytes);
  assert.equal((await attachments('GET', '/api/attachments/download?ticket=' + ticket)).status, 404);
  assert.equal((await attachments('DELETE', fileRoute)).status, 200);
  assert.equal((await attachments('POST', fileRoute + '/download-ticket')).status, 404);

  const fixture = Buffer.alloc(MAX_PACKAGE_BYTES, ' ');
  fixture.write(
    JSON.stringify({
      format: UPDATE_FORMAT,
      product: 'Stand Logistics',
      version: '999.0.0',
      schemaVersion: APP_SCHEMA_VERSION,
      files: [{ path: 'docs/fixture.txt', size: 1, sha256: hash('x'), dataBase64: 'eA==' }],
      remove: [],
    }),
  );
  const stage = await updates('POST', '/api/update/stage', {
    json: { fileName: 'fixture.slupdate', dataBase64: fixture.toString('base64') },
  });
  assert.equal(stage.status, 200);
  assert.equal(stage.json().packageSha256, hash(fixture));
  const pathStaged = path.join(process.env.STAND_UPDATE_DIR, 'staged-fixture.slupdate');
  assert.equal(hash(fs.readFileSync(pathStaged)), hash(fixture));
  assert.equal((await updates('POST', '/api/update/clear')).status, 200);
  assert.equal(fs.existsSync(pathStaged), false);
  const backup = (method, url, options) => call(handleBackupRoutes, method, url, options);
  await records('PATCH', id, { json: { eventStart: day } });
  await create('cost', { id: 'manual-fixture', supplierName: 'Fornecedor V2', amount: 23 });
  const analytics = (await backup('GET', '/api/analytics')).json();
  assert.equal(analytics.suppliers.find((supplier) => supplier.name === 'Fornecedor V2')?.total, 23);
  assert.equal((await backup('POST', '/api/backup', { role: 'editor' })).status, 403);
  assert.equal((await backup('POST', '/api/backup')).status, 200);
  const { items: backups } = (await backup('GET', '/api/backups')).json();
  assert.equal(backups.length, 1);
  await records('PATCH', id, { json: { name: 'Changed after backup' } });
  const restored = await backup('POST', '/api/backup/restore', { json: { name: backups[0].name } });
  assert.equal(restored.status, 200, restored.body.toString());
  assert.equal(restored.json().requiresLogin, true);
  assert.equal(getRecord('fair', 'fair-fixture').name, 'Feira A');

  let html = '';
  let printHandler;
  let printed = 0;
  globalThis.window = {
    open: () => ({
      document: {
        write: (value) => {
          html = value;
        },
        close() {},
        querySelector: () => ({
          addEventListener: (type, handler) => {
            assert.equal(type, 'click');
            printHandler = handler;
          },
        }),
      },
      print: () => printed++,
    }),
  };
  try {
    const fair = { name: 'Feira A & B' };
    openProposalPrint(fair, { projectName: 'Projeto < Norte' }, {}, 'pt');
    assert.match(html, /Projeto &lt; Norte/);
    assert.doesNotMatch(html, /onclick=/);
    printHandler();
    openTruckManifestPrint(fair, { carrier: 'A & B' });
    assert.match(html, /A &amp; B/);
    assert.doesNotMatch(html, /onclick=/);
    printHandler();
    assert.equal(printed, 2);
  } finally {
    delete globalThis.window;
  }
  console.log('PASS v2-api-contracts-smoke');
} finally {
  db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
