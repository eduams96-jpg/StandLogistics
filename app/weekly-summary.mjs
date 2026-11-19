// Resumo semanal por e-mail: o que falta em cada feira ativa (próximos 90 dias ou a decorrer)
// e os prazos dos próximos 14 dias, ambos do modelo único "O que falta" (fair-status), e a preparação
// das linhas de `operationalCommandCenter`.
import { fairStatus } from '../public/modules/fair-status/index.js';

const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
const pad = (n) => String(n).padStart(2, '0');
export const localDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmt = (v) => {
  const s = String(v || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '';
};
const ICON = { critical: '🔴', attention: '🟡', ready: '🟢', setup: '⚪' };
const LABEL = { critical: 'Crítico', attention: 'Atenção', ready: 'Em dia', setup: 'Por configurar' };

// Semana ISO (ex.: "2026-W46") — chave para enviar uma só vez por semana.
export function isoWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())),
    dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dow);
  const y = d.getUTCFullYear(),
    week = Math.ceil(((d - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${pad(week)}`;
}

// rows: linhas de operationalCommandCenter().fairs; dataFor(fairId) → workspace da feira (app/fair-workspace.mjs)
export function weeklySummaryContent(
  rows = [],
  dataFor = () => ({}),
  { today = localDay(new Date()), horizonDays = 90, deadlineDays = 14 } = {},
) {
  const limit = new Date(today + 'T12:00:00');
  limit.setDate(limit.getDate() + horizonDays);
  const until = localDay(limit);
  const fairs = rows
    .filter((r) => (r.end || r.start || '') >= today && (!r.start || r.start <= until))
    .sort((a, b) => String(a.start || '9999').localeCompare(String(b.start || '9999')));
  const count = { critical: 0, attention: 0, ready: 0, setup: 0 };
  fairs.forEach((r) => (count[r.readiness] = (count[r.readiness] || 0) + 1));
  const lines = [
    `Stand Logistics · Resumo semanal (${fmt(today)})`,
    '',
    fairs.length
      ? `${__pl(fairs.length, 'feira', 'feiras')} nos próximos ${horizonDays} dias: ${[
          'critical',
          'attention',
          'ready',
          'setup',
        ]
          .filter((k) => count[k])
          .map((k) => `${ICON[k]} ${count[k]} ${LABEL[k].toLowerCase()}`)
          .join(' · ')}`
      : `Sem feiras nos próximos ${horizonDays} dias.`,
  ];
  for (const r of fairs) {
    // dataFor devolve o workspace da feira: o que falta e os prazos vêm do modelo único (fair-status).
    const d = dataFor(r.fairId) || {},
      st = d.fair ? fairStatus(d, { today }) : null;
    const open = st ? st.pendencias.filter((p) => p.gravidade !== 'info').map((p) => p.texto) : [];
    const missing = open.length > 6 ? [...open.slice(0, 6), `e mais ${open.length - 6}`] : open;
    const deadlines = (st?.prazos || []).map((x) => ({ date: x.data, late: x.atrasado, text: x.texto }));
    const when =
      r.start && r.start > today
        ? `${fmt(r.start)} (em ${__pl(r.days, 'dia', 'dias')})`
        : `a decorrer até ${fmt(r.end)}`;
    lines.push(
      '',
      `${ICON[r.readiness] || '•'} ${r.name}${r.city ? ` · ${r.city}` : ''} — ${when}`,
      `   Preparação ${Math.round(Number(r.score) || 0)}% · ${LABEL[r.readiness] || ''}`,
    );
    lines.push(missing.length ? `   Falta: ${missing.join('; ')}` : '   Nada em falta.');
    if (deadlines.length) {
      lines.push(`   Próximos ${deadlineDays} dias:`);
      deadlines.forEach((x) => lines.push(`   • ${fmt(x.date)}${x.late ? ' (atrasado)' : ''} — ${x.text}`));
    }
  }
  lines.push(
    '',
    '—',
    'Enviado automaticamente pelo Stand Logistics. Muda o dia ou desativa em Alertas › Regras.',
  );
  const bad = count.critical ? ` · ${count.critical} ${count.critical === 1 ? 'crítica' : 'críticas'}` : '';
  return {
    subject: `Stand Logistics · Resumo semanal · ${__pl(fairs.length, 'feira', 'feiras')}${bad}`,
    text: lines.join('\n'),
    fairs: fairs.length,
  };
}

// Agendador: no dia da semana escolhido (weeklyDay, 1 = segunda), a partir da hora do resumo; se o programa
// estava fechado, envia na abertura seguinte dessa semana. Uma vez por semana ISO.
export function createWeeklySummary({
  readRules,
  saveRules,
  smtpStatus,
  content,
  sendMail,
  clock = () => new Date(),
}) {
  let inFlight = null;
  async function execute({ force = false } = {}) {
    const rules = readRules(),
      date = clock(),
      week = isoWeekKey(date);
    if (!force) {
      if (!rules.weeklyEmail || !rules.notificationEmail || !smtpStatus().configured)
        return { ok: true, skipped: true };
      if (rules.lastWeeklyKey === week) return { ok: true, skipped: true, reason: 'already_sent' };
      const dow = date.getDay() || 7,
        wanted = Number(rules.weeklyDay || 1);
      if (dow < wanted || (dow === wanted && date.getHours() < Number(rules.digestHour ?? 8)))
        return { ok: true, skipped: true, reason: 'not_yet' };
      if (rules.nextWeeklyRetryAt && Date.parse(rules.nextWeeklyRetryAt) > date.getTime())
        return { ok: true, skipped: true, reason: 'retry_later' };
    } else if (!rules.notificationEmail || !smtpStatus().configured)
      return { ok: false, error: 'Configura o SMTP e o e-mail de destino nas regras.' };
    const c = content({ today: localDay(date) });
    saveRules({ lastWeeklyStatus: 'sending', lastWeeklyError: '' });
    try {
      const sent = await sendMail({ to: rules.notificationEmail, subject: c.subject, text: c.text });
      saveRules({
        lastWeeklyKey: week,
        lastWeeklyAt: clock().toISOString(),
        lastWeeklyStatus: 'sent',
        lastWeeklyError: '',
        nextWeeklyRetryAt: '',
        weeklyFailures: 0,
      });
      return { ok: true, sent: true, ...(sent || {}) };
    } catch (e) {
      const failures = Number(rules.weeklyFailures || 0) + 1;
      saveRules({
        lastWeeklyStatus: 'failed',
        lastWeeklyError: String(e.message).slice(0, 500),
        weeklyFailures: failures,
        nextWeeklyRetryAt: new Date(
          date.getTime() + Math.min(120, 5 * 2 ** Math.min(5, failures - 1)) * 60000,
        ).toISOString(),
      });
      return { ok: false, error: e.message };
    }
  }
  return (opts) => {
    if (inFlight) return inFlight;
    inFlight = Promise.resolve()
      .then(() => execute(opts))
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  };
}
