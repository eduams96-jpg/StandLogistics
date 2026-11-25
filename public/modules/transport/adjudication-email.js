// Adjudicação de transporte: quadro, texto e HTML do e-mail (funções puras).
import { DEFAULT_EMAIL_SIGNATURE, readEmailSignature, signatureHtml } from '../email-signature.js';
import { formatMoney, currencySymbol } from '../money/currency.js';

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
• Valor Acordado: ${priceVal ? `${priceVal} ${currencySymbol()}` : 'Conforme cotação adjudicada'}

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
const cellWhen = (date, time) => (date ? `${fmtDayPt(date)}${time ? ` - ${time}` : ''}` : TBD_LOAD);
export const eur = (n) =>
  (Number(n) || 0).toLocaleString('pt-PT', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) +
  ` ${currencySymbol()}`;

export const ADJ_FONT = "Calibri,'Segoe UI',Arial,sans-serif";
export const ADJ_TEMPLATE_KEY = 'slAdjudicationTemplate';
export const ADJUDICATION_NOTES = [
  'As datas e horas fixadas nesta adjudicação têm caráter estritamente irrevogável.',
  'Na fatura deverá constar sempre o nome da Feira, Edição e Ano, devendo este e-mail de adjudicação ser anexado à mesma.',
  'Em caso de carga completa, o camião deverá ser lacrado no final do carregamento, tanto nas nossas instalações como no regresso da feira.',
  `O horário limite para a carga de camiões nas nossas instalações de Lousada é, irrevogavelmente, até às ${QI_DEFAULT_ADDRESS.loadingCutoffTime}. \
Após este horário, eventuais custos adicionais serão imputados ao transportador.`,
];

export const DEFAULT_ADJUDICATION_TEMPLATE = {
  intro:
    'Vimos por este meio confirmar a adjudicação do serviço de transporte para a Feira "{feira}", com os seguintes dados e requisitos operacionais:',
  ourAddress: 'Rua da Indústria nº 192, PAV 7/8\n4620-025 Pias Lousada, Portugal',
  notesText: ADJUDICATION_NOTES.join('\n'),
  closing:
    'Agradecemos a confirmação por esta via com indicação dos contactos do motorista e matrícula do reboque assim que possível.',
};

export function readAdjudicationTemplate() {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_ADJUDICATION_TEMPLATE };
    const raw = localStorage.getItem(ADJ_TEMPLATE_KEY);
    if (!raw) return { ...DEFAULT_ADJUDICATION_TEMPLATE };
    const parsed = JSON.parse(raw);
    return {
      intro: String(parsed?.intro || DEFAULT_ADJUDICATION_TEMPLATE.intro),
      ourAddress: String(parsed?.ourAddress || DEFAULT_ADJUDICATION_TEMPLATE.ourAddress),
      notesText: String(parsed?.notesText ?? DEFAULT_ADJUDICATION_TEMPLATE.notesText),
      closing: String(parsed?.closing || DEFAULT_ADJUDICATION_TEMPLATE.closing),
    };
  } catch {
    return { ...DEFAULT_ADJUDICATION_TEMPLATE };
  }
}

export function saveAdjudicationTemplate(tpl = {}) {
  const next = {
    intro: String(tpl.intro || DEFAULT_ADJUDICATION_TEMPLATE.intro),
    ourAddress: String(tpl.ourAddress || DEFAULT_ADJUDICATION_TEMPLATE.ourAddress),
    notesText: String(tpl.notesText ?? DEFAULT_ADJUDICATION_TEMPLATE.notesText),
    closing: String(tpl.closing || DEFAULT_ADJUDICATION_TEMPLATE.closing),
  };
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(ADJ_TEMPLATE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function resetAdjudicationTemplate() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(ADJ_TEMPLATE_KEY);
  } catch {}
  return { ...DEFAULT_ADJUDICATION_TEMPLATE };
}

