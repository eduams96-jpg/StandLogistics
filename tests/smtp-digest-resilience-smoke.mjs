import assert from 'node:assert/strict';
import net from 'node:net';
import { smtpClient } from '../app/smtp.mjs';
import { createAutomationDigest } from '../app/automation-digest.mjs';
async function socketCase(mode) {
  const server = net.createServer((s) => {
    if (mode === 'close') setTimeout(() => s.end(), 30);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const socket = net.connect(server.address().port, '127.0.0.1'),
    cli = smtpClient(socket, { timeoutMs: 100 });
  try {
    await assert.rejects(cli.response(), mode === 'close' ? /smtp_connection_closed/ : /smtp_timeout/);
  } finally {
    socket.destroy();
    await new Promise((r) => server.close(r));
  }
}
await socketCase('hang');
await socketCase('close');
let rules = { enabled: true, autoEmail: true, notificationEmail: 'test@local.invalid', digestHour: 8 },
  calls = 0,
  release;
const clock = () => new Date('2026-10-03T12:00:00');
const run = createAutomationDigest({
  readRules: () => rules,
  saveRules: (p) => (rules = { ...rules, ...p }),
  smtpStatus: () => ({ configured: true }),
  summary: () => ({ open: 1 }),
  digestText: () => '',
  clock,
  sendMail: async () => {
    calls++;
    await new Promise((r) => (release = r));
    return { ok: true };
  },
});
const a = run(),
  b = run();
assert.equal(a, b);
await new Promise((r) => setImmediate(r));
assert.equal(calls, 1);
release();
await a;
await run();
assert.equal(calls, 1);
assert.equal(rules.lastDigestStatus, 'sent');
rules = { ...rules, lastDigestDay: '', lastDigestAt: '', lastDigestStatus: 'sending' };
await run();
assert.equal(rules.lastDigestStatus, 'uncertain');
assert.equal(calls, 1);
console.log(
  'PASS SMTP timeout/close and digest single-flight, catch-up, daily deduplication, uncertain delivery',
);
