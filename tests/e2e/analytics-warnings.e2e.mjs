// v0.93 (1.8): em Análises, o cartão "Sinais de Inteligência Operacional" passa a "Avisos para as próximas feiras",
// com uma frase que diz o que é; sem avisos mostra "Sem avisos" numa linha, sem grelha vazia.
import { e2e, assert, goPage } from './helpers/session.mjs';

await e2e('Análises — Avisos para as próximas feiras', async ({ open }) => {
  const { page, consoleErrors } = await open();
  await goPage(page, 'reports');
  await page.getByText('Previsões Indicativas', { exact: false }).first().waitFor();
  const text = await page.locator('main, #app, body').first().innerText();
  assert(!text.includes('Sinais de Inteligência Operacional'), 'O título antigo ainda aparece');
  const card = page.locator('section.an-card', { hasText: 'Avisos para as próximas feiras' });
  assert((await card.count()) === 1, 'Falta o cartão «Avisos para as próximas feiras»');
  const desc =
    'Riscos das próximas feiras: orçamento ultrapassado, documentos a caducar, pessoas sem voo ou quarto.';
  assert((await card.innerText()).includes(desc), 'Falta a descrição do cartão');
  assert((await card.getByText('Sem avisos').count()) === 1, 'Falta «Sem avisos»');
  assert((await card.locator('.an-insights-grid').count()) === 0, 'Não devia haver grelha vazia');
  assert(consoleErrors.length === 0, `Erros na consola: ${consoleErrors.join(' | ')}`);
});
