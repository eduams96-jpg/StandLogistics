import { sendMail } from '../../../app/smtp.mjs';
try {
  const result = await sendMail({
    to: 'receiver@local.invalid',
    subject: 'SMTP fixture',
    text: 'Local test message',
  });
  console.log(JSON.stringify({ ok: true, ...result }));
} catch (e) {
  console.log(
    JSON.stringify({ ok: false, error: e.message, code: e.code, deliveryUncertain: !!e.deliveryUncertain }),
  );
}
