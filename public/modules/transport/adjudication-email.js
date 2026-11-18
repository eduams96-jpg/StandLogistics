// Adjudicação de transporte: quadro, texto e HTML do e-mail (funções puras).
import { DEFAULT_EMAIL_SIGNATURE, readEmailSignature, signatureHtml } from '../email-signature.js';

export const QI_DEFAULT_ADDRESS = {
  company: 'Quality Impact LDA',
  facility: 'Instalações de Lousada',
  address: 'Rua da Indústria nº 192, PAV 7/8, 4620-025 Pias Lousada, Portugal',
  phone: '+351 255 815 384/385',
  email: 'geral@qualityimpact.pt',
  nif: 'PT508538009',
  loadingCutoffTime: '16:00',
};

// Minuta de Adjudicação de Transporte Formal com Regras Irrevogáveis
export function generateTransportAdjudicationEmail({
  fair = {},
  truck = {},
  quote = {},
  exportAddress = '',
} = {}) {
  const fairName = fair.name || 'Feira';
  const fairVenue = [fair.venue, fair.city, fair.country].filter(Boolean).join(' · ');
  const venueAddress = fair.address || fairVenue || 'Recinto da Feira';
  const factoryAddress = exportAddress || QI_DEFAULT_ADDRESS.address;
  const priceVal = quote.price || truck.costAmount || '';

  return `Assunto: ${adjudicationEmailSubject(fair)}

Exmos. Senhores,

Vimos por este meio confirmar a adjudicação do serviço de transporte para a Feira "${fairName}", com os seguintes dados e requisitos operacionais:

1. Dados do serviço:
• Evento: ${fairName}
• Tipo de Transporte: ${truck.type || '1 Camião Completo (13.6 LDM)'}
• Matrícula / Viatura: ${truck.plate || 'A indicar'}
• Data de Carga: ${truck.date || 'A definir'}
• Data Prevista de Descarga: ${truck.arrivalDate || fair.buildStart?.slice(0, 10) || 'A definir'}
• Valor Acordado: ${priceVal ? `${priceVal} €` : 'Conforme cotação adjudicada'}

2. Moradas:
• Morada de Carga (Fábrica):
  ${factoryAddress}
• Morada de Descarga (Recinto da Feira):
  ${venueAddress}

3. Notas e condições obrigatórias:
${ADJUDICATION_NOTES.map((n, i) => `${i + 1}. ${n}`).join('\n')}

Agradecemos a confirmação por esta via com indicação dos contactos do motorista e matrícula do reboque assim que possível.

${String(readEmailSignature())
  .split(/\n-{3,}\n/)[0]
  .trim()}`;
}

// Quadro de Adjudicação de Transporte (formato da folha Excel: Exportação a verde, Importação a rosa, total e moradas)
const TBD_LOAD = 'A definir pelo transportador';

export function defaultAdjudicationRows({ fair = {}, quotes = [] } = {}) {
  const q =
    quotes.find((x) => !x.archived && x.docType === 'freight_quote' && x.status === 'Adjudicada') ||
    quotes.find((x) => !x.archived && x.docType === 'freight_quote') ||
    {};
  const vehicle = /grup/i.test(q.vehicleType || '')
    ? `Grupagem${q.ldm ? ` (${q.ldm} LDM)` : ''}`
    : '1 Camião Completo (13.6 LDM)';
  const split = (v) => {
    const s = String(v || '');
    return { date: s.slice(0, 10), time: s.length > 10 ? s.slice(11, 16) : '' };
  };
  const unload = split(fair.buildStart),
    reload = split(fair.dismantleEnd || fair.dismantleStart);
  return [
    {
      service: 'Exportação',
      transport: vehicle,
      loadDate: '',
      loadTime: '',
      unloadDate: unload.date,
      unloadTime: unload.time,
      price: Number(q.exportPrice || 0) || '',
    },
    {
      service: 'Importação',
      transport: vehicle,
      loadDate: reload.date,
      loadTime: reload.time,
      unloadDate: '',
      unloadTime: '',
      price: Number(q.importPrice || 0) || '',
    },
  ];
}

export function adjudicationTotal(rows = []) {
  return Math.round(rows.reduce((s, r) => s + (Number(r.price) || 0), 0) * 100) / 100;
}

