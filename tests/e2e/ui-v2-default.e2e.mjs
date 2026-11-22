import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const root = path.resolve(import.meta.dirname, '..', '..');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-e2e-uiv2-'));
const port = 44210 + Math.floor(Math.random() * 1000);
const base = `http://127.0.0.1:${port}`;

const child = spawn(process.execPath, ['app/server.mjs'], {
  cwd: root,
  env: {
    ...process.env,
    STAND_PORT: String(port),
    STAND_HOST: '127.0.0.1',
    STAND_DESKTOP: '1',
    STAND_CLASSIC_UI: '0',
    STAND_DATA_DIR: path.join(tmpDir, 'data'),
    STAND_BACKUP_DIR: path.join(tmpDir, 'backups'),
    STAND_LOGIN_FILE: path.join(tmpDir, 'PRIMEIRO-LOGIN.txt'),
    STAND_CONFIG_DIR: tmpDir,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${base}/api/health`);
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  assert.equal(ready, true, 'server should start');

  // Verify classic fallback and field mobile view are accessible
  const classicRes = await fetch(`${base}/classic.html`);
  assert.equal(classicRes.status, 200, '/classic.html should remain accessible');
  const fieldRes = await fetch(`${base}/field.html`);
  assert.equal(fieldRes.status, 200, '/field.html should remain accessible');

  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 800 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  // Root `/` loads new React + Tailwind v4 UI with desktop auto-login
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('aside button:has-text("Feiras")', { timeout: 10000 });

  // Create fair via Drawer
  await page.click('aside button:has-text("Feiras")');
  await page.waitForSelector('main button:has-text("Nova Feira")', { timeout: 5000 });
  await page.click('main button:has-text("Nova Feira")');
  await page.fill('input[name="name"]', 'Exporiva E2E 2026');
  await page.fill('input[name="city"]', 'Riva del Garda');
  await page.fill('input[name="country"]', 'Itália');
  await page.click('button:has-text("Criar Feira")');
  await page.waitForSelector('h1:has-text("Exporiva E2E 2026")', { timeout: 10000 });

  // Add project inside Fair Record Page
  await page.click('main button:has-text("Orçamentar")');
  await page.waitForSelector('main section button:has-text("Projeto")', { timeout: 5000 });
  await page.click('main section button:has-text("Projeto")');
  await page.fill('input[name="name"]', 'Stand E2E 40m²');
  await page.fill('input[name="client"]', 'Cliente E2E');
  await page.click('button:has-text("Adicionar Projeto")');
  await page.waitForSelector('text=Stand E2E 40m²', { timeout: 10000 });

  // Click-to-edit Project
  await page.click('text=Stand E2E 40m²');
  await page.fill('input[name="name"]', 'Stand E2E 60m²');
  await page.click('button:has-text("Guardar Alterações")');
  await page.waitForSelector('text=Stand E2E 60m²', { timeout: 10000 });

  // Freight Quote + 1-click Adjudicar + Capa Operacional
  await page.click('main button:has-text("Preparar")');
  await page.waitForSelector('main section button:has-text("Cotação")', { timeout: 5000 });
  await page.click('main section button:has-text("Cotação")');
  await page.fill('input[name="carrier"]', 'Transibérica E2E');
  await page.fill('input[name="exportPrice"]', '3200');
  await page.click('button:has-text("Guardar Cotação")');
  await page.waitForSelector('text=Transibérica E2E', { timeout: 10000 });
  page.once('dialog', (d) => d.accept());
  await page.click('main section button:has-text("Adjudicar")');
  await page.waitForSelector('text=Adjudicada', { timeout: 10000 });

  // Capa Operacional expand + WhatsApp Briefing Drawer
  await page.click('text=Capa Operacional');
  await page.waitForSelector('text=Formulários da Feira submetidos', { timeout: 5000 });
  await page.click('main button:has-text("WhatsApp")');
  await page.waitForSelector('text=Briefing WhatsApp da Feira', { timeout: 5000 });
  await page.keyboard.press('Escape');

  // Fase Montar: Presenças & Horas + Slot de Cais
  await page.click('main button:has-text("Montar")');
  await page.waitForSelector('text=Presenças & Mapa de Horas', { timeout: 5000 });
  await page.click('main button:has-text("Registar Horas")');
  await page.fill('input[name="workerName"]', 'Equipa Sub E2E');
  await page.click('aside button:has-text("Registar Horas")');
  await page.waitForSelector('text=Equipa Sub E2E', { timeout: 10000 });

  // Fase Fechar: Relatório de Fecho
  await page.click('main button:has-text("Fechar")');
  await page.waitForSelector('text=Encerramento & Pós-Feira', { timeout: 5000 });
  await page.fill('textarea[name="lessonsLearned"]', 'Montagem concluída 4h antes do prazo.');
  await page.click('button:has-text("Guardar Relatório de Fecho")');
  await page.waitForSelector('text=Relatório de fecho guardado.', { timeout: 10000 });

  // Kanban & Clone Fair (+1 ano)
  await page.click('aside button:has-text("Feiras")');
  await page.click('main button:has-text("Kanban")');
  await page.waitForSelector('text=feiras no quadro Kanban', { timeout: 5000 });
  await page.click('main button[title="Duplicar feira (+1 ano)"]');
  await page.waitForSelector('text=Duplicar Feira (Nova Edição)', { timeout: 5000 });
  await page.click('button:has-text("Duplicar e Abrir")');
  await page.waitForSelector('h1:has-text("Exporiva E2E 2027")', { timeout: 10000 });

  // Navigate all top-level native pages
  for (const label of [
    'Alertas',
    'Projetos',
    'Dinheiro',
    'Fornecedores',
    'Planeamento',
    'Equipa',
    'Viagens',
    'Transportes',
    'Documentação',
  ]) {
    await page.click(`aside button:has-text("${label}")`);
    await page.waitForTimeout(150);
  }

  // Dinheiro: Comparativo por Feira
  await page.click('aside button:has-text("Dinheiro")');
  await page.waitForSelector('main button:has-text("Comparativo por Feira")', { timeout: 5000 });
  await page.click('main button:has-text("Comparativo por Feira")');
  await page.waitForSelector('text=Exporiva E2E 2026', { timeout: 5000 });

  // Análises: 3 separadores (Resumo Executivo, Rentabilidade & Fornecedores, Equipa & Operação)
  await page.click('aside button:has-text("Análises")');
  await page.waitForSelector('text=Evolução Mensal', { timeout: 5000 });
  await page.click('main button:has-text("Rentabilidade & Fornecedores")');
  await page.waitForSelector('text=Rentabilidade & Custo por m² por Feira', { timeout: 5000 });
  await page.click('main button:has-text("Equipa, Horas & Operação")');
  await page.waitForSelector('text=Mapa de Carga Mensal', { timeout: 5000 });

  // Command Palette Ctrl+K
  await page.keyboard.press('Control+k');
  await page.waitForSelector('input[placeholder*="Ir para"]', { timeout: 5000 });
  await page.keyboard.press('Escape');

  // Bloco de Notas + QR Code Telemóvel
  await page.click('button[title="Bloco de Notas"]');
  await page.waitForSelector('text=Bloco de Notas', { timeout: 5000 });
  await page.fill('textarea[placeholder*="Escreve uma nota"]', 'Confirmar chaves do armazém');
  await page.click('button:has-text("Guardar Nota")');
  await page.waitForSelector('text=Confirmar chaves do armazém', { timeout: 10000 });
  await page.keyboard.press('Escape');

  await page.click('button[title="QR Code Telemóvel"]');
  await page.waitForSelector('svg.qrs-code', { timeout: 5000 });
  await page.keyboard.press('Escape');

  // Settings & Backup
  await page.click('button[title="Definições"]');
  await page.waitForSelector('text=Cópias de Segurança', { timeout: 10000 });
  await page.click('button:has-text("Criar Backup Agora")');
  await page.waitForSelector('text=Backup criado e verificado com sucesso.', { timeout: 15000 });

  assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  await browser.close();
  console.log('PASS ui-v2-default.e2e.mjs');
} finally {
  child.kill();
  await new Promise((r) => setTimeout(r, 300));
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