export function adjudicationTableHtml({
  rows = [],
  fair = {},
  ourAddress = '',
  esc = (v) => String(v ?? ''),
} = {}) {
  const venue = [fair.venue, fair.address || [fair.city, fair.country].filter(Boolean).join(', ')].filter(
    Boolean,
  );
  const resolvedOurAddress = ourAddress || readAdjudicationTemplate().ourAddress;
  const ourAddressHtml = esc(resolvedOurAddress).replace(/\n/g, '<br>');
  const tdBase =
    `border:1px solid #94a3b8;padding:7px 10px;text-align:center;font-family:${ADJ_FONT};` +
    `font-size:10pt;color:#0f172a;vertical-align:middle`;
  const thBase =
    `border:1px solid #94a3b8;padding:7px 10px;text-align:center;font-family:${ADJ_FONT};` +
    `font-size:9.5pt;font-weight:700;color:#0f172a;background:#f1f5f9;vertical-align:middle`;
  const tbl = `border-collapse:collapse;width:920px;min-width:920px;table-layout:fixed;font-family:${ADJ_FONT};font-size:10pt;color:#0f172a`;
  const w1 = [125, 275, 195, 195, 130];
  const w2 = [460, 460];
  return `<table width="920" cellpadding="0" cellspacing="0" border="1" bordercolor="#94a3b8" style="${tbl}">
    <colgroup>${w1.map((w) => `<col width="${w}" style="width:${w}px">`).join('')}</colgroup>
    <thead><tr><th width="${w1[0]}" style="${thBase};width:${w1[0]}px;white-space:nowrap">SERVIÇO</th><th \
width="${w1[1]}" style="${thBase};width:${w1[1]}px">TRANSPORTE</th><th width="${w1[2]}" \
style="${thBase};width:${w1[2]}px">DATA DE CARGA</th><th width="${w1[3]}" \
style="${thBase};width:${w1[3]}px">DATA DESCARGA</th><th width="${w1[4]}" \
style="${thBase};width:${w1[4]}px;white-space:nowrap">PREÇO UNITÁRIO</th></tr></thead>
    <tbody>${rows
      .map((r) => {
        const bg = /import/i.test(r.service) ? '#fecaca' : '#dcfce7';
        return `<tr><td width="${w1[0]}" style="${tdBase};width:${w1[0]}px;background:${bg};font-weight:700;white-space:nowrap">${esc(String(r.service || '').toUpperCase())}</td><td \
width="${w1[1]}" style="${tdBase};width:${w1[1]}px;background:${bg}">${esc(r.transport || '')}</td><td \
width="${w1[2]}" style="${tdBase};width:${w1[2]}px;background:${bg}">${esc(cellWhen(r.loadDate, r.loadTime))}</td><td \
width="${w1[3]}" style="${tdBase};width:${w1[3]}px;background:${bg}">${esc(cellWhen(r.unloadDate, r.unloadTime))}</td><td \
width="${w1[4]}" style="${tdBase};width:${w1[4]}px;background:${bg};white-space:nowrap">${r.price === '' || r.price == null ? '' : esc(eur(r.price))}</td></tr>`;
      })
      .join('')}
    <tr><td colspan="4" style="${tdBase};font-weight:700;text-align:right;background:#f8fafc">VALOR TOTAL</td>
    <td width="${w1[4]}" style="${tdBase};width:${w1[4]}px;font-weight:700;background:#f8fafc;white-space:nowrap">
    ${esc(eur(adjudicationTotal(rows)))}</td></tr></tbody>
  </table>
  <p style="margin:0;padding:0;font-family:${ADJ_FONT};font-size:10pt;line-height:10pt">&nbsp;</p>
  <table width="920" cellpadding="0" cellspacing="0" border="1" bordercolor="#94a3b8" style="${tbl}">
    <colgroup>${w2.map((w) => `<col width="${w}" style="width:${w}px">`).join('')}</colgroup>
    <tr><th width="${w2[0]}" style="${thBase};width:${w2[0]}px;text-align:left;text-decoration:underline">Morada da Feira:</th>
    <th width="${w2[1]}" style="${thBase};width:${w2[1]}px;text-align:left;text-decoration:underline">
    Morada das Nossas Instalações:</th></tr>
    <tr><td width="${w2[0]}" style="${tdBase};width:${w2[0]}px;text-align:left;line-height:1.45">${venue.map(esc).join('<br>') || '—'}</td><td \
width="${w2[1]}" style="${tdBase};width:${w2[1]}px;text-align:left;line-height:1.45">${ourAddressHtml}</td></tr>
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

export function adjudicationEmailHtml({
  rows = [],
  fair = {},
  signature = DEFAULT_EMAIL_SIGNATURE,
  logoSrc = '',
  template = null,
  esc = (v) => String(v ?? ''),
} = {}) {
  const tpl = template || readAdjudicationTemplate();
  const fairName = esc(fair.name || 'Feira');
  const introText = esc(tpl.intro || DEFAULT_ADJUDICATION_TEMPLATE.intro).replace(/\{feira\}/g, fairName);
  const notes = String(tpl.notesText ?? DEFAULT_ADJUDICATION_TEMPLATE.notesText)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const closingText = esc(tpl.closing || DEFAULT_ADJUDICATION_TEMPLATE.closing);
  const gap = `<p style="margin:0;padding:0;font-family:${ADJ_FONT};font-size:9pt;line-height:9pt">&nbsp;</p>`;
  const p = `margin:0;padding:0;font-family:${ADJ_FONT};font-size:11pt;line-height:1.45;color:#0f172a`;
  const h = `margin:0;padding:0;font-family:${ADJ_FONT};font-size:11pt;font-weight:700;line-height:1.4;color:#0f172a`;
  const logoHtml = logoSrc
    ? `${gap}<p style="margin:0;padding:0">` +
      `<img src="${logoSrc}" alt="Quality Impact" width="148" height="70" ` +
      `style="display:block;width:148px;height:70px;border:0"></p>${gap}`
    : gap;
  const liStyle = `margin:0 0 3pt 0;font-family:${ADJ_FONT};font-size:11pt;line-height:1.4;color:#0f172a`;
  const olStyle = `margin:4pt 0 0 0;padding-left:20pt;font-family:${ADJ_FONT};font-size:11pt;line-height:1.4;color:#0f172a`;
  const listHtml = notes.map((n) => `<li style="${liStyle}">${esc(n)}</li>`).join('');
  return `<div style="font-family:${ADJ_FONT};font-size:11pt;color:#0f172a;background:#ffffff;line-height:1.45">
  <p style="${p}">Exmos. Senhores,</p>
  ${gap}
  <p style="${p}">${introText}</p>
  ${gap}
  <p style="${h}">1. Dados do serviço e moradas</p>
  <p style="margin:0;padding:0;font-size:5pt;line-height:5pt">&nbsp;</p>
  ${adjudicationTableHtml({ rows, fair, ourAddress: tpl.ourAddress, esc })}
  ${gap}
  <p style="${h}">2. Notas e condições obrigatórias</p>
  <ol style="${olStyle}">${listHtml}</ol>
  ${gap}
  <p style="${p}">${closingText}</p>
  ${logoHtml}
  ${signatureHtml(signature, esc)}
</div>`;
}

