// PDF do pacote por pessoa (v0.93 2C): página «Info da feira» desenhada com texto, depois os documentos
// (PDFs copiados página a página; PNG/JPG numa página A4). O resto vai para `skipped` em vez de falhar.
// pdf-lib (bundle UMD sem dependências) só é carregado no primeiro pacote, para não pesar no arranque.
import { createRequire } from 'node:module';

let lib = null;
const pdfLib = () => (lib ??= createRequire(import.meta.url)('pdf-lib/dist/pdf-lib.min.js'));

const A4 = [595.28, 841.89];
const MARGIN = 50;
// Caracteres do WinAnsi além do Latin-1 (as fontes standard do PDF só sabem desenhar estes).
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
const REPLACE = { '→': '->', '←': '<-', '⇒': '=>', '≥': '>=', '≤': '<=', '✓': 'v', '✔': 'v', '×': 'x' };

export function sanitizePdfText(text) {
  let out = '';
  for (const ch of String(text ?? '').replace(/\t/g, ' ')) {
    const c = ch.codePointAt(0);
    if (REPLACE[ch]) out += REPLACE[ch];
    else if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WIN_ANSI_EXTRA.has(ch)) out += ch;
  }
  return out;
}

function wrap(text, font, size, width) {
  const words = text.split(/ +/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (!cur || font.widthOfTextAtSize(next, size) <= width) cur = next;
    else {
      lines.push(cur);
      cur = w;
    }
    // Palavra sozinha mais larga que a linha: corta à força.
    while (font.widthOfTextAtSize(cur, size) > width && cur.length > 1) {
      let i = cur.length - 1;
      while (i > 1 && font.widthOfTextAtSize(cur.slice(0, i), size) > width) i--;
      lines.push(cur.slice(0, i));
      cur = cur.slice(i);
    }
  }
  lines.push(cur);
  return lines;
}

async function drawInfo(doc, infoLines) {
  const { StandardFonts, rgb } = pdfLib();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const width = A4[0] - 2 * MARGIN;
  let page = null,
    y = 0,
    count = 0;
  const newPage = () => {
    page = doc.addPage(A4);
    count++;
    y = A4[1] - MARGIN;
  };
  newPage();
  page.drawText('Info da feira', { x: MARGIN, y: y - 18, size: 18, font: bold, color: rgb(0.1, 0.2, 0.4) });
  y -= 44;
  for (const raw of infoLines) {
    const text = sanitizePdfText(raw);
    if (!text.trim()) {
      y -= 8;
      continue;
    }
    const heading = !/:/.test(text) && text.length < 40;
    const f = heading ? bold : font,
      size = heading ? 13 : 11;
    for (const line of wrap(text, f, size, width)) {
      if (y - size < MARGIN) newPage();
      page.drawText(line, { x: MARGIN, y: y - size, size, font: f, color: rgb(0.1, 0.1, 0.1) });
      y -= size + 5;
    }
  }
  return count;
}

const isPdf = (b) => b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
const isPng = (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
const isJpg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

export const UNSUPPORTED_FORMAT = 'formato não suportado (só PDF, PNG ou JPG)';
// Pelos primeiros bytes: o pacote só junta PDF, PNG e JPG (usado também na pré-visualização do ecrã).
export const packFormatOk = (head) => {
  const b = head instanceof Uint8Array ? head : new Uint8Array(head || []);
  return isPdf(b) || isPng(b) || isJpg(b);
};

// Dimensões pelo cabeçalho (PNG: IHDR; JPEG: primeiro SOFn), para recusar imagens enormes sem as descodificar.
const MAX_IMAGE_PIXELS = 40e6;
function imageSize(b) {
  if (isPng(b) && b.length >= 24) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return { w: v.getUint32(16), h: v.getUint32(20) };
  }
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1],
      len = (b[i + 2] << 8) | b[i + 3];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
    i += 2 + len;
  }
  return null;
}

export async function buildPackPdf({ infoLines = [], files = [], maxPages = 300 } = {}) {
  const { PDFDocument } = pdfLib();
  const doc = await PDFDocument.create();
  doc.setTitle('Documentação');
  doc.setProducer('Stand Logistics');
  const skipped = [];
  let total = 0;
  if ((infoLines || []).some((l) => String(l ?? '').trim())) total += await drawInfo(doc, infoLines);
  for (const f of files) {
    const name = String(f?.name || 'ficheiro'),
      bytes = f?.bytes ? new Uint8Array(f.bytes) : new Uint8Array();
    const skip = (reason) => skipped.push({ name, reason, ...(f?.id ? { id: f.id } : {}) });
    try {
      if (isPdf(bytes)) {
        const src = await PDFDocument.load(bytes, { updateMetadata: false });
        const n = src.getPageCount();
        if (!n) {
          skip('PDF sem páginas ou danificado');
          continue;
        }
        if (total + n > maxPages) {
          skip('demasiadas páginas no pacote');
          continue;
        }
        for (const p of await doc.copyPages(src, src.getPageIndices())) doc.addPage(p);
        total += n;
      } else if (isPng(bytes) || isJpg(bytes)) {
        if (total + 1 > maxPages) {
          skip('demasiadas páginas no pacote');
          continue;
        }
        const dim = imageSize(bytes);
        if (dim && dim.w * dim.h > MAX_IMAGE_PIXELS) {
          skip('imagem demasiado grande (mais de 40 megapíxeis)');
          continue;
        }
        const img = isPng(bytes) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        const size = img.width > img.height ? [A4[1], A4[0]] : A4;
        const scale = Math.min(1, (size[0] - 2 * MARGIN) / img.width, (size[1] - 2 * MARGIN) / img.height);
        const w = img.width * scale,
          h = img.height * scale;
        const page = doc.addPage(size);
        page.drawImage(img, { x: (size[0] - w) / 2, y: (size[1] - h) / 2, width: w, height: h });
        total += 1;
      } else skip(UNSUPPORTED_FORMAT);
    } catch (e) {
      skip(/encrypt/i.test(String(e?.message)) ? 'PDF protegido por palavra-passe' : 'ficheiro danificado');
    }
  }
  if (!total) doc.addPage(A4);
  return { pdf: await doc.save(), skipped };
}
