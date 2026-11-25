// Gerador puro de rascunho Outlook (.eml / X-Unsent: 1) com HTML Word/MSO e logótipo embutido (CID).

function toBase64Utf8(str = '') {
  const bytes = new TextEncoder().encode(String(str ?? ''));
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function chunk76(b64 = '') {
  const out = [];
  for (let i = 0; i < b64.length; i += 76) out.push(b64.slice(i, i + 76));
  return out.join('\r\n');
}

function encodeSubjectWord(str = '') {
  const clean = String(str ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
  if (!clean) return '';
  if (/^[\x20-\x7e]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${toBase64Utf8(clean)}?=`;
}

export function emlFilename(subject = 'Adjudicacao') {
  const slug = String(subject || 'Adjudicacao')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${slug || 'Adjudicacao'}.eml`;
}

export function buildAdjudicationEml({ to = '', subject = '', html = '', text = '', logoDataUri = '' } = {}) {
  const ts = Date.now().toString(36);
  const altBnd = `----=_SL_Alt_${ts}`;
  const relBnd = `----=_SL_Rel_${ts}`;
  const cid = 'qi-logo@standlogistics';
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(String(logoDataUri || '').trim());
  const htmlOut = match ? String(html || '').replace(logoDataUri, `cid:${cid}`) : String(html || '');

  const headers = ['X-Unsent: 1', 'MIME-Version: 1.0'];
  const cleanTo = String(to || '')
    .replace(/[\r\n]+/g, '')
    .trim();
  if (cleanTo) headers.push(`To: ${cleanTo}`);
  headers.push(`Subject: ${encodeSubjectWord(subject)}`);

  const altPart = [
    `--${altBnd}`,
    'Content-Type: text/plain; charset="utf-8"',
    'Content-Transfer-Encoding: base64',
    '',
    chunk76(toBase64Utf8(text || '')),
    `--${altBnd}`,
    'Content-Type: text/html; charset="utf-8"',
    'Content-Transfer-Encoding: base64',
    '',
    chunk76(toBase64Utf8(htmlOut)),
    `--${altBnd}--`,
  ].join('\r\n');

  if (!match) {
    return (
      [...headers, `Content-Type: multipart/alternative; boundary="${altBnd}"`, '', altPart].join('\r\n') +
      '\r\n'
    );
  }

  const [, mimeType, imgB64] = match;
  const imgPart = [
    `--${relBnd}`,
    `Content-Type: ${mimeType}; name="quality-impact-logo.png"`,
    'Content-Transfer-Encoding: base64',
    `Content-ID: <${cid}>`,
    'Content-Disposition: inline; filename="quality-impact-logo.png"',
    '',
    chunk76(imgB64.replace(/\s+/g, '')),
    `--${relBnd}--`,
  ].join('\r\n');

  return (
    [
      ...headers,
      `Content-Type: multipart/related; type="multipart/alternative"; boundary="${relBnd}"`,
      '',
      `--${relBnd}`,
      `Content-Type: multipart/alternative; boundary="${altBnd}"`,
      '',
      altPart,
      imgPart,
    ].join('\r\n') + '\r\n'
  );
}
