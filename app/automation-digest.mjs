const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
export function createAutomationDigest({
  readRules,
  saveRules,
  smtpStatus,
  summary,
  digestText,
  sendMail,
  clock = () => new Date(),
}) {
  let inFlight = null;
  const localDay = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  async function execute() {
    const rules = readRules(),
      smtp = smtpStatus(),
      date = clock(),
      day = localDay(date);
    if (rules.lastDigestStatus === 'sending') {
      saveRules({
        lastDigestStatus: 'uncertain',
        lastDigestError: 'O envio foi interrompido; confirma a receção antes de repetir.',
      });
      return { ok: false, uncertain: true };
    }
    if (!rules.enabled || !rules.autoEmail || !rules.notificationEmail || !smtp.configured)
      return { ok: true, skipped: true };
    const lastDay = rules.lastDigestDay || (rules.lastDigestAt ? localDay(new Date(rules.lastDigestAt)) : '');
    if (lastDay === day || date.getHours() < Number(rules.digestHour ?? 8))
      return { ok: true, skipped: true };
    if (rules.nextDigestRetryAt && Date.parse(rules.nextDigestRetryAt) > date.getTime())
      return { ok: true, skipped: true, reason: 'retry_later' };
    if (!summary().open) return { ok: true, skipped: true, reason: 'no_alerts' };
    // A previous interrupted send has an ambiguous delivery result. Do not automatically duplicate it.
    if (rules.lastDigestStatus === 'uncertain') return { ok: false, uncertain: true };
    saveRules({ lastDigestAttemptAt: date.toISOString(), lastDigestStatus: 'sending', lastDigestError: '' });
    try {
      const sent = await sendMail({
        to: rules.notificationEmail,
        subject: `Stand Logistics · ${__pl(summary().open, 'alerta', 'alertas')}`,
        text: digestText(),
      });
      saveRules({
        lastDigestAt: clock().toISOString(),
        lastDigestDay: day,
        lastDigestStatus: 'sent',
        lastDigestError: '',
        nextDigestRetryAt: '',
        digestFailures: 0,
      });
      return sent;
    } catch (e) {
      const failures = Number(rules.digestFailures || 0) + 1;
      saveRules({
        lastDigestStatus: e.deliveryUncertain ? 'uncertain' : 'failed',
        lastDigestError: String(e.message).slice(0, 500),
        digestFailures: failures,
        nextDigestRetryAt: new Date(
          date.getTime() + Math.min(120, 5 * 2 ** Math.min(5, failures - 1)) * 60000,
        ).toISOString(),
      });
      return { ok: false, error: e.message };
    }
  }
  return () => {
    if (inFlight) return inFlight;
    inFlight = Promise.resolve()
      .then(execute)
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  };
}
