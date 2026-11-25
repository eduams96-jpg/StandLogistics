import { fmtDate, euro } from './api.js';

function esc(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const COPY = {
  pt: {
    title: 'Proposta de Orçamento',
    client: 'Cliente',
    fair: 'Feira / Evento',
    location: 'Local / Recinto',
    dates: 'Datas do Evento',
    stand: 'Stand / Pavilhão',
    area: 'Área',
    rubric: 'Rubrica / Descrição',
    amount: 'Valor (€)',
    total: 'Total Estimado (s/ IVA)',
    termsTitle: 'Condições Comerciais',
    terms: [
      'Condições de pagamento: 50% na adjudicação e 50% até 10 dias antes da montagem.',
      'Inclui: produção, transporte ida/volta, montagem, desmontagem e coordenação logística.',
      'Exclui: serviços oficiais do recinto (eletricidade, água, internet, limpeza, seguros de exposição) salvo indicação expressa.',
      'Validade da proposta: 15 dias.',
    ],
    print: 'Imprimir / PDF',
    noLines: 'Sem rubricas orçamentadas nesta feira.',
  },
  en: {
    title: 'Budget Proposal',
    client: 'Client',
    fair: 'Trade Show / Event',
    location: 'Venue / City',
    dates: 'Event Dates',
    stand: 'Stand / Hall',
    area: 'Area',
    rubric: 'Category / Description',
    amount: 'Amount (€)',
    total: 'Estimated Total (excl. VAT)',
    termsTitle: 'Commercial Terms',
    terms: [
      'Payment terms: 50% upon confirmation and 50% at least 10 days prior to build-up.',
      'Included: production, round-trip transport, stand build-up, dismantling and logistics coordination.',
      'Excluded: official venue services (electricity, water, internet, cleaning, exhibition insurance) unless explicitly stated.',
      'Proposal validity: 15 days.',
    ],
    print: 'Print / PDF',
    noLines: 'No budget items recorded for this fair.',
  },
};

export function openProposalPrint(fair, project, money, lang = 'pt') {
  const language = lang === 'en' ? 'en' : 'pt';
  const t = COPY[language];
  const win = window.open('', '_blank', 'width=920,height=760');
  if (!win) return;

  const lines = (money?.rubricas || []).filter((r) => Number(r.orcamentado || 0) > 0);
  const total = Number(money?.totais?.orcamentado || 0);

  const html = `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8" />
<title>${esc(t.title)} — ${esc(project?.projectName || project?.name || fair?.name)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif; color: #18181b; margin: 36px; line-height: 1.5; }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #18181b; padding-bottom: 16px; }
  h1 { margin: 0; font-size: 22px; letter-spacing: -0.02em; }
  .meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin: 22px 0; padding: 16px; background: #fafafa; border: 1px solid #e4e4e7; border-radius: 8px; }
  .lbl { font-size: 10.5px; text-transform: uppercase; letter-spacing: .05em; color: #71717a; }
  .val { font-size: 13.5px; font-weight: 600; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13.5px; }
  th, td { padding: 10px 12px; border-bottom: 1px solid #e4e4e7; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; color: #71717a; background: #fafafa; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .total-row td { font-weight: 700; font-size: 15px; border-top: 2px solid #18181b; border-bottom: none; padding-top: 12px; }
  .terms { margin-top: 28px; padding: 16px; border: 1px solid #e4e4e7; border-radius: 8px; font-size: 12.5px; color: #3f3f46; }
  .terms h3 { margin: 0 0 8px; font-size: 12px; text-transform: uppercase; color: #18181b; }
  .terms ul { margin: 0; padding-left: 18px; }
  .project { color: #71717a; font-size: 13px; margin-top: 4px; }
  .empty { color: #71717a; }
  .btn { padding: 7px 14px; border: none; background: #18181b; color: #fff; border-radius: 6px; font-size: 12.5px; cursor: pointer; }
  @media print { .btn { display: none; } body { margin: 20px; } }
</style>
</head>
<body>
  <header>
    <div>
      <h1>${esc(t.title)}</h1>
      <div class="project">${esc(project?.projectName || project?.name || fair?.name)}</div>
    </div>
    <button type="button" class="btn">${esc(t.print)}</button>
  </header>

  <div class="meta">
    <div><div class="lbl">${esc(t.client)}</div><div class="val">${esc(project?.client || project?.clientName || '—')}</div></div>
    <div><div class="lbl">${esc(t.fair)}</div><div class="val">${esc(fair?.name || '—')}</div></div>
    <div><div class="lbl">${esc(t.location)}</div><div class="val">${esc([fair?.venue, fair?.city, fair?.country].filter(Boolean).join(' · ') || '—')}</div></div>
    <div><div class="lbl">${esc(t.dates)}</div><div class="val">${esc(fmtDate(fair?.eventStart))} → ${esc(fmtDate(fair?.eventEnd))}</div></div>
    <div><div class="lbl">${esc(t.stand)}</div><div class="val">${esc([project?.hall, project?.stand].filter(Boolean).join(' · ') || '—')}</div></div>
    <div><div class="lbl">${esc(t.area)}</div><div class="val">${project?.areaM2 ? `${esc(project.areaM2)} m²` : '—'}</div></div>
  </div>

  <table>
    <thead>
      <tr><th>${esc(t.rubric)}</th><th class="num">${esc(t.amount)}</th></tr>
    </thead>
    <tbody>
      ${
        lines.length
          ? lines.map((r) => `<tr><td>${esc(r.rubrica)}</td><td class="num">${esc(euro(r.orcamentado))}</td></tr>`).join('')
          : `<tr><td colspan="2" class="empty">${esc(t.noLines)}</td></tr>`
      }
      <tr class="total-row">
        <td>${esc(t.total)}</td>
        <td class="num">${esc(euro(total))}</td>
      </tr>
    </tbody>
  </table>

  <div class="terms">
    <h3>${esc(t.termsTitle)}</h3>
    <ul>${t.terms.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>
  </div>
</body>
</html>`;

  win.document.write(html);
  win.document.close();
  win.document.querySelector('.btn')?.addEventListener('click', () => win.print());
}
