import net from 'node:net';
import tls from 'node:tls';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = process.env.STAND_DATA_DIR
  ? path.resolve(process.env.STAND_DATA_DIR)
  : path.join(ROOT, 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'smtp-config.json');
// Windows PowerShell must use its own module directory even when launched from pwsh.
function windowsPowerShellEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const key of Object.keys(env)) if (key.toLowerCase() === 'psmodulepath') delete env[key];
  env.PSModulePath = path.join(
    process.env.SystemRoot || 'C:\\Windows',
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'Modules',
  );
  return env;
}
function fileConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  } catch {
    return {};
  }
}
function decryptWindows(value) {
  if (!value) return '';
  if (process.platform !== 'win32') {
    if (String(value).startsWith('TEST:')) {
      try {
        return Buffer.from(String(value).slice(5), 'base64').toString('utf8');
      } catch {
        return '';
      }
    }
    return '';
  }
  const script =
    `$s=ConvertTo-SecureString '${String(value).replace(/'/g, "''")}';` +
    '$b=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s);' +
    'try{[Runtime.InteropServices.Marshal]::PtrToStringBSTR($b)}' +
    'finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b)}';
  try {
    return String(
      execFileSync('powershell.exe', ['-NoProfile', '-Command', script], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 8000,
        env: windowsPowerShellEnv(),
      }),
    ).trim();
  } catch {
    return '';
  }
}
function cfg(withSecret = false) {
  const f = fileConfig(),
    envPass = String(process.env.STAND_SMTP_PASS || ''),
    encrypted = String(f.passwordEncrypted || '');
  return {
    host: String(process.env.STAND_SMTP_HOST || f.host || ''),
    port: Number(process.env.STAND_SMTP_PORT || f.port || 587),
    user: String(process.env.STAND_SMTP_USER || f.user || ''),
    pass: envPass || (withSecret ? decryptWindows(encrypted) : ''),
    from: String(process.env.STAND_SMTP_FROM || f.from || process.env.STAND_SMTP_USER || f.user || ''),
    secure:
      String(process.env.STAND_SMTP_SECURE || f.secure || '').toLowerCase() === 'true' ||
      Number(process.env.STAND_SMTP_PORT || f.port || 0) === 465,
    passwordConfigured: !!(envPass || encrypted),
    source:
      envPass || process.env.STAND_SMTP_HOST
        ? 'environment'
        : Object.keys(f).length
          ? 'windows-config'
          : 'none',
  };
}
export function smtpStatus() {
  const c = cfg(false);
  return {
    configured: !!(c.host && c.port && c.user && c.passwordConfigured && c.from),
    host: c.host,
    port: c.port,
    user: c.user,
    from: c.from,
    secure: c.secure,
    passwordSet: c.passwordConfigured,
    source: c.source,
    configFile: CONFIG_FILE,
  };
}
const cleanHeader = (v) =>
  String(v || '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
export function smtpClient(
  socket,
  { timeoutMs = Math.max(100, Math.min(120000, Number(process.env.STAND_SMTP_TIMEOUT_MS) || 15000)) } = {},
) {
  let buf = '',
    waiters = [],
    failure = null,
    detached = false;
  const fail = (error) => {
    if (detached) return;
    failure = error;
    for (const w of waiters.splice(0)) {
      clearTimeout(w.timer);
      w.reject(error);
    }
  };
  socket.setEncoding('utf8');
  const onData = (chunk) => {
    buf += chunk;
    if (buf.length > 1024 * 1024) {
      fail(new Error('smtp_response_too_large'));
      socket.destroy();
      return;
    }
    processBuffer();
  };
  const onError = (e) => fail(e),
    onClose = () => fail(new Error('smtp_connection_closed'));
  socket.on('data', onData);
  socket.on('error', onError);
  socket.on('end', onClose);
  socket.on('close', onClose);
  function processBuffer() {
    while (waiters.length) {
      const lines = buf.split(/\r?\n/);
      let end = -1,
        code = '';
      for (let i = 0; i < lines.length - 1; i++) {
        const m = lines[i].match(/^(\d{3})([ -])/);
        if (!m) continue;
        if (!code) code = m[1];
        if (m[1] === code && m[2] === ' ') {
          end = i;
          break;
        }
      }
      if (end < 0) return;
      const text = lines.slice(0, end + 1).join('\r\n');
      buf = lines.slice(end + 1).join('\r\n');
      const w = waiters.shift();
      clearTimeout(w.timer);
      const c = Number(code);
      if (c >= 200 && c < 400) w.resolve({ code: c, response: text });
      else w.reject(Object.assign(new Error(`SMTP ${code}: ${text}`), { code: c, response: text }));
    }
  }
  const response = () =>
    new Promise((resolve, reject) => {
      if (failure) return reject(failure);
      const w = {
        resolve,
        reject,
        timer: setTimeout(() => {
          const e = new Error('smtp_timeout');
          fail(e);
          socket.destroy();
        }, timeoutMs),
      };
      waiters.push(w);
      processBuffer();
    });
  const send = async (command) => {
    const answer = response();
    socket.write(command + '\r\n');
    return answer;
  };
  const detach = () => {
    detached = true;
    socket.off('data', onData);
    socket.off('error', onError);
    socket.off('end', onClose);
    socket.off('close', onClose);
    for (const w of waiters.splice(0)) {
      clearTimeout(w.timer);
      w.reject(new Error('smtp_tls_upgrade'));
    }
  };
  return { response, send, socket, detach };
}
async function secureReady(socket) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => {
        finish(new Error('smtp_tls_timeout'));
        socket.destroy();
      },
      Math.max(100, Number(process.env.STAND_SMTP_TIMEOUT_MS) || 15000),
    );
    const finish = (error) => {
      clearTimeout(timeout);
      socket.off('secureConnect', good);
      socket.off('error', bad);
      socket.off('close', closed);
      error ? reject(error) : resolve();
    };
    const good = () => finish(),
      bad = (e) => finish(e),
      closed = () => finish(new Error('smtp_connection_closed'));
    socket.once('secureConnect', good);
    socket.once('error', bad);
    socket.once('close', closed);
  });
}
async function connect(c) {
  let socket = c.secure
      ? tls.connect({ host: c.host, port: c.port, servername: c.host, rejectUnauthorized: true })
      : net.connect({ host: c.host, port: c.port }),
    client = smtpClient(socket);
  try {
    await client.response();
    await client.send('EHLO stand-logistics.local');
    if (!c.secure) {
      await client.send('STARTTLS');
      client.detach();
      socket = tls.connect({ socket, servername: c.host, rejectUnauthorized: true });
      const secured = secureReady(socket);
      client = smtpClient(socket);
      await secured;
      await client.send('EHLO stand-logistics.local');
    }
    return client;
  } catch (e) {
    socket.destroy();
    throw e;
  }
}
// Assunto/nomes com acentos: encoded-words RFC 2047 (cada uma ≤ 75 caracteres, sem partir caracteres).
function encodeWords(value) {
  const v = cleanHeader(value);
  if (/^[\x20-\x7e]*$/.test(v)) return v;
  const words = [];
  let chunk = '';
  for (const ch of v) {
    if (Buffer.byteLength(chunk + ch) > 45) {
      words.push(chunk);
      chunk = '';
    }
    chunk += ch;
  }
  if (chunk) words.push(chunk);
  return words.map((w) => `=?UTF-8?B?${Buffer.from(w).toString('base64')}?=`).join('\r\n ');
}
const base64Lines = (buf) =>
  (
    Buffer.from(buf)
      .toString('base64')
      .match(/.{1,76}/g) || []
  ).join('\r\n');
