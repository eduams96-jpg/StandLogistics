// Stand Logistics · Módulo de Conexão Móvel (QR Code) e Partilha WhatsApp
// Gerador QR Code SVG puro e formatador de Ficha de Missão para WhatsApp

const GF256_EXP = new Uint8Array(512);
const GF256_LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  GF256_EXP[i] = x;
  GF256_EXP[i + 255] = x;
  GF256_LOG[x] = i;
  x = (x << 1) ^ ((x >> 7) * 0x11d);
}

function gfMul(x, y) {
  if (x === 0 || y === 0) return 0;
  return GF256_EXP[GF256_LOG[x] + GF256_LOG[y]];
}

function rsComputeDivisor(degree) {
  let result = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(result.length + 1);
    for (let j = 0; j < result.length; j++) {
      next[j] ^= gfMul(result[j], GF256_EXP[i]);
      next[j + 1] ^= result[j];
    }
    result = next;
  }
  return result;
}

function rsComputeRemainder(data, divisor) {
  const result = new Uint8Array(divisor.length - 1);
  for (const b of data) {
    const factor = b ^ result[0];
    result.copyWithin(0, 1);
    result[result.length - 1] = 0;
    for (let i = 0; i < result.length; i++) {
      result[i] ^= gfMul(divisor[i + 1], factor);
    }
  }
  return result;
}

const FORMAT_INFO_M_EXACT = [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0];

const ALIGNMENT_COORDS = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34]];

const QR_VERSIONS_M = [
  null,
  { v: 1, total: 26, data: 14, ecPerBlock: 10, g1Blocks: 1, g1Data: 14, g2Blocks: 0, g2Data: 0 },
  { v: 2, total: 44, data: 26, ecPerBlock: 16, g1Blocks: 1, g1Data: 26, g2Blocks: 0, g2Data: 0 },
  { v: 3, total: 70, data: 42, ecPerBlock: 26, g1Blocks: 1, g1Data: 42, g2Blocks: 0, g2Data: 0 },
  { v: 4, total: 100, data: 62, ecPerBlock: 18, g1Blocks: 2, g1Data: 31, g2Blocks: 0, g2Data: 0 },
  { v: 5, total: 134, data: 84, ecPerBlock: 24, g1Blocks: 2, g1Data: 42, g2Blocks: 0, g2Data: 0 },
  { v: 6, total: 172, data: 106, ecPerBlock: 16, g1Blocks: 4, g1Data: 27, g2Blocks: 0, g2Data: 0 },
];

