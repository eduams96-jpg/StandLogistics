import fs from 'node:fs';
import path from 'node:path';
import tls from 'node:tls';
import net from 'node:net';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const fixtures = path.join(import.meta.dirname, 'fixtures/smtp'),
  cert = fs.readFileSync(path.join(fixtures, 'localhost-cert.pem')),
  key = fs.readFileSync(path.join(fixtures, 'localhost-test-key.pem'));
function protocol(socket, mode, { greeting = true } = {}) {
  let buffer = '',
    auth = 0,
    inData = false;
  if (greeting) socket.write('220 localhost\r\n');
  socket.setEncoding('utf8');
  socket.on('error', () => {});
  socket.on('data', (chunk) => {
    buffer += chunk;
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i).trimEnd();
      buffer = buffer.slice(i + 1);
      if (inData) {
        if (line === '.') {
          inData = false;
          if (mode === 'uncertain') {
            socket.destroy();
            return;
          }
          socket.write('250 Accepted\r\n');
        }
        continue;
      }
      if (auth) {
        auth++;
        socket.write(auth === 2 ? '334 UGFzc3dvcmQ=\r\n' : '235 Authenticated\r\n');
        if (auth === 3) auth = 0;
        continue;
      }
      if (line.startsWith('EHLO')) socket.write('250-localhost\r\n250 AUTH LOGIN\r\n');
      else if (line === 'AUTH LOGIN') {
        auth = 1;
        socket.write('334 VXNlcm5hbWU=\r\n');
      } else if (line.startsWith('MAIL FROM')) socket.write('250 Sender OK\r\n');
      else if (line.startsWith('RCPT TO'))
        socket.write(mode === 'reject' ? '550 Rejected\r\n' : '250 Recipient OK\r\n');
      else if (line === 'DATA') {
        inData = true;
        socket.write('354 Continue\r\n');
      } else if (line === 'QUIT') socket.end('221 Bye\r\n');
    }
  });
}
async function scenario(mode, secure = true) {
  let sockets = new Set();
  const options = { cert, key };
  const server = secure
    ? tls.createServer(options, (s) => {
        sockets.add(s);
        s.on('close', () => sockets.delete(s));
        protocol(s, mode);
      })
    : net.createServer((s) => {
        sockets.add(s);
        s.on('close', () => sockets.delete(s));
        s.write('220 localhost\r\n');
        s.setEncoding('utf8');
        const listener = (chunk) => {
          if (String(chunk).startsWith('EHLO')) s.write('250-localhost\r\n250 STARTTLS\r\n');
          if (String(chunk).startsWith('STARTTLS')) {
            s.removeListener('data', listener);
            s.write('220 Upgrade\r\n', () => {
              const secured = new tls.TLSSocket(s, {
                isServer: true,
                secureContext: tls.createSecureContext(options),
              });
              protocol(secured, mode, { greeting: false });
            });
          }
        };
        s.on('data', listener);
      });
  server.on('tlsClientError', () => {});
  await new Promise((r) => server.listen(0, 'localhost', r));
  try {
    const child = spawn(process.execPath, [path.join(fixtures, 'send.mjs')], {
      env: {
        ...process.env,
        NODE_EXTRA_CA_CERTS: path.join(fixtures, 'localhost-cert.pem'),
        STAND_SMTP_HOST: 'localhost',
        STAND_SMTP_PORT: String(server.address().port),
        STAND_SMTP_USER: 'fixture',
        STAND_SMTP_PASS: 'fixture-secret',
        STAND_SMTP_FROM: 'sender@local.invalid',
        STAND_SMTP_SECURE: String(secure),
        STAND_SMTP_TIMEOUT_MS: '1000',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '',
      err = '';
    child.stdout.on('data', (b) => (out += b));
    child.stderr.on('data', (b) => (err += b));
    const code = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        child.kill();
        reject(Error('SMTP fixture timeout ' + err));
      }, 10000);
      child.on('exit', (c) => {
        clearTimeout(timer);
        resolve(c);
      });
    });
    assert.equal(code, 0, err);
    const result = JSON.parse(out.trim());
    if (mode === 'ok') assert(result.ok, result.error);
    if (mode === 'reject') {
      assert(!result.ok);
      assert.equal(result.code, 550);
      assert(!result.deliveryUncertain);
    }
    if (mode === 'uncertain') {
      assert(!result.ok);
      assert(result.deliveryUncertain);
    }
  } finally {
    for (const s of sockets) s.destroy();
    await new Promise((r) => server.close(r));
  }
}
await scenario('ok');
await scenario('ok', false);
await scenario('reject');
await scenario('uncertain');
console.log('PASS real local SMTP TLS, STARTTLS, rejection and uncertain DATA delivery');
