import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-bulk-import'),
  port = 3165;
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
  const b = await r.json();
  if (!r.ok) throw new Error(`${p} ${r.status} ${JSON.stringify(b)}`);
  return b;
}
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  const workerCsv = 'Nome;Função;Vínculo;Empresa;Email\nAna Importada;Montadora;Interno;;ana@import.test\n';
  let prev = await call('/bulk/preview', {
    method: 'POST',
    json: {
      entity: 'worker',
      fileName: 'workers.csv',
      dataBase64: b64(workerCsv),
      defaultCompany: 'Empresa Teste',
    },
  });
  if (prev.valid !== 1 || prev.rows[0].data.company !== 'Empresa Teste')
    throw new Error('worker preview failed');
  let imp = await call('/bulk/import', {
    method: 'POST',
    json: {
      entity: 'worker',
      fileName: 'workers.csv',
      dataBase64: b64(workerCsv),
      defaultCompany: 'Empresa Teste',
      mode: 'skip',
    },
  });
  if (imp.imported !== 1) throw new Error('worker import failed');
  const fairCsv =
    'Feira,Cidade,País,Início Feira,Fim Feira\nExpo Import,Porto,Portugal,2027-02-10,2027-02-12\n';
  imp = await call('/bulk/import', {
    method: 'POST',
    json: { entity: 'fair', fileName: 'fairs.csv', dataBase64: b64(fairCsv), mode: 'skip' },
  });
  if (imp.imported !== 1) throw new Error('fair import failed');
  const projectCsv = 'Projeto;Cliente;Feira;Hall\nStand Import;Cliente X;Expo Import;2\n';
  imp = await call('/bulk/import', {
    method: 'POST',
    json: { entity: 'project', fileName: 'projects.csv', dataBase64: b64(projectCsv), mode: 'skip' },
  });
  if (imp.imported !== 1) throw new Error('project import failed');
  const docCsv = 'Trabalhador;Tipo;Validade\nAna Importada;Formação;31/12/2027\n';
  imp = await call('/bulk/import', {
    method: 'POST',
    json: { entity: 'document', fileName: 'docs.csv', dataBase64: b64(docCsv), mode: 'skip' },
  });
  if (imp.imported !== 1) throw new Error('document import failed');
  const xlsx = fs.readFileSync(path.join(root, 'tests', 'fixtures', 'suppliers.xlsx')).toString('base64');
  prev = await call('/bulk/preview', {
    method: 'POST',
    json: { entity: 'supplier', fileName: 'suppliers.xlsx', dataBase64: xlsx },
  });
  if (prev.valid !== 1 || prev.rows[0].data.name !== 'Hotel Fixture') throw new Error('xlsx preview failed');
  imp = await call('/bulk/import', {
    method: 'POST',
    json: { entity: 'supplier', fileName: 'suppliers.xlsx', dataBase64: xlsx, mode: 'skip' },
  });
  if (imp.imported !== 1) throw new Error('xlsx import failed');
  const workers = (await call('/records/worker')).items,
    fairs = (await call('/records/fair')).items,
    projects = (await call('/records/project')).items,
    docs = (await call('/records/document')).items,
    suppliers = (await call('/records/supplier')).items;
  if (
    workers.length !== 1 ||
    fairs.length !== 1 ||
    projects.length !== 1 ||
    docs.length !== 1 ||
    suppliers.length !== 1
  )
    throw new Error('record counts mismatch');
  if (projects[0].fairId !== fairs[0].id) throw new Error('project fair resolution failed');
  if (docs[0].workerId !== workers[0].id) throw new Error('document worker resolution failed');
  const dup = await call('/bulk/import', {
    method: 'POST',
    json: {
      entity: 'worker',
      fileName: 'workers.csv',
      dataBase64: b64(workerCsv),
      defaultCompany: 'Empresa Teste',
      mode: 'skip',
    },
  });
  if (dup.skipped !== 1) throw new Error('duplicate skip failed');
  console.log(
    'PASS',
    JSON.stringify({
      csv: true,
      xlsx: true,
      entities: 5,
      duplicateSkip: true,
      projectFairResolve: true,
      documentWorkerResolve: true,
    }),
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