export function generateQrMatrix(text) {
  const utf8 = new TextEncoder().encode(text);
  const len = utf8.length;

  let verInfo = null;
  for (let v = 1; v <= 6; v++) {
    const requiredDataBytes = len + (len > 0 ? 2 : 0);
    if (QR_VERSIONS_M[v].data >= requiredDataBytes) {
      verInfo = QR_VERSIONS_M[v];
      break;
    }
  }
  if (!verInfo) verInfo = QR_VERSIONS_M[6]; // Fallback to max supported version

  const version = verInfo.v;
  const size = version * 4 + 17;

  // 1. Bitstream encoding: Byte mode (0100)
  const bits = [];
  function pushBits(val, count) {
    for (let i = count - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  }

  pushBits(0b0100, 4); // Byte mode indicator
  pushBits(Math.min(len, 255), 8); // Character count indicator
  const actualLen = Math.min(len, verInfo.data - 2);
  for (let i = 0; i < actualLen; i++) {
    pushBits(utf8[i], 8);
  }

  // Terminator
  const totalDataBits = verInfo.data * 8;
  const termLen = Math.min(4, totalDataBits - bits.length);
  for (let i = 0; i < termLen; i++) bits.push(0);

  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  // Pad bytes 0xEC, 0x11
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < totalDataBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx++;
  }

  const dataBytes = new Uint8Array(verInfo.data);
  for (let i = 0; i < verInfo.data; i++) {
    let byteVal = 0;
    for (let b = 0; b < 8; b++) {
      byteVal = (byteVal << 1) | bits[i * 8 + b];
    }
    dataBytes[i] = byteVal;
  }

  // 2. Error correction
  const divisor = rsComputeDivisor(verInfo.ecPerBlock);
  const blocks = [];
  const ecBlocks = [];
  let byteOffset = 0;

  for (let b = 0; b < verInfo.g1Blocks; b++) {
    const blk = dataBytes.slice(byteOffset, byteOffset + verInfo.g1Data);
    blocks.push(blk);
    ecBlocks.push(rsComputeRemainder(blk, divisor));
    byteOffset += verInfo.g1Data;
  }
  for (let b = 0; b < verInfo.g2Blocks; b++) {
    const blk = dataBytes.slice(byteOffset, byteOffset + verInfo.g2Data);
    blocks.push(blk);
    ecBlocks.push(rsComputeRemainder(blk, divisor));
    byteOffset += verInfo.g2Data;
  }

  const finalCodewords = [];
  const maxDataLen = Math.max(verInfo.g1Data, verInfo.g2Data);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of blocks) {
      if (i < blk.length) finalCodewords.push(blk[i]);
    }
  }
  for (let i = 0; i < verInfo.ecPerBlock; i++) {
    for (const ec of ecBlocks) {
      finalCodewords.push(ec[i]);
    }
  }

  // 3. Matrix construction
  const matrix = Array.from({ length: size }, () => new Int8Array(size).fill(-1));

  function placeFinder(startX, startY) {
    for (let dy = 0; dy < 7; dy++) {
      for (let dx = 0; dx < 7; dx++) {
        const isBorder = dx === 0 || dx === 6 || dy === 0 || dy === 6;
        const isCenter = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
        matrix[startY + dy][startX + dx] = isBorder || isCenter ? 1 : 0;
      }
    }
    for (let dy = -1; dy <= 7; dy++) {
      for (let dx = -1; dx <= 7; dx++) {
        const x = startX + dx;
        const y = startY + dy;
        if (x >= 0 && x < size && y >= 0 && y < size && matrix[y][x] === -1) {
          matrix[y][x] = 0;
        }
      }
    }
  }

  placeFinder(0, 0);
  placeFinder(size - 7, 0);
  placeFinder(0, size - 7);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (matrix[6][i] === -1) matrix[6][i] = i % 2 === 0 ? 1 : 0;
    if (matrix[i][6] === -1) matrix[i][6] = i % 2 === 0 ? 1 : 0;
  }

  // Alignment patterns
  const coords = ALIGNMENT_COORDS[version];
  for (const y of coords) {
    for (const x of coords) {
      if (matrix[y][x] !== -1) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const isBorder = Math.abs(dx) === 2 || Math.abs(dy) === 2;
          const isCenter = dx === 0 && dy === 0;
          matrix[y + dy][x + dx] = isBorder || isCenter ? 1 : 0;
        }
      }
    }
  }

  // Dark module
  matrix[4 * version + 9][8] = 1;

  // Reserve format area
  for (let i = 0; i < 9; i++) {
    if (matrix[8][i] === -1) matrix[8][i] = 0;
    if (matrix[i][8] === -1) matrix[i][8] = 0;
    if (matrix[8][size - 1 - i] === -1) matrix[8][size - 1 - i] = 0;
    if (matrix[size - 1 - i][8] === -1) matrix[size - 1 - i][8] = 0;
  }

  // 4. Fill data bits with mask 0
  const finalBits = [];
  for (const byte of finalCodewords) {
    for (let b = 7; b >= 0; b--) {
      finalBits.push((byte >> b) & 1);
    }
  }

  const chosenMask = 0;
  const formatBits = FORMAT_INFO_M_EXACT[chosenMask];

  let bitIdx = 0;
  let upwards = true;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right--;
    const rows = upwards
      ? Array.from({ length: size }, (_, i) => size - 1 - i)
      : Array.from({ length: size }, (_, i) => i);

    for (const r of rows) {
      for (let c = right; c >= right - 1; c--) {
        if (matrix[r][c] === -1) {
          const bit = bitIdx < finalBits.length ? finalBits[bitIdx++] : 0;
          const maskVal = (r + c) % 2 === 0 ? 1 : 0;
          matrix[r][c] = bit ^ maskVal;
        }
      }
    }
    upwards = !upwards;
  }

  // Apply format info bits
  for (let i = 0; i < 15; i++) {
    const bit = (formatBits >> i) & 1;
    if (i < 6) matrix[8][i] = bit;
    else if (i === 6) matrix[8][7] = bit;
    else if (i === 7) matrix[8][8] = bit;
    else if (i === 8) matrix[7][8] = bit;
    else matrix[14 - i][8] = bit;

    if (i < 8) matrix[size - 1 - i][8] = bit;
    else matrix[8][size - 15 + i] = bit;
  }

  return matrix;
}

