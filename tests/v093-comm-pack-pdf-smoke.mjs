// Pacote por pessoa (v0.93 2C): PDF junto no servidor, e-mail com anexo e rota /api/comm/packs.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Readable, Writable } from 'node:stream';

const tmp = fs.mkdtempSync(path.join(import.meta.dirname, '.tmp-comm-pack-'));
process.env.STAND_DESKTOP = '1';
process.env.STAND_CONFIG_DIR = tmp;
process.env.STAND_DATA_DIR = path.join(tmp, 'data');
process.env.STAND_BACKUP_DIR = path.join(tmp, 'backups');
process.env.STAND_UPDATE_DIR = path.join(tmp, 'updates');
process.env.STAND_LOGIN_FILE = path.join(tmp, 'login.txt');
for (const k of ['STAND_SMTP_HOST', 'STAND_SMTP_PASS', 'STAND_SMTP_USER', 'STAND_SMTP_FROM'])
  delete process.env[k];

const { PDFDocument } = createRequire(import.meta.url)('pdf-lib/dist/pdf-lib.min.js');
const { buildPackPdf, sanitizePdfText } = await import('../app/comm-pack-pdf.mjs');
const { buildMimeMessage } = await import('../app/smtp.mjs');

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
async function pdfWithPages(n) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < n; i++) doc.addPage([200, 200]);
  return doc.save();
}
const pages = async (bytes) => (await PDFDocument.load(bytes)).getPageCount();

