// Fotografia dos indicadores antigos (Mapa de Controlo, Preparação, Hoje, resumo semanal) em 4 cenários.
// Corre-se uma vez, com o código anterior ao painel "O que falta", e grava tests/fixtures/legacy-indicators.json.
//   node tools/capture-legacy-indicators.mjs
import fs from 'node:fs';
import path from 'node:path';
import { startServer } from '../tests/e2e/helpers/server.mjs';
import { apiClient, openApp, goPage } from '../tests/e2e/helpers/session.mjs';
import { seedDemoFair } from '../tests/e2e/helpers/demo-fair.mjs';
import { createFair, isoInDays } from '../tests/e2e/helpers/fixtures.mjs';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'tests', 'fixtures', 'legacy-indicators.json');

export async function seedScenarios(api) {
  const onlyName = await createFair(api, { name: 'Cenário só nome', eventStart: '', eventEnd: '' });
  const demo = await seedDemoFair(api);
  const over = await seedDemoFair(api);
  await api
    .call('/records/fair/' + over.fairId, { method: 'PATCH', json: { name: 'Cenário ultrapassado' } })
    .catch(() => {});
  await api.call('/records/budget', {
    method: 'POST',
    json: { fairId: over.fairId, amount: 1000, category: 'Camiões' },
  });
  const ended = await createFair(api, {
    name: 'Cenário terminada',
    eventStart: isoInDays(-10),
    eventEnd: isoInDays(-7),
  });
  return {
    'só nome': onlyName.id,
    demonstração: demo.fairId,
    'bilhetes por confirmar + orçamento ultrapassado': over.fairId,
    'terminada sem relatório': ended.id,
  };
}

async function main() {
  const server = await startServer({ name: 'capture-legacy' });
  try {
    const api = await apiClient(server);
    const scenarios = await seedScenarios(api);
    const center = await api.call('/operations/command-center');
    const weekly = await api.call('/automations/weekly-preview');
    const { page, close } = await openApp(server);
    const result = [];
    for (const [cenario, fairId] of Object.entries(scenarios)) {
      await goPage(page, 'fairs');
      await page.locator(`#view [data-open-fair="${fairId}"]`).click();
      await page.locator('#fairSecControl').waitFor();
      const mapa = await page.locator('#fairSecControl .cm-sq').evaluateAll((els) =>
        els.map((e) => ({
          area: e.querySelector('span').innerText.trim(),
          estado: ['ok', 'warn', 'bad'].find((c) => e.classList.contains(c)),
          texto: e.querySelector('b').innerText.trim(),
        })),
      );
      const row = center.fairs.find((f) => String(f.fairId) === String(fairId)) || {};
      const fair = (await api.call(`/records/fair/${fairId}`)).item || {};
      const block =
        fair.name && weekly.text.includes(fair.name) ? weekly.text.slice(weekly.text.indexOf(fair.name)) : '';
      const falta = (block.match(/Falta: ([^\n]*)/) || [, ''])[1].split('; ').filter(Boolean);
      result.push({
        cenario,
        preparacao: row.score ?? null,
        mapa,
        hoje: { readiness: row.readiness, score: row.score },
        falta,
      });
    }
    await close();
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
    console.log(`Gravado ${out} (${result.length} cenários)`);
  } finally {
    await server.stop();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) await main();
