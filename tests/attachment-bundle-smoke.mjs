import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-bundle'),
  port = 3166;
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
  if (!r.ok) {
    let b = {};
    try {
      b = await r.json();
    } catch {}
    throw new Error(`${p} ${r.status} ${JSON.stringify(b)}`);
  }
  return r.headers.get('content-type')?.includes('application/json')
    ? r.json()
    : Buffer.from(await r.arrayBuffer());
}
function entries(buf) {
  const out = [];
  let p = 0;
  while (p + 30 <= buf.length && buf.readUInt32LE(p) === 0x04034b50) {
    const method = buf.readUInt16LE(p + 8),
      size = buf.readUInt32LE(p + 18),
      fn = buf.readUInt16LE(p + 26),
      ex = buf.readUInt16LE(p + 28),
      name = buf.subarray(p + 30, p + 30 + fn).toString('utf8'),
      start = p + 30 + fn + ex;
    out.push({ name, method, data: buf.subarray(start, start + size) });
    p = start + size;
  }
  return out;
}
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  await call('/records/fair', {
    method: 'POST',
    json: { id: 'f1', name: 'Bundle Fair', state: 'Em preparação' },
  });
  await call('/records/worker', { method: 'POST', json: { id: 'w1', name: 'Ana Bundle' } });
  const a1 = await call('/attachments', {
    method: 'POST',
    json: {
      entityType: 'fair',
      entityId: 'f1',
      fairId: 'f1',
      category: 'Passe de Feira',
      fileName: 'credencial.txt',
      mimeType: 'text/plain',
      dataBase64: Buffer.from('CREDENCIAL').toString('base64'),
    },
  });
  const a2 = await call('/attachments', {
    method: 'POST',
    json: {
      entityType: 'worker',
      entityId: 'w1',
      workerId: 'w1',
      fairId: 'f1',
      category: 'Passe de Montagem',
      fileName: 'passe.txt',
      mimeType: 'text/plain',
      dataBase64: Buffer.from('PASSE').toString('base64'),
    },
  });
  const zip = await call('/attachments/bundle', {
      method: 'POST',
      json: { fairId: 'f1', name: 'fair-bundle' },
    }),
    list = entries(zip);
  if (list.length !== 2) throw new Error('zip entry count ' + list.length);
  if (list.some((x) => x.method !== 0)) throw new Error('unexpected compression method');
  const names = list.map((x) => x.name).sort();
  if (!names.some((x) => x.includes('Passe_de_Feira') && x.endsWith('credencial.txt')))
    throw new Error('fair file path missing');
  if (!names.some((x) => x.includes('Passe_de_Montagem') && x.endsWith('passe.txt')))
    throw new Error('worker fair-linked file path missing');
  if (
    !list.some((x) => x.data.toString() === 'CREDENCIAL') ||
    !list.some((x) => x.data.toString() === 'PASSE')
  )
    throw new Error('zip file data mismatch');
  // F2.4: duas plantas com o mesmo nome em stands diferentes ficam as duas no ZIP, na pasta de cada stand.
  for (const [pid, stand, body] of [
    ['p1', 'A12', 'PLANTA-A'],
    ['p2', 'B07', 'PLANTA-B'],
  ]) {
    await call('/records/project', { method: 'POST', json: { id: pid, fairId: 'f1', standNumber: stand } });
    for (const copy of [1, 2].slice(0, pid === 'p1' ? 2 : 1))
      await call('/attachments', {
        method: 'POST',
        json: {
          entityType: 'project',
          entityId: pid,
          fairId: 'f1',
          category: 'Planta',
          fileName: 'planta.pdf',
          mimeType: 'application/pdf',
          dataBase64: Buffer.from(body + copy).toString('base64'),
        },
      });
  }
  const plans = entries(await call('/attachments/bundle', { method: 'POST', json: { fairId: 'f1' } }))
    .map((x) => x.name)
    .filter((x) => x.endsWith('.pdf'))
    .sort();
  if (
    JSON.stringify(plans) !==
    JSON.stringify([
      'Planta/project-A12/planta (2).pdf',
      'Planta/project-A12/planta.pdf',
      'Planta/project-B07/planta.pdf',
    ])
  )
    throw new Error('plantas no ZIP: ' + JSON.stringify(plans));
  // Eliminar o stand arquiva os seus anexos: deixam de ir na Mala da Feira.
  await call('/records/project/p2', { method: 'DELETE' });
  const afterDelete = entries(await call('/attachments/bundle', { method: 'POST', json: { fairId: 'f1' } }));
  if (afterDelete.some((x) => x.name.includes('B07')))
    throw new Error('anexo de stand eliminado continua no ZIP');
  const selected = await call('/attachments/bundle', { method: 'POST', json: { ids: [a2.item.id] } }),
    sel = entries(selected);
  if (sel.length !== 1 || sel[0].data.toString() !== 'PASSE') throw new Error('selected bundle mismatch');
  console.log(
    'PASS',
    JSON.stringify({ fairBundle: list.length, selectedBundle: sel.length, paths: true, data: true }),
  );
} catch (e) {
  console.error('FAIL', e);
  console.error(logs);
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(process.exitCode || 0);
  }, 300);
}
