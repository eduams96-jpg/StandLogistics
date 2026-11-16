// Painel "O que falta" no topo da ficha da Feira: mesmos números do modelo, "→" abre o sítio certo,
// "Ver tudo" mostra as 10 áreas, e feira sem datas pede as datas primeiro.
import { e2e, goPage, assert, showFairTab } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';
import { createFair } from './helpers/fixtures.mjs';
import { fairStatus } from '../../public/modules/fair-status/index.js';
import { localDay } from '../../public/modules/fair-status/text.js';

const today = localDay();

async function openFair(page, fairId) {
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fairId}"]`).click();
  await page.locator('#fairStatusPanel').waitFor();
  await showFairTab(page, 'tudo');
}

await e2e('Painel "O que falta" na ficha', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const status = fairStatus(await api.call(`/fairs/${fairId}/workspace`), { today });
  const { page, consoleErrors } = await open();
  page.on('dialog', (d) => d.dismiss());
  await openFair(page, fairId);
  const panel = page.locator('#fairStatusPanel');

  // (a) Mesmo semáforo, áreas e preparação que o modelo.
  const head = await panel.locator('[data-status-head]').innerText();
  assert(head.includes(status.semaforo.label), `Semáforo no painel: ${head}`);
  assert(head.includes(`${status.semaforo.ok}/10 áreas em dia`), `Áreas no painel: ${head}`);
  assert(head.includes(`Preparação ${status.preparacao.pct}%`), `Preparação no painel: ${head}`);
  const shown = await panel.locator('.fs-top [data-status-go]').count();
  assert(shown === Math.min(5, status.pendencias.length), `Pendências à vista: ${shown}`);
  // O Mapa de Controlo antigo e a caixa de preparação antiga já não existem.
  assert(
    (await page.locator('#fairSecControl').count()) === 0,
    'O Mapa de Controlo antigo ainda está na ficha',
  );

  // (b) "→" de uma pendência de transportes abre o Comparador de Cotações.
  const idx = status.pendencias.findIndex((p) => p.area === 'transportes');
  assert(idx >= 0, 'Cenário sem pendência de transportes');
  await panel.locator('[data-status-all]').click();
  await panel.locator(`.fs-all [data-status-go="${idx}"]`).click();
  await page.locator('#addQuoteBtn').waitFor();
  await page.locator('#modal [data-close]').first().click();

  // (c) Pendência da Capa: a ação abre mesmo que o botão esteja escondido.
  const capa = status.pendencias.findIndex((p) => p.area === 'capa');
  await panel.locator(`.fs-all [data-status-go="${capa}"]`).click();
  await page.locator('#modal').waitFor();
  await page.locator('#modal [data-close]').first().click();

  // (d) "Ver tudo": grelha das 10 áreas com o estado do modelo.
  const squares = await panel
    .locator('[data-status-area]')
    .evaluateAll((els) =>
      els.map((e) => [e.dataset.statusArea, ['ok', 'warn', 'bad'].find((c) => e.classList.contains(c))]),
    );
  assert(squares.length === 10, `Quadrados: ${squares.length}`);
  for (const [area, estado] of squares) {
    assert(
      status.areas[area].estado === estado,
      `${area}: painel ${estado}, modelo ${status.areas[area].estado}`,
    );
  }
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Painel: feira sem datas', async ({ api, open }) => {
  const fair = await createFair(api, { name: 'Feira Sem Datas', eventStart: '', eventEnd: '' });
  const { page } = await open();
  await openFair(page, fair.id);
  const first = page.locator('#fairStatusPanel .fs-top li').first();
  const text = await first.innerText();
  assert(text.includes('Define as datas da feira'), `Primeira pendência: ${text}`);
  await first.locator('[data-status-go]').click();
  await page.locator('#fairForm').waitFor();
});
