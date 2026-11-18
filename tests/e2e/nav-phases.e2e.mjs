// v0.59 (menu): o menu lateral segue as fases (Orçamentar, Preparar, Acompanhar & fechar, Sistema),
// "Dinheiro" substitui Financeiro e Compras, e os favoritos antigos abrem Dinheiro.
import { e2e, assert, goPage } from './helpers/session.mjs';

const ORDER = [
  'today',
  'fairs',
  'alerts',
  'projects',
  'money',
  'suppliers',
  'planning',
  'team',
  'capacity',
  'travel',
  'fleet',
  'documents',
  'communications',
  'activity',
  'reports',
  'archive',
  'data',
  'settings',
];
const LABELS = ['Orçamentar', 'Preparar', 'Acompanhar & fechar', 'Sistema'];

await e2e('Menu lateral pelas fases', async ({ open }) => {
  const { page, consoleErrors } = await open({ width: 1366, height: 768 });

  const pages = await page.locator('#nav [data-page]').evaluateAll((els) => els.map((e) => e.dataset.page));
  assert(pages.join() === ORDER.join(), `Ordem do menu: ${pages.join()}`);
  const labels = await page.locator('#nav .nav-label').allTextContents();
  assert(labels.map((l) => l.trim()).join('|') === LABELS.join('|'), `Rótulos: ${labels.join('|')}`);
  const firstLabelAt = await page.locator('#nav').evaluate((nav) => {
    const kids = [...nav.children];
    return kids.findIndex((k) => k.classList.contains('nav-label'));
  });
  assert(firstLabelAt === 3, `Os 3 primeiros botões vêm antes do primeiro rótulo: ${firstLabelAt}`);
  for (const gone of ['finance', 'procurement']) {
    assert((await page.locator(`#nav [data-page="${gone}"]`).count()) === 0, `Ainda há ${gone} no menu`);
  }
  assert(
    (await page.locator('#nav [data-page="alerts"] #automationNavBadge').count()) === 1,
    'O crachá dos alertas saiu do botão Alertas',
  );

  // Recolher e expandir.
  const collapsed = () => page.evaluate(() => document.body.classList.contains('nav-collapsed'));
  const before = await collapsed();
  await page.locator('#navCollapse').click();
  assert((await collapsed()) !== before, 'O menu não mudou ao clicar em recolher');
  await page.locator('#navCollapse').click();
  assert((await collapsed()) === before, 'O menu não voltou ao estado inicial');

  // Favoritos antigos (finance + procurement) viram uma só entrada Dinheiro.
  await page.evaluate(() =>
    localStorage.setItem('slLiteFavoritePages', JSON.stringify(['finance', 'procurement'])),
  );
  await page.reload();
  await page.locator('#nav').waitFor({ state: 'visible' });
  await page.locator('#globalSearch').click();
  await page.locator('#globalQ').waitFor();
  const favs = page.locator('#globalShortcuts [data-search-page]', { hasText: 'Dinheiro' });
  assert((await favs.count()) === 1, `Entradas "Dinheiro" nos favoritos: ${await favs.count()}`);
  await favs.first().click();
  await page.locator('#moneyTabHost > *').first().waitFor();
  assert((await page.locator('#pageTitle').innerText()).includes('Dinheiro'), 'Favorito não abriu Dinheiro');
  assert((await page.locator('#favoritePage').innerText()).trim() === '★', 'Dinheiro sem ★ nos favoritos');
  await goPage(page, 'today');
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
