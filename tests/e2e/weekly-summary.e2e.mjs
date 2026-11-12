// Fluxo 8: resumo semanal — a pré-visualização inclui a feira próxima e o que lhe falta (só API).
import { e2e, assert } from './helpers/session.mjs';
import { createFair, isoInDays } from './helpers/fixtures.mjs';

await e2e('Resumo semanal: pré-visualização', async ({ api }) => {
  const fair = await createFair(api, {
    name: 'Feira Conceição Resumo',
    eventStart: isoInDays(20),
    eventEnd: isoInDays(23),
  });
  const preview = await api.call('/automations/weekly-preview');
  assert(preview.ok === true, `Resposta: ${JSON.stringify(preview).slice(0, 200)}`);
  assert(preview.fairs >= 1, `Feiras no resumo: ${preview.fairs}`);
  assert(preview.text.includes(fair.name), 'A feira não aparece no resumo');
  const block = preview.text.slice(preview.text.indexOf(fair.name));
  assert(/Falta: \S/.test(block), `Sem linha "Falta:" para a feira sem equipa:\n${block.slice(0, 400)}`);
});