export function adjudicationTableOutlookHtml({
  rows = [],
  fair = {},
  ourAddress = '',
  esc = (v) => String(v ?? ''),
} = {}) {
  const venue = [fair.venue, fair.address || [fair.city, fair.country].filter(Boolean).join(', ')].filter(
    Boolean,
  );
  const resolvedOurAddress = ourAddress || readAdjudicationTemplate().ourAddress;
  const ourAddressHtml = esc(resolvedOurAddress).replace(/\n/g, '<br>');
  const tdBase =
    `border:1.0pt solid #94a3b8;mso-border-alt:solid #94a3b8 .75pt;padding:5.25pt 7.5pt;` +
    `mso-padding-alt:5.25pt 7.5pt 5.25pt 7.5pt;text-align:center;font-family:${ADJ_FONT};` +
    `font-size:10.0pt;color:#0f172a;vertical-align:middle`;
  const thBase =
    `border:1.0pt solid #94a3b8;mso-border-alt:solid #94a3b8 .75pt;padding:5.25pt 7.5pt;` +
    `mso-padding-alt:5.25pt 7.5pt 5.25pt 7.5pt;text-align:center;font-family:${ADJ_FONT};` +
    `font-size:9.5pt;font-weight:700;color:#0f172a;background:#f1f5f9;vertical-align:middle`;
  const tbl =
    `border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;width:690.0pt;` +
    `table-layout:fixed;font-family:${ADJ_FONT};font-size:10.0pt;color:#0f172a`;
  const p1 = [94, 206, 146, 146, 98];
  const w1 = [125, 275, 195, 195, 130];
  const p2 = [345, 345];
  const w2 = [460, 460];
  return `<table class="MsoTableGrid" width="920" cellpadding="0" cellspacing="0" border="1" style="${tbl}">
    <colgroup>${w1.map((w, i) => `<col width="${w}" style="width:${p1[i]}.0pt;mso-width-source:userset">`).join('')}</colgroup>
    <thead><tr><th width="${w1[0]}" style="${thBase};width:${p1[0]}.0pt;white-space:nowrap">SERVIÇO</th><th \
width="${w1[1]}" style="${thBase};width:${p1[1]}.0pt">TRANSPORTE</th><th width="${w1[2]}" \
style="${thBase};width:${p1[2]}.0pt">DATA DE CARGA</th><th width="${w1[3]}" \
style="${thBase};width:${p1[3]}.0pt">DATA DESCARGA</th><th width="${w1[4]}" \
style="${thBase};width:${p1[4]}.0pt;white-space:nowrap">PREÇO UNITÁRIO</th></tr></thead>
    <tbody>${rows
      .map((r) => {
        const bg = /import/i.test(r.service) ? '#fecaca' : '#dcfce7';
        return `<tr><td width="${w1[0]}" style="${tdBase};width:${p1[0]}.0pt;background:${bg};font-weight:700;white-space:nowrap">${esc(String(r.service || '').toUpperCase())}</td><td \
width="${w1[1]}" style="${tdBase};width:${p1[1]}.0pt;background:${bg}">${esc(r.transport || '')}</td><td \
width="${w1[2]}" style="${tdBase};width:${p1[2]}.0pt;background:${bg}">${esc(cellWhen(r.loadDate, r.loadTime))}</td><td \
width="${w1[3]}" style="${tdBase};width:${p1[3]}.0pt;background:${bg}">${esc(cellWhen(r.unloadDate, r.unloadTime))}</td><td \
width="${w1[4]}" style="${tdBase};width:${p1[4]}.0pt;background:${bg};white-space:nowrap">${r.price === '' || r.price == null ? '' : esc(eur(r.price))}</td></tr>`;
      })
      .join('')}
    <tr><td colspan="4" width="${w1[0] + w1[1] + w1[2] + w1[3]}" style="${tdBase};width:${p1[0] + p1[1] + p1[2] + p1[3]}.0pt;font-weight:700;text-align:right;background:#f8fafc">VALOR TOTAL</td>
    <td width="${w1[4]}" style="${tdBase};width:${p1[4]}.0pt;font-weight:700;background:#f8fafc;white-space:nowrap">
    ${esc(eur(adjudicationTotal(rows)))}</td></tr></tbody>
  </table>
  <p class="MsoNormal" style="margin:0;padding:0;font-family:${ADJ_FONT};font-size:10pt;line-height:10pt">&nbsp;</p>
  <table class="MsoTableGrid" width="920" cellpadding="0" cellspacing="0" border="1" style="${tbl}">
    <colgroup>${w2.map((w, i) => `<col width="${w}" style="width:${p2[i]}.0pt;mso-width-source:userset">`).join('')}</colgroup>
    <tr><th width="${w2[0]}" style="${thBase};width:${p2[0]}.0pt;text-align:left;text-decoration:underline">Morada da Feira:</th>
    <th width="${w2[1]}" style="${thBase};width:${p2[1]}.0pt;text-align:left;text-decoration:underline">
    Morada das Nossas Instalações:</th></tr>
    <tr><td width="${w2[0]}" style="${tdBase};width:${p2[0]}.0pt;text-align:left;line-height:1.45">${venue.map(esc).join('<br>') || '—'}</td><td \
width="${w2[1]}" style="${tdBase};width:${p2[1]}.0pt;text-align:left;line-height:1.45">${ourAddressHtml}</td></tr>
  </table>`;
}