export function qrToSvg(matrix, { margin = 4, sizePx = 220 } = {}) {
  const n = matrix.length;
  const total = n + margin * 2;
  let path = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (matrix[y][x] === 1) {
        path += `M${x + margin},${y + margin}h1v1h-1z `;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" style="display:block;margin:0 auto;background:#fff;border-radius:12px;padding:8px;box-shadow:0 4px 12px rgba(0,0,0,0.15)">
    <rect width="${total}" height="${total}" fill="#ffffff"/>
    <path d="${path.trim()}" fill="#0f172a"/>
  </svg>`;
}

export function formatMissionWhatsAppText({
  fair = {},
  projects = [],
  team = [],
  workers = [],
  stays = [],
  trucks = [],
  contacts = [],
  mobileUrl = '',
}) {
  const lines = [];

  lines.push(`🚚 *FICHA DE MISSÃO*`);
  lines.push(`🎪 *Feira:* ${fair.name || 'Feira'}`);
  lines.push(`📍 *Local:* ${[fair.venue, fair.city, fair.country].filter(Boolean).join(', ')}`);

  const dates = [];
  if (fair.buildStart) dates.push(`Montagem: ${fair.buildStart.slice(0, 10)}`);
  if (fair.eventStart) dates.push(`Feira: ${fair.eventStart.slice(0, 10)}`);
  if (fair.dismantleStart) dates.push(`Desmontagem: ${fair.dismantleStart.slice(0, 10)}`);
  if (dates.length) lines.push(`📅 *Datas:* ${dates.join(' · ')}`);

  if (projects.length) {
    lines.push(``);
    lines.push(`🏗️ *STANDS A MONTAR (${projects.length}):*`);
    for (const p of projects) {
      const standInfo = [p.hall ? `Pav. ${p.hall}` : '', p.stand ? `Stand ${p.stand}` : '']
        .filter(Boolean)
        .join(' / ');
      lines.push(
        `• *${p.projectName || p.name}* ${standInfo ? `(${standInfo})` : ''} - Cliente: ${p.client || '—'}`,
      );
    }
  }

  if (trucks.length) {
    lines.push(``);
    lines.push(`🚛 *CAMIÕES & TRANSPORTE:*`);
    for (const t of trucks) {
      lines.push(
        `• ${t.brand || ''} ${t.model || ''} [${t.plate || 'Sem matrícula'}] - Motorista: ${t.driver || 'A definir'}`,
      );
    }
  }

  if (stays.length) {
    lines.push(``);
    lines.push(`🏨 *ALOJAMENTO:*`);
    for (const s of stays) {
      lines.push(
        `• *${s.hotel || 'Hotel'}* (${s.checkin?.slice?.(0, 10) || ''} a ${s.checkout?.slice?.(0, 10) || ''})`,
      );
      if (s.address) lines.push(`  Morada: ${s.address}`);
    }
  }

  if (contacts.length) {
    lines.push(``);
    lines.push(`📞 *CONTACTOS DE EMERGÊNCIA:*`);
    for (const c of contacts) {
      lines.push(`• ${c.name} (${c.role || 'Contacto'}): ${c.phone || c.email || '—'}`);
    }
  }

  if (mobileUrl) {
    lines.push(``);
    lines.push(`📱 *MODO TERRENO (Checklist & Horas):*`);
    lines.push(`${mobileUrl}`);
  }

  lines.push(``);
  lines.push(`_Stand Logistics — Gestão Operacional_`);

  return lines.join('\n');
}

export async function openMobileConnectModal(fid = '', ctx) {
  const { modal, api, toast, esc } = ctx;

  let netInfo = { local: `http://${window.location.host}`, lan: [], tailscale: [] };
  try {
    const res = await api('/network');
    if (res?.ok) netInfo = res;
  } catch {}

  const availableUrls = [
    ...(netInfo.lan || []),
    ...(netInfo.tailscale || []),
    netInfo.local || `http://${window.location.host}`,
  ].filter(Boolean);

  const initialBase = availableUrls[0] || `http://${window.location.host}`;
  const getFullUrl = (base) => `${base}/field.html${fid ? `?fairId=${encodeURIComponent(fid)}` : ''}`;

  let currentUrl = getFullUrl(initialBase);
  let currentSvg = qrToSvg(generateQrMatrix(currentUrl));

  const modalHtml = `
    <div class="modal-head">
      <div>
        <h3>📱 Conectar Telemóvel · Modo Terreno</h3>
        <small>Aponta a câmara do telemóvel ao QR Code para abrir no recinto da feira.</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>

    <div style="text-align:center;padding:12px 0 16px">
      <div id="qrCodeContainer" style="margin-bottom:16px">${currentSvg}</div>
      <p style="font-size:13px;color:#475569;margin:0 0 12px">
        O telemóvel deve estar ligado ao mesmo <b>Wi-Fi / Hotspot</b> ou à <b>VPN / Tailscale</b> da sede.
      </p>

      <div style="display:flex;gap:8px;align-items:center;margin-bottom:12px">
        <select id="qrNetworkSelect" style="flex:1;padding:8px 10px;border-radius:6px;border:1px solid #cbd5e1;font-size:13px">
          ${availableUrls
            .map(
              (u) => `<option value="${esc(u)}"
            ${u === initialBase ? 'selected' : ''}>${u.includes('100.') ? '🔒 Tailscale VPN' : '📶 Rede Local Wi-Fi'}: ${esc(u)}</option>`,
            )
            .join('')}
        </select>
        <button class="btn" id="qrCopyUrlBtn" title="Copiar link para a área de transferência">📋 Copiar Link</button>
      </div>

      <input id="qrUrlDisplay" readonly value="${esc(currentUrl)}"
        style="width:100%;font-size:12px;background:#f8fafc;border:1px solid #e2e8f0;padding:8px;border-radius:6px;box-sizing:border-box;color:#334155;text-align:center">
    </div>

    <div class="modal-actions full" style="display:flex;justify-content:space-between">
      <button type="button" class="btn primary" id="qrShareWhatsAppBtn" style="background:#16a34a;border-color:#16a34a">📲 Enviar por WhatsApp</button>
      <div>
        <button type="button" class="btn" id="qrTestBrowserBtn">Abrir no Navegador</button>
        <button type="button" class="btn" data-close>Fechar</button>
      </div>
    </div>
  `;

  modal(modalHtml);

  const sel = document.getElementById('qrNetworkSelect');
  const disp = document.getElementById('qrUrlDisplay');
  const container = document.getElementById('qrCodeContainer');
  const copyBtn = document.getElementById('qrCopyUrlBtn');
  const testBtn = document.getElementById('qrTestBrowserBtn');
  const waBtn = document.getElementById('qrShareWhatsAppBtn');

  if (sel) {
    sel.onchange = () => {
      currentUrl = getFullUrl(sel.value);
      if (disp) disp.value = currentUrl;
      try {
        currentSvg = qrToSvg(generateQrMatrix(currentUrl));
        if (container) container.innerHTML = currentSvg;
      } catch (err) {
        toast('Erro ao gerar QR Code');
      }
    };
  }

  if (copyBtn) {
    copyBtn.onclick = () => {
      navigator.clipboard?.writeText(currentUrl);
      toast('Link copiado para a área de transferência!');
    };
  }

  if (testBtn) {
    testBtn.onclick = () => {
      window.open(currentUrl, '_blank');
    };
  }

  if (waBtn) {
    waBtn.onclick = () => {
      const text = `🚚 *STAND LOGISTICS · MODO TERRENO*\n\nAcede à checklist de carga e registo do turno pelo telemóvel:\n${currentUrl}`;
      window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
    };
  }
}

export async function openMissionWhatsAppModal(fid, ctx) {
  const { modal, records, api, toast, esc } = ctx;

  const [fair, projects, team, workers, stays, trucks, contacts, netInfo] = await Promise.all([
    records('fair', { archived: 'all' }).then((items) => items.find((f) => String(f.id) === String(fid))),
    records('project', { fairId: fid, archived: 'all' }),
    records('fair_team', { fairId: fid, archived: 'all' }),
    records('worker', { archived: 'all' }),
    records('accommodation', { fairId: fid, archived: 'all' }),
    records('truck', { fairId: fid, archived: 'all' }),
    records('contact', { fairId: fid, archived: 'all' }),
    api('/network').catch(() => ({ lan: [] })),
  ]);

  if (!fair) return toast('Feira não encontrada');

  const lanBase = (netInfo.lan || [])[0] || (netInfo.tailscale || [])[0] || `http://${window.location.host}`;
  const mobileUrl = `${lanBase}/field.html?fairId=${encodeURIComponent(fid)}`;

  const messageText = formatMissionWhatsAppText({
    fair,
    projects,
    team,
    workers,
    stays,
    trucks,
    contacts,
    mobileUrl,
  });

  const modalHtml = `
    <div class="modal-head">
      <div>
        <h3>📲 Partilhar Ficha de Missão por WhatsApp</h3>
        <small>${esc(fair.name)} · Enviar briefing operacional completo para o grupo da equipa</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>

    <div style="padding:10px 0">
      <label style="font-size:12px;font-weight:700;color:#475569;display:block;margin-bottom:6px">Pré-visualização da Mensagem:</label>
      <textarea id="waMessageText" rows="12"
        style="width:100%;font-family:monospace;font-size:12px;padding:10px;border-radius:8px;border:1px solid #cbd5e1;box-sizing:border-box;background:#f8fafc;line-height:1.5"
        readonly>${esc(messageText)}</textarea>
    </div>

    <div class="modal-actions full" style="display:flex;justify-content:space-between;align-items:center">
      <button type="button" class="btn" id="waCopyBtn">📋 Copiar Mensagem</button>
      <div>
        <button type="button" class="btn primary" id="waSendBtn" style="background:#16a34a;border-color:#16a34a;font-weight:700">📲 Abrir no WhatsApp</button>
        <button type="button" class="btn" data-close>Fechar</button>
      </div>
    </div>
  `;

  modal(modalHtml);

  const copyBtn = document.getElementById('waCopyBtn');
  const sendBtn = document.getElementById('waSendBtn');
  const textEl = document.getElementById('waMessageText');

  if (copyBtn) {
    copyBtn.onclick = () => {
      navigator.clipboard?.writeText(textEl.value);
      toast('Mensagem copiada para a área de transferência!');
    };
  }

  if (sendBtn) {
    sendBtn.onclick = () => {
      window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(textEl.value)}`, '_blank');
    };
  }
}
