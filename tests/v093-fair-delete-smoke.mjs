import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { planFairDeletion } from '../public/modules/fair-delete-plan.js';

// Parte 1: plano puro.
{
  const done = { id: 'f1', name: 'Feira', state: 'Concluída' };
  const recs = { travel: [{ id: 't1' }], task: [{ id: 'k1' }], fair_archive: [{ id: 'a1', fairId: 'f1' }] };
  const active = planFairDeletion({
    fairId: 'f1',
    fair: { id: 'f1', state: 'Em preparação' },
    records: recs,
  });
  assert.equal(active.blocked, true);
  assert.equal(active.reason, 'active');
  const plan = planFairDeletion({ fairId: 'f1', fair: done, records: recs, invoices: [] });
  assert.equal(plan.blocked, false);
  assert.deepEqual(
    plan.deletes.map((d) => d.type + ':' + d.id),
    ['travel:t1', 'task:k1', 'fair_archive:a1', 'fair:f1'],
  );
  const inv = planFairDeletion({
    fairId: 'f1',
    fair: done,
    records: recs,
    invoices: [
      { id: 'i1', number: 'FT 1', amount: 10, fairId: 'f1' },
      { id: 'i2', fairId: 'other' },
    ],
  });
  assert.equal(inv.blocked, true);
  assert.equal(inv.reason, 'invoiced');
  assert.equal(inv.invoiced.length, 1);
  // Custo com o número da fatura gravado nele (sem registo de fatura): também bloqueia.
  for (const cost of [
    { id: 'c9', fairId: 'f1', invoiceNumber: 'FT 1/2026', amount: 120 },
    { id: 'c9', fairId: 'f1', invoiceId: 'inv-x' },
  ]) {
    const arch = { id: 'f1', name: 'Feira', state: 'Concluída', archived: true };
    const p = planFairDeletion({
      fairId: 'f1',
      fair: arch,
      records: { ...recs, cost: [cost] },
      invoices: [],
    });
    assert.equal(p.blocked, true);
    assert.equal(p.reason, 'invoiced');
    assert.deepEqual(p.deletes, []);
    assert.equal(p.invoiced.length, 1);
    assert.equal(p.invoiced[0].costId, 'c9');
  }
  // Custo ligado por fatura e com o número gravado: aparece uma só vez.
  const both = planFairDeletion({
    fairId: 'f1',
    fair: done,
    records: { cost: [{ id: 'c8', invoiceNumber: 'FT 2' }] },
    invoices: [{ id: 'i8', costId: 'c8', number: 'FT 2' }],
  });
  assert.equal(both.invoiced.length, 1);
}