const fmtDayPt = (d) => (d ? d.split('-').reverse().join('/') : '');
const cellWhen = (date, time) => (date ? `${fmtDayPt(date)}${time ? ` ${time}` : ''}` : TBD_LOAD);
export const eur = (n) =>
  (Number(n) || 0).toLocaleString('pt-PT', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' €';

export const ADJ_FONT = "Calibri,'Segoe UI',Arial,sans-serif";
export function adjudicationTableHtml({ rows = [], fair = {}, esc = (v) => String(v ?? '') } = {}) {
  const venue = [fair.venue, fair.address || [fair.city, fair.country].filter(Boolean).join(', ')].filter(
    Boolean,
  );
  const td = 'border:1px solid #94a3b8;padding:4px 8px;text-align:center;font-size:11px;white-space:nowrap';
  const th =
    'border:1px solid #94a3b8;padding:4px 8px;text-align:center;font-size:11px;font-weight:700;background:#f1f5f9';
  const tbl = `border-collapse:collapse;width:auto;font-family:${ADJ_FONT};color:#0f172a`;
  return `<table cellpadding="0" cellspacing="0" style="${tbl}">
    <thead><tr><th style="${th}">SERVIÇO</th><th style="${th}">TRANSPORTE</th><th \
style="${th}">DATA DE CARGA</th><th style="${th}">DATA DESCARGA</th><th style="${th}">PREÇO UNITÁRIO</th></tr></thead>
    <tbody>${rows
      .map((r) => {
        const bg = /import/i.test(r.service) ? '#fecaca' : '#dcfce7';
        return `<tr><td style="${td};background:${bg};font-weight:700">${esc(String(r.service || '').toUpperCase())}</td><td style="${td};background:${bg}">${esc(r.transport || '')}</td><td \
style="${td};background:${bg}">${esc(cellWhen(r.loadDate, r.loadTime))}</td><td style="${td};background:${bg}">${esc(cellWhen(r.unloadDate, r.unloadTime))}</td><td \
style="${td};background:${bg}">${r.price === '' || r.price == null ? '' : esc(eur(r.price))}</td></tr>`;
      })
      .join('')}
    <tr><td colspan="4" style="${td};font-weight:700;text-align:right">VALOR TOTAL</td><td style="${td};font-weight:700">${esc(eur(adjudicationTotal(rows)))}</td></tr></tbody>
  </table>
  <br>
  <table cellpadding="0" cellspacing="0" style="${tbl}">
    <tr><th style="${th};text-decoration:underline">Morada da Feira:</th><th style="${th};text-decoration:underline">Morada das Nossas Instalações</th></tr>
    <tr><td style="${td};line-height:1.5;white-space:normal;min-width:200px">${venue.map(esc).join('<br>') || '—'}</td><td \
style="${td};line-height:1.5;white-space:normal;min-width:200px">${esc(QI_DEFAULT_ADDRESS.address).replace(', 4620', '<br>4620')}</td></tr>
  </table>`;
}

export function adjudicationTableText(rows = []) {
  return (
    rows
      .map(
        (r) =>
          `• ${String(r.service || '').toUpperCase()} — ${r.transport || ''} — Carga: ${cellWhen(r.loadDate, r.loadTime)} — \
Descarga: ${cellWhen(r.unloadDate, r.unloadTime)} — ${r.price === '' ? 'Preço a indicar' : eur(r.price)}`,
      )
      .join('\n') + `\n• VALOR TOTAL: ${eur(adjudicationTotal(rows))}`
  );
}

// Assunto: "Adjudicação <Feira> <Mês> <Ano>" (mês/ano da montagem ou, na falta, do início da feira)
const PT_MONTHS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
export function adjudicationEmailSubject(fair = {}) {
  const ref = String(fair.eventStart || fair.start || fair.buildStart || fair.dismantleStart || '').slice(
    0,
    10,
  );
  const m = ref.match(/^(\d{4})-(\d{2})/);
  return ['Adjudicação', fair.name || 'Feira', m ? PT_MONTHS[Number(m[2]) - 1] : '', m ? m[1] : '']
    .filter(Boolean)
    .join(' ');
}

export const ADJUDICATION_NOTES = [
  'As datas e horas fixadas nesta adjudicação têm caráter estritamente irrevogável.',
  'Na fatura deverá constar sempre o nome da Feira, Edição e Ano, devendo este e-mail de adjudicação ser anexado à mesma.',
  'Em caso de carga completa, o camião deverá ser lacrado no final do carregamento, tanto nas nossas instalações como no regresso da feira.',
  `O horário limite para a carga de camiões nas nossas instalações de Lousada é, irrevogavelmente, até às ${QI_DEFAULT_ADDRESS.loadingCutoffTime}. \
Após este horário, eventuais custos adicionais serão imputados ao transportador.`,
];

export function adjudicationEmailHtml({
  rows = [],
  fair = {},
  signature = DEFAULT_EMAIL_SIGNATURE,
  esc = (v) => String(v ?? ''),
} = {}) {
  const p = 'margin:0 0 10px';
  const h = 'margin:16px 0 6px;font-size:12px;font-weight:700';
  return `<div style="font-family:${ADJ_FONT};font-size:12px;color:#0f172a;line-height:1.45">
  <p style="${p}">Exmos. Senhores,</p>
  <p style="${p}">Vimos por este meio confirmar a adjudicação do serviço de transporte para a Feira "${esc(fair.name || 'Feira')}", com os seguintes dados e requisitos operacionais:</p>
  <p style="${h}">1. Dados do serviço e moradas</p>
  ${adjudicationTableHtml({ rows, fair, esc })}
  <p style="${h}">2. Notas e condições obrigatórias</p>
  <ol style="margin:0 0 10px;padding-left:20px">${ADJUDICATION_NOTES.map((n) => `<li style="margin:0 0 4px">${esc(n)}</li>`).join('')}</ol>
  <p style="${p}">Agradecemos a confirmação por esta via com indicação dos contactos do motorista e matrícula do reboque assim que possível.</p>
  ${signatureHtml(signature, esc)}
</div>`;
}