try {
  // 1. PDF de 2 páginas + PNG + .heic: 1 (info) + 2 + 1 páginas; o .heic fica em skipped.
  const two = await pdfWithPages(2);
  const out = await buildPackPdf({
    infoLines: ['Feira: Fruit Logistica', 'Lisboa → Berlim · voo 07:10 — «nota» 🙂', 'Ação, coração, é'],
    files: [
      { name: 'boarding.pdf', mime: 'application/pdf', bytes: two },
      { name: 'voucher.png', mime: 'image/png', bytes: PNG },
      { name: 'passe.heic', mime: 'image/heic', bytes: Buffer.from('not really heic') },
    ],
  });
  assert.ok(out.pdf instanceof Uint8Array);
  assert.equal(await pages(out.pdf), 1 + 2 + 1);
  assert.deepEqual(
    out.skipped.map((x) => x.name),
    ['passe.heic'],
  );
  assert.ok(out.skipped[0].reason);

  // 2. PDF corrompido → skipped; o resto é gerado.
  const broken = await buildPackPdf({
    infoLines: ['Info'],
    files: [
      { name: 'estragado.pdf', mime: 'application/pdf', bytes: Buffer.from('%PDF-1.4\nlixo sem xref') },
      { name: 'imagem-falsa.jpg', mime: 'image/jpeg', bytes: Buffer.from('nope') },
      { name: 'ok.pdf', mime: 'application/pdf', bytes: two },
    ],
  });
  assert.equal(await pages(broken.pdf), 1 + 2);
  assert.deepEqual(
    broken.skipped.map((x) => x.name),
    ['estragado.pdf', 'imagem-falsa.jpg'],
  );
  // Sem linhas de info: sem página de info.
  assert.equal(
    await pages((await buildPackPdf({ infoLines: [], files: [{ name: 'a.pdf', bytes: two }] })).pdf),
    2,
  );
  // Limite de páginas: o que passa do limite fica em skipped.
  const capped = await buildPackPdf({
    infoLines: ['x'],
    files: [
      { name: 'a.pdf', bytes: two },
      { name: 'b.pdf', bytes: two },
    ],
    maxPages: 3,
  });
  assert.equal(await pages(capped.pdf), 3);
  assert.deepEqual(
    capped.skipped.map((x) => x.name),
    ['b.pdf'],
  );
  // Caracteres fora do WinAnsi trocados, sem rebentar.
  assert.equal(sanitizePdfText('Lisboa → Berlim 🙂 «ok» ção'), 'Lisboa -> Berlim  «ok» ção');
  // Muitas linhas de info: quebra de página em vez de cortar.
  const long = await buildPackPdf({
    infoLines: Array.from({ length: 120 }, (_, i) => `Linha ${i}`),
    files: [],
  });
  assert.ok((await pages(long.pdf)) >= 2);

  // Imagens enormes (> 40 MP pelo cabeçalho) recusadas antes de descodificar.
  const hugePng = Buffer.from(PNG);
  hugePng.writeUInt32BE(10000, 16);
  hugePng.writeUInt32BE(5000, 20);
  const hugeJpg = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0x1f, 0x40, 0x27, 0x10, 3, 0, 0, 0,
  ]);
  const huge = await buildPackPdf({
    infoLines: ['x'],
    files: [
      { name: 'enorme.png', bytes: hugePng },
      { name: 'enorme.jpg', bytes: hugeJpg },
      { name: 'ok.png', bytes: PNG },
    ],
  });
  assert.equal(await pages(huge.pdf), 2);
  assert.deepEqual(
    huge.skipped.map((x) => x.name),
    ['enorme.png', 'enorme.jpg'],
  );
  assert.match(huge.skipped[0].reason, /grande/);

  // 3. MIME com anexo: multipart/mixed, nome do ficheiro, base64 em linhas ≤ 76.
  const pdfBytes = Buffer.alloc(5000, 7);
  const mime = buildMimeMessage({
    from: 'escritorio@x.pt',
    to: 'alberto@x.pt',
    subject: 'Documentação — Fruit Logistica',
    text: 'Olá Alberto,\nSegue a documentação.\n.\nFim',
    attachments: [{ filename: 'Alberto Santos.pdf', contentType: 'application/pdf', content: pdfBytes }],
  });
  assert.match(mime, /Content-Type: multipart\/mixed; boundary="([^"]+)"/);
  assert.ok(mime.includes('Content-Disposition: attachment; filename="Alberto Santos.pdf"'));
  assert.ok(mime.includes('Content-Transfer-Encoding: base64'));
  const boundary = mime.match(/boundary="([^"]+)"/)[1];
  const parts = mime.split('--' + boundary);
  assert.equal(parts.length, 4, 'preâmbulo, texto, anexo, fim');
  const attPart = parts[2];
  const b64Lines = attPart.split('\r\n\r\n')[1].trim().split('\r\n');
  assert.ok(b64Lines.every((l) => l.length <= 76));
  assert.ok(b64Lines.length > 1);
  assert.deepEqual(Buffer.from(b64Lines.join(''), 'base64'), pdfBytes);
  assert.match(mime, /Subject: =\?UTF-8\?B\?/);
  // Mensagem RFC 822 tal e qual (o .eml usa-a); o escape de «.» é do envio SMTP, não daqui.
  assert.ok(mime.includes('Segue a documentação.\r\n.\r\nFim'));
  assert.ok(!/(^|[^\r])\n/.test(mime), 'só CRLF');
  // Sem anexos: mensagem simples como antes.
  const plain = buildMimeMessage({ from: 'a@x.pt', to: 'b@x.pt', subject: 'Olá', text: 'Linha' });
  assert.match(plain, /Content-Type: text\/plain; charset=UTF-8/);
  assert.ok(!plain.includes('multipart'));
  // Nome de ficheiro com acentos: filename* em UTF-8 e sem quebrar o cabeçalho.
  const accented = buildMimeMessage({
    to: 'b@x.pt',
    subject: 'x',
    text: 'x',
    attachments: [{ filename: 'João "Zé"\r\n.pdf', content: Buffer.from('x') }],
  });
  assert.ok(accented.includes("filename*=UTF-8''Jo%C3%A3o"));
  assert.ok(!/filename="[^"]*\r\n/.test(accented));
  // RFC 5987: também ' ( ) * ! codificados em filename*.
  const rfc = buildMimeMessage({
    to: 'b@x.pt',
    subject: 'x',
    text: 'x',
    attachments: [{ filename: "Ação (cópia)'s*!.pdf", content: Buffer.from('x') }],
  });
  assert.ok(rfc.includes("filename*=UTF-8''A%C3%A7%C3%A3o%20%28c%C3%B3pia%29%27s%2A%21.pdf"));

  // 4. Rota POST /api/comm/packs/:fairId/:workerId.
  const { db, upsertRecord, listRecords, FILES_DIR } = await import('../app/db.mjs');
  const { ctx } = await import('../app/server-context.mjs');
  const { handleCommPackRoutes } = await import('../app/routes/comm-pack-routes.mjs');
  upsertRecord('fair', { id: 'f1', name: 'Fruit Logistica', city: 'Berlim', buildStart: '2027-02-01' });
  upsertRecord('fair', { id: 'f2', name: 'Outra' });
  upsertRecord('worker', { id: 'A', name: 'Alberto Santos', email: 'alberto@x.pt', phone: '+351911' });
  upsertRecord('worker', { id: 'B', name: 'Bruno Lima' });
  upsertRecord('worker', { id: 'X', name: 'Fora da Feira', email: 'x@x.pt' });
  upsertRecord('fair_team', { id: 'ft1', fairId: 'f1', workerId: 'A' });
  upsertRecord('travel', { id: 't1', fairId: 'f1', type: 'Voo Ida', workerIds: ['A', 'B'] });
  upsertRecord('travel', { id: 't9', fairId: 'f2', type: 'Voo Ida', workerIds: ['A'] });
  let n = 0;
  const addAtt = (row, bytes) => {
    const id = 'att' + ++n,
      rel = row.relative_path ?? path.join('x', id + '-' + row.file_name);
    if (bytes) {
      fs.mkdirSync(path.dirname(path.join(FILES_DIR, rel)), { recursive: true });
      fs.writeFileSync(path.join(FILES_DIR, rel), bytes);
    }
    db.prepare(
      `INSERT INTO attachments(id,fair_id,worker_id,supplier_id,entity_type,entity_id,category,file_name,mime_type,size,sha256,relative_path,archived,created_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,0,?)`,
    ).run(
      id,
      row.fair_id || null,
      row.worker_id || null,
      null,
      row.entity_type,
      row.entity_id,
      row.category || null,
      row.file_name,
      row.mime_type || 'application/pdf',
      bytes?.length || 0,
      '',
      rel,
      '2026-11-0' + n,
    );
    return id;
  };
  const shared = addAtt({ entity_type: 'travel', entity_id: 't1', file_name: 'embarque.pdf' }, two);
  const otherFairTravel = addAtt({ entity_type: 'travel', entity_id: 't9', file_name: 'f2.pdf' }, two);
  const mislabelled = addAtt(
    { entity_type: 'travel', entity_id: 't1', fair_id: 'f2', file_name: 'trocado.pdf' },
    two,
  );
  const outside = path.join(tmp, 'segredo.pdf');
  fs.writeFileSync(outside, two);
  const escape = addAtt({
    entity_type: 'fair',
    entity_id: 'f1',
    fair_id: 'f1',
    category: 'Planta',
    file_name: 'fuga.pdf',
    relative_path: path.join('..', '..', 'segredo.pdf'),
  });
  addAtt(
    {
      entity_type: 'fair',
      entity_id: 'f1',
      fair_id: 'f1',
      category: 'Planta',
      file_name: 'planta.png',
      mime_type: 'image/png',
    },
    PNG,
  );
  addAtt({
    entity_type: 'fair',
    entity_id: 'f1',
    fair_id: 'f1',
    category: 'Credencial / Acesso',
    file_name: 'perdido.pdf',
  });

  const call = async (method, url, json, role = 'admin') => {
    const bytes = json === undefined ? null : Buffer.from(JSON.stringify(json));
    const req = Readable.from(bytes ? [bytes] : []);
    req.headers = bytes ? { 'content-length': String(bytes.length) } : {};
    req.socket = { remoteAddress: '127.0.0.1' };
    const chunks = [];
    const res = new Writable({
      write(c, e, cb) {
        chunks.push(Buffer.from(c));
        cb();
      },
    });
    res.writeHead = (status, headers) => Object.assign(res, { status, headers });
    const finished = once(res, 'finish');
    const u = new URL(url, 'http://localhost');
    const r = await handleCommPackRoutes(
      { ...ctx, auth: () => ({ id: 'tester', role }) },
      { req, res, url: u, p: u.pathname, method },
    );
    if (r === false) return { status: 'unhandled' };
    await finished;
    const body = Buffer.concat(chunks);
    return { status: res.status, headers: res.headers, body, json: () => JSON.parse(body) };
  };

  assert.equal((await call('GET', '/api/comm/other')).status, 'unhandled');
  // Pessoa fora da equipa e sem registos na feira: recusado.
  assert.equal((await call('POST', '/api/comm/packs/f1/X', { channel: 'pdf' })).status, 403);
  assert.equal((await call('POST', '/api/comm/packs/nada/A', { channel: 'pdf' })).status, 404);
  assert.equal((await call('POST', '/api/comm/packs/f1/A', { channel: 'fax' })).status, 400);
  assert.equal((await call('POST', '/api/comm/packs/f1/A', { channel: 'constructor' })).status, 400);
  assert.equal((await call('POST', '/api/comm/packs/f1/%E0%A4%A', { channel: 'pdf' })).status, 400);
  assert.equal((await call('POST', '/api/comm/packs/f1/A', { channel: 'pdf' }, 'viewer')).status, 403);

  const pdfRes = await call('POST', '/api/comm/packs/f1/A', { channel: 'pdf' });
  assert.equal(pdfRes.status, 200);
  assert.equal(pdfRes.headers['Content-Type'], 'application/pdf');
  assert.match(pdfRes.headers['Content-Disposition'], /Alberto_Santos\.pdf|Alberto%20Santos\.pdf/);
  // info + embarque (2) + planta (1). Nunca: anexos de outra feira, o anexo fora da pasta de dados.
  assert.equal(await pages(pdfRes.body), 1 + 2 + 1);
  const pack = JSON.parse(decodeURIComponent(pdfRes.headers['X-Pack-Info']));
  const sentIds = pack.items.map((x) => x.attId);
  assert.ok(sentIds.includes(shared));
  assert.ok(!sentIds.includes(otherFairTravel) && !sentIds.includes(mislabelled));
  assert.ok(pack.skipped.some((x) => x.name === 'fuga.pdf'));
  assert.ok(pack.skipped.some((x) => x.name === 'perdido.pdf'));
  assert.ok(pack.missing.includes('voucher'));

  // B não está em fair_team mas está no voo: pode receber.
  const bRes = await call('POST', '/api/comm/packs/f1/B', {
    channel: 'pdf',
    include: ['boarding'],
    exclude: [],
  });
  assert.equal(bRes.status, 200);
  assert.equal(await pages(bRes.body), 2, 'sem info quando não incluída');

  // E-mail sem SMTP configurado: erro claro.
  const mail = await call('POST', '/api/comm/packs/f1/A', { channel: 'email' });
  assert.equal(mail.status, 400);
  assert.equal(mail.json().error, 'smtp_not_configured');

  // .eml com o PDF anexado.
  const eml = await call('POST', '/api/comm/packs/f1/A', { channel: 'eml', exclude: [shared] });
  assert.equal(eml.status, 200);
  assert.match(eml.headers['Content-Type'], /^message\/rfc822/);
  const emlText = eml.body.toString('utf8');
  assert.ok(emlText.includes('To: alberto@x.pt'));
  assert.ok(emlText.includes('X-Unsent: 1'));
  assert.ok(emlText.includes('multipart/mixed'));
  assert.ok(emlText.includes('filename="Alberto Santos.pdf"'));

  // Histórico: cada envio fica registado com a lista de documentos.
  const logs = listRecords('communication_log', { fairId: 'f1' });
  assert.equal(logs.length, 3, 'pdf A, pdf B, eml A (o e-mail falhado não conta)');
  const emlLog = logs.find((x) => x.channel === 'mailto');
  assert.equal(emlLog.workerId, 'A');
  assert.equal(emlLog.recipientName, 'Alberto Santos');
  assert.ok(emlLog.docs.includes('Info da feira'));
  assert.ok(!emlLog.docs.some((d) => d.includes('embarque.pdf')), 'o excluído não aparece');
  assert.ok(emlLog.docs.some((d) => d.includes('planta.png')));
  assert.ok(logs.some((x) => x.channel === 'pacote' && x.workerId === 'B'));

  // E-mail: PDF de 20 MB ou mais recusado antes de ligar ao SMTP (servidores rejeitam anexos grandes).
  const { PDFName } = createRequire(import.meta.url)('pdf-lib/dist/pdf-lib.min.js');
  const bigDoc = await PDFDocument.create();
  const bigPage = bigDoc.addPage([200, 200]);
  const noise = (await import('node:crypto')).randomBytes(21 * 1024 * 1024);
  bigPage.node.set(PDFName.of('Contents'), bigDoc.context.register(bigDoc.context.stream(noise)));
  addAtt(
    { entity_type: 'travel', entity_id: 't1', worker_id: 'A', file_name: 'grande.pdf' },
    await bigDoc.save(),
  );
  Object.assign(process.env, {
    STAND_SMTP_HOST: '127.0.0.1',
    STAND_SMTP_PORT: '1',
    STAND_SMTP_USER: 'u',
    STAND_SMTP_PASS: 'p',
    STAND_SMTP_FROM: 'escritorio@x.pt',
  });
  const bigMail = await call('POST', '/api/comm/packs/f1/A', { channel: 'email' });
  assert.equal(bigMail.status, 400);
  assert.equal(bigMail.json().error, 'pack_too_large_for_email');

  console.log('PASS v093-comm-pack-pdf-smoke');
} finally {
  try {
    (await import('../app/db.mjs')).db.close();
  } catch {}
  fs.rmSync(tmp, { recursive: true, force: true });
}