export function wrapOutlookHtmlDocument(bodyHtml = '') {
  return (
    `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" ` +
    `xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8">` +
    `<style>table{border-collapse:collapse}p.MsoNormal{margin:0;padding:0}</style></head>` +
    `<body lang="PT" style="margin:0;padding:0;background:#ffffff;font-family:${ADJ_FONT};font-size:11pt">` +
    `<!--StartFragment-->${bodyHtml}<!--EndFragment--></body></html>`
  );
}

export function adjudicationOutlookHtml({
  rows = [],
  fair = {},
  signature = DEFAULT_EMAIL_SIGNATURE,
  logoSrc = '',
  template = null,
  esc = (v) => String(v ?? ''),
} = {}) {
  const tpl = template || readAdjudicationTemplate();
  const fairName = esc(fair.name || 'Feira');
  const introText = esc(tpl.intro || DEFAULT_ADJUDICATION_TEMPLATE.intro).replace(/\{feira\}/g, fairName);
  const notes = String(tpl.notesText ?? DEFAULT_ADJUDICATION_TEMPLATE.notesText)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const closingText = esc(tpl.closing || DEFAULT_ADJUDICATION_TEMPLATE.closing);
  const gap = `<p class="MsoNormal" style="margin:0;padding:0;font-family:${ADJ_FONT};font-size:9pt;line-height:9pt">&nbsp;</p>`;
  const p = `margin:0;padding:0;font-family:${ADJ_FONT};font-size:11pt;line-height:1.45;color:#0f172a`;
  const h = `margin:0;padding:0;font-family:${ADJ_FONT};font-size:11pt;font-weight:700;line-height:1.4;color:#0f172a`;
  const logoHtml = logoSrc
    ? `${gap}<p class="MsoNormal" style="margin:0;padding:0">` +
      `<img src="${logoSrc}" alt="Quality Impact" width="148" height="70" ` +
      `style="display:block;width:148px;height:70px;border:0"></p>${gap}`
    : gap;
  const liStyle = `margin:0 0 3pt 0;font-family:${ADJ_FONT};font-size:11pt;line-height:1.4;color:#0f172a`;
  const olStyle = `margin:4pt 0 0 0;padding-left:20pt;font-family:${ADJ_FONT};font-size:11pt;line-height:1.4;color:#0f172a`;
  const listHtml = notes.map((n) => `<li style="${liStyle}">${esc(n)}</li>`).join('');
  const body = `<div style="font-family:${ADJ_FONT};font-size:11pt;color:#0f172a;background:#ffffff;line-height:1.45">
  <p class="MsoNormal" style="${p}">Exmos. Senhores,</p>
  ${gap}
  <p class="MsoNormal" style="${p}">${introText}</p>
  ${gap}
  <p class="MsoNormal" style="${h}">1. Dados do serviço e moradas</p>
  <p class="MsoNormal" style="margin:0;padding:0;font-size:5pt;line-height:5pt">&nbsp;</p>
  ${adjudicationTableOutlookHtml({ rows, fair, ourAddress: tpl.ourAddress, esc })}
  ${gap}
  <p class="MsoNormal" style="${h}">2. Notas e condições obrigatórias</p>
  <ol style="${olStyle}">${listHtml}</ol>
  ${gap}
  <p class="MsoNormal" style="${p}">${closingText}</p>
  ${logoHtml}
  ${signatureHtml(signature, esc)}
</div>`;
  return wrapOutlookHtmlDocument(body);
}