// RFC 5987 (filename*): encodeURIComponent deixa ' ( ) * ! por codificar.
export const rfc5987 = (s) =>
  encodeURIComponent(String(s)).replace(/['()*!]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
function dispositionName(name) {
  const clean = cleanHeader(name).replace(/["\\]/g, '_') || 'anexo';
  const ascii = clean.replace(/[^\x20-\x7e]/g, '_');
  return ascii === clean ? `filename="${ascii}"` : `filename="${ascii}"; filename*=UTF-8''${rfc5987(clean)}`;
}
// Mensagem RFC 822 completa (CRLF). Também serve de .eml (extraHeaders: X-Unsent para abrir como rascunho).
export function buildMimeMessage({
  from = '',
  to = '',
  cc = '',
  replyTo = '',
  subject = '',
  text = '',
  attachments = [],
  extraHeaders = [],
  date = new Date(),
} = {}) {
  const body = String(text || '').replace(/\r?\n/g, '\r\n');
  const headers = [
    from ? `From: ${cleanHeader(from)}` : '',
    `To: ${cleanHeader(to)}`,
    cc ? `Cc: ${cleanHeader(cc)}` : '',
    replyTo ? `Reply-To: ${cleanHeader(replyTo)}` : '',
    `Subject: ${encodeWords(subject)}`,
    ...extraHeaders.map(cleanHeader),
    'MIME-Version: 1.0',
    `Date: ${date.toUTCString()}`,
  ].filter(Boolean);
  const textHeaders = ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: 8bit'];
  const files = (attachments || []).filter((a) => a && a.content);
  if (!files.length) return [...headers, ...textHeaders].join('\r\n') + '\r\n\r\n' + body;
  const boundary = `=_sl_${randomBytes(12).toString('hex')}`;
  const parts = [
    textHeaders.join('\r\n') + '\r\n\r\n' + body,
    ...files.map((a) => {
      const type = cleanHeader(a.contentType || 'application/octet-stream').replace(/[^\w.+/-]/g, '');
      return (
        [
          `Content-Type: ${type}`,
          'Content-Transfer-Encoding: base64',
          `Content-Disposition: attachment; ${dispositionName(a.filename)}`,
        ].join('\r\n') +
        '\r\n\r\n' +
        base64Lines(a.content)
      );
    }),
  ];
  return (
    [...headers, `Content-Type: multipart/mixed; boundary="${boundary}"`].join('\r\n') +
    '\r\n\r\nThis is a multi-part message in MIME format.\r\n' +
    parts.map((p) => `--${boundary}\r\n${p}\r\n`).join('') +
    `--${boundary}--\r\n`
  );
}
export async function sendMail({ to, subject, text, cc = '', replyTo = '', attachments = [] }) {
  const c = cfg(true);
  if (!(c.host && c.port && c.user && c.pass && c.from)) throw new Error('smtp_not_configured');
  const recipients = [to, cc]
    .flatMap((x) => String(x || '').split(/[;,]/))
    .map((x) => x.trim())
    .filter(Boolean);
  if (!recipients.length) throw new Error('recipient_required');
  const cli = await connect(c);
  try {
    await cli.send('AUTH LOGIN');
    await cli.send(Buffer.from(c.user).toString('base64'));
    await cli.send(Buffer.from(c.pass).toString('base64'));
    await cli.send(`MAIL FROM:<${cleanHeader(c.from)}>`);
    for (const r of recipients) await cli.send(`RCPT TO:<${cleanHeader(r)}>`);
    await cli.send('DATA');
    const message = buildMimeMessage({ from: c.from, to, cc, replyTo, subject, text, attachments });
    const accepted = cli.response();
    cli.socket.write(message.replace(/(^|\r\n)\./g, '$1..') + '\r\n.\r\n');
    try {
      await accepted;
    } catch (e) {
      if (!e.code) e.deliveryUncertain = true;
      throw e;
    }
    await cli.send('QUIT').catch(() => {});
    return { ok: true, recipients: recipients.length, sentAt: new Date().toISOString() };
  } finally {
    try {
      cli.socket.end();
    } catch {}
  }
}

export function saveSmtpConfig(input = {}) {
  const current = fileConfig(),
    password = String(input.password || '');
  let encrypted = String(current.passwordEncrypted || '');
  if (password) {
    if (process.platform === 'win32') {
      const script =
        '$p=$env:SL_SMTP_PASS; ConvertTo-SecureString $p -AsPlainText -Force | ConvertFrom-SecureString';
      encrypted = String(
        execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
          encoding: 'utf8',
          windowsHide: true,
          timeout: 8000,
          env: windowsPowerShellEnv({ SL_SMTP_PASS: password }),
        }),
      ).trim();
    } else encrypted = 'TEST:' + Buffer.from(password, 'utf8').toString('base64');
  }
  const out = {
    host: String(input.host ?? current.host ?? '').trim(),
    port: Number(input.port ?? current.port ?? 587),
    user: String(input.user ?? current.user ?? '').trim(),
    from: String(input.from ?? current.from ?? input.user ?? current.user ?? '').trim(),
    secure: !!input.secure,
    passwordEncrypted: encrypted,
    configuredAt: new Date().toISOString(),
  };
  if (!out.host || !out.port || !out.user || !out.from) throw new Error('smtp_fields_required');
  if (!out.passwordEncrypted) throw new Error('smtp_password_required');
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(out, null, 2), 'utf8');
  return smtpStatus();
}