// Parte 1b: a revalidação dentro da mutação recusa se entrar uma fatura durante o backup.
{
  const t = path.join(import.meta.dirname, '.tmp-v093-fair-delete-unit');
  fs.rmSync(t, { recursive: true, force: true });
  fs.mkdirSync(t, { recursive: true });
  process.env.STAND_DATA_DIR = path.join(t, 'data');
  process.env.STAND_BACKUP_DIR = path.join(t, 'backups');
  process.env.STAND_DISABLE_EXTERNAL_BACKUP = '1';
  const dbm = await import('../app/db.mjs');
  const { deleteFairCascade } = await import('../app/fair-delete.mjs');
  dbm.upsertRecord('fair', { id: 'u1', name: 'U', state: 'Concluída' });
  dbm.upsertRecord('task', { id: 'ut', fairId: 'u1' });
  const r = await deleteFairCascade('u1', null, {
    afterBackup: () => dbm.upsertRecord('invoice', { id: 'ui', fairId: 'u1', number: 'FT 9' }),
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'invoiced');
  assert.ok(dbm.getRecord('task', 'ut'));
  assert.ok(dbm.getRecord('fair', 'u1'));
  const r2 = await deleteFairCascade('u1', null, {
    afterBackup: () => dbm.upsertRecord('fair', { id: 'u1', name: 'U', state: 'Em curso' }),
  });
  assert.equal(r2.reason, 'invoiced');
  dbm.db.close?.();
  fs.rmSync(t, { recursive: true, force: true });
}

// Parte 2: servidor de teste.
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-v093-fair-delete'),
  port = 3174;
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const env = {
  ...process.env,
  STAND_PORT: String(port),
  STAND_HOST: '127.0.0.1',
  NODE_NO_WARNINGS: '1',
  STAND_TEST_AUTOCREATE_ADMIN: '1',
  STAND_DATA_DIR: path.join(tmp, 'data'),
  STAND_BACKUP_DIR: path.join(tmp, 'backups'),
  STAND_LOGIN_FILE: path.join(tmp, 'login.txt'),
  STAND_DISABLE_EXTERNAL_BACKUP: '1',
};
const child = spawn(process.execPath, ['app/server.mjs'], {
  cwd: root,
  env,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '';
child.stdout.on('data', (d) => (logs += d));
child.stderr.on('data', (d) => (logs += d));
const base = `http://127.0.0.1:${port}/api`;
let token = '';
async function wait() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/health')).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('timeout');
}
async function call(p, opt = {}) {
  const h = {};
  if (token) h.Authorization = `Bearer ${token}`;
  if (opt.json !== undefined) {
    h['Content-Type'] = 'application/json';
    opt.body = JSON.stringify(opt.json);
  }
  const r = await fetch(base + p, { ...opt, headers: h });
  let b = {};
  try {
    b = await r.json();
  } catch {}
  return { status: r.status, body: b };
}
const post = (type, json) => call('/records/' + type, { method: 'POST', json });
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8');
  token = (
    await call('/auth/login', {
      method: 'POST',
      json: { email: txt.match(/Email: (.+)/)[1].trim(), password: txt.match(/Password: (.+)/)[1].trim() },
    })
  ).body.token;
  await post('fair', { id: 'fd1', name: 'Feira Velha', state: 'Concluída' });
  await post('fair', { id: 'fd2', name: 'Feira Ativa', state: 'Em preparação' });
  await post('fair', { id: 'fd3', name: 'Feira Faturada', state: 'Concluída' });
  await post('task', { id: 'k1', fairId: 'fd1', title: 'Tarefa' });
  await post('travel', { id: 't1', fairId: 'fd1', workerId: 'w1' });
  await post('fair_archive', { id: 'a1', fairId: 'fd1' });
  await post('task', { id: 'k2', fairId: 'fd2', title: 'Outra' });
  await post('cost', { id: 'c3', fairId: 'fd3', name: 'Custo' });
  await post('invoice', { id: 'i3', fairId: 'fd3', costId: 'c3', number: 'FT 3', amount: 50 });
  await post('fair', { id: 'fd4', name: 'Feira Custo Faturado', state: 'Concluída' });
  await post('cost', { id: 'c4', fairId: 'fd4', name: 'Custo', invoiceNumber: 'FT 1/2026', amount: 80 });
  const att = await call('/attachments', {
    method: 'POST',
    json: {
      entityType: 'fair',
      entityId: 'fd1',
      fairId: 'fd1',
      fileName: 'a.txt',
      dataBase64: Buffer.from('x').toString('base64'),
    },
  });
  assert.equal(att.status, 201);

  const r1 = await call('/fairs/fd2', { method: 'DELETE' });
  assert.equal(r1.status, 409);
  assert.equal(r1.body.error, 'fair_active');
  const r2 = await call('/fairs/fd3', { method: 'DELETE' });
  assert.equal(r2.status, 409);
  assert.equal(r2.body.error, 'fair_has_invoices');
  assert.equal(r2.body.invoiced.length, 1);
  assert.equal((await call('/records/cost/c3')).status, 200);
  const r4 = await call('/fairs/fd4', { method: 'DELETE' });
  assert.equal(r4.status, 409);
  assert.equal(r4.body.error, 'fair_has_invoices');
  assert.match(r4.body.message, /FT 1\/2026/);
  assert.equal((await call('/records/cost/c4')).status, 200);
  assert.equal((await call('/records/fair/fd4')).status, 200);

  const r3 = await call('/fairs/fd1', { method: 'DELETE' });
  assert.equal(r3.status, 200);
  assert.ok(r3.body.deleted >= 4);
  assert.equal((await call('/records/task?fairId=fd1&archived=all')).body.items.length, 0);
  assert.equal((await call('/records/fair/fd1')).status, 404);
  assert.equal((await call('/records/fair_archive/a1')).status, 404);
  assert.equal((await call('/records/task/k2')).status, 200);
  assert.equal((await call('/attachments?entityType=fair&entityId=fd1')).body.items.length, 0);
  assert.equal((await call('/fairs/nope', { method: 'DELETE' })).status, 404);
  assert.ok(fs.readdirSync(env.STAND_BACKUP_DIR).length >= 1);
  console.log('PASS v093 fair delete');
} catch (e) {
  console.error('FAIL', e);
  console.error(logs);
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(process.exitCode || 0);
  }, 350);
}
