'use strict';
const fs = require('node:fs');
const path = require('node:path');

const CSP =
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; font-src data:">';
const withTimeout = (promise, ms, label) => {
  let t;
  const timeout = new Promise((_, reject) => {
    t = setTimeout(() => reject(new Error(label)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(t));
};

// HTML -> PDF vetorial (A4 horizontal, com fundos) numa janela oculta e isolada (sem JS, sem rede, sem navegação).
async function renderHtmlToPdf(html, { BrowserWindow, tempRoot, timeoutMs = 30000 }) {
  const safeHtml = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + CSP) : CSP + html;
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      javascript: false,
      partition: 'pdf-export',
    },
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  let tmpDir = '';
  try {
    tmpDir = fs.mkdtempSync(path.join(tempRoot, 'stand-logistics-pdf-'));
    const file = path.join(tmpDir, 'mapa.html');
    fs.writeFileSync(file, safeHtml, 'utf8');
    await withTimeout(win.loadFile(file), timeoutMs, 'pdf_load_timeout');
    return await withTimeout(
      win.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        landscape: true,
        preferCSSPageSize: true,
      }),
      timeoutMs,
      'pdf_render_timeout',
    );
  } finally {
    if (!win.isDestroyed()) win.destroy();
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
module.exports = { renderHtmlToPdf };
