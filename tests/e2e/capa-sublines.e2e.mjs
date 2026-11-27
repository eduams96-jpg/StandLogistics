// Capa da Feira: sublinhas com as mesmas colunas da linha mãe (recuadas) e botão de link junto à data limite.
import { e2e, goPage, assert, showFairTab } from './helpers/session.mjs';
import { createFair } from './helpers/fixtures.mjs';

e2e('Capa: sublinhas recuadas e link na linha', async ({ api, open }) => {
  const fair = await createFair(api);
  const mk = (json) =>
    api.call('/records/task', { method: 'POST', json: { fairId: fair.id, group: 'Vários', ...json } });
  // Sublinha antiga (só texto/feito) e uma nova com todos os campos.
  await mk({
    title: 'Tarefa com sublinhas',
    state: 'Por fazer',
    handledBy: 'Nós',
    due: '2030-01-10',
    subItems: [
      { text: 'Stand A12', done: true },
      { text: 'Stand B7', done: false, handledBy: 'Cliente', state: 'Em curso', due: '2030-01-05' },
    ],
  });
  await mk({ title: 'Tarefa com link', state: 'Por fazer', link: 'www.exemplo.pt/feira' });

  const { page, consoleErrors } = await open();
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fair.id}"]`).click();
  await page.locator('.fair-page .fair-tabs').waitFor();
  await showFairTab(page, 'preparar');
  await page.locator('#fairCapaBtn').click();
  const item = page.locator('.qi-capa-item', { has: page.locator('input[value="Tarefa com sublinhas"]') });
  await item.waitFor();

  const fieldsOf = (row) =>
    row.locator('[data-capa-field]').evaluateAll((els) => els.map((e) => e.dataset.capaField));
  const mother = item.locator(':scope > .qi-capa-row');
  const subs = item.locator('.qi-capa-row.is-sub');
  assert((await subs.count()) === 2, `Sublinhas: ${await subs.count()}`);
  const motherFields = await fieldsOf(mother);
  for (const f of ['label', 'handledBy', 'state', 'due'])
    for (let i = 0; i < 2; i++)
      assert((await fieldsOf(subs.nth(i))).includes(f), `Sublinha ${i} sem campo ${f}`);
  assert(motherFields.includes('label') && motherFields.includes('due'), 'Mãe sem campos');
  const pad = (row) =>
    row.locator('.qcp-label-cell').evaluate((e) => parseFloat(getComputedStyle(e).paddingLeft));
  const pm = await pad(mother);
  // Espera que o painel (animado) estabilize: duas leituras consecutivas por frame iguais.
  await item.evaluate(
    (el) =>
      new Promise((resolve) => {
        const read = () => {
          const d = el.querySelector(':scope > .qi-capa-row [data-capa-field="due"]');
          return `${el.getBoundingClientRect().left}|${d.getBoundingClientRect().left}`;
        };
        let prev = read();
        let same = 0;
        const tick = () => {
          const cur = read();
          same = cur === prev ? same + 1 : 0;
          prev = cur;
          if (same >= 5) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  // Mãe e sublinhas medidas no mesmo instante, relativas ao contentor do item.
  const dueOffsets = await item.evaluate((el) => {
    const base = el.getBoundingClientRect().left;
    const x = (row) => row.querySelector('[data-capa-field="due"]').getBoundingClientRect().left - base;
    return {
      mother: x(el.querySelector(':scope > .qi-capa-row')),
      subs: [...el.querySelectorAll('.qi-capa-row.is-sub')].map(x),
    };
  });
  for (let i = 0; i < 2; i++) {
    const ps = await pad(subs.nth(i));
    assert(ps >= pm + 20, `Recuo da descrição da sublinha ${i}: ${ps} vs ${pm}`);
    const xs = dueOffsets.subs[i];
    const xm = dueOffsets.mother;
    assert(Math.abs(xs - xm) <= 2, `Data limite da sublinha ${i} desalinhada: ${xs} vs ${xm}`);
  }
  // Valores: antiga abre com campos vazios e estado derivado de done; nova mantém os seus.
  const val = (row, f) => row.locator(`[data-capa-field="${f}"]`).inputValue();
  assert((await val(subs.nth(0), 'state')) === 'Concluído', 'Sublinha antiga feita deve abrir Concluído');
  assert(
    (await val(subs.nth(0), 'handledBy')) === '' && (await val(subs.nth(0), 'due')) === '',
    'Antiga com campos vazios',
  );
  assert(
    (await val(subs.nth(1), 'handledBy')) === 'Cliente' && (await val(subs.nth(1), 'state')) === 'Em curso',
    'Nova',
  );

  // Botão de link junto da data limite; sem link → esbatido; clicar pede o link.
  const btn = mother.locator('[data-capa-link-btn]');
  assert(await btn.evaluate((b) => b.classList.contains('is-empty')), 'Sem link devia ter is-empty');
  const nextToDue = await btn.evaluate(
    (b) =>
      b.previousElementSibling?.matches('[data-capa-field="due"]') ||
      b.parentElement.querySelector('[data-capa-field="due"]') !== null,
  );
  assert(nextToDue, 'Botão de link fora da célula da data limite');
  assert((await item.locator('[data-capa-more]').count()) === 0, 'O painel ⋯ devia ter desaparecido');
  await btn.click();
  await page.locator('.ask-dialog input').fill('exemplo.pt/ref');
  await page.locator('.ask-dialog button[type="submit"]').click();
  assert(
    !(await btn.evaluate((b) => b.classList.contains('is-empty'))),
    'Depois de colar, deixa de estar vazio',
  );
  // Gravar e confirmar persistência (link normalizado + subItems com os novos campos).
  await page.locator('#qiCapaSaveBtn').click();
  await page.locator('#qiCapaSaveBtn:not(.primary)').waitFor();
  const tasks = (await api.call('/records/task')).items;
  const t = tasks.find((x) => x.title === 'Tarefa com sublinhas');
  assert(t.link === 'https://exemplo.pt/ref', `Link gravado: ${t.link}`);
  assert(t.subItems.length === 2, 'Sublinhas gravadas');
  const s0 = t.subItems[0],
    s1 = t.subItems[1];
  assert(s0.state === 'Concluído' && s0.done === true && s0.handledBy === '', `Sub 0: ${JSON.stringify(s0)}`);
  assert(
    s1.state === 'Em curso' && s1.done === false && s1.handledBy === 'Cliente' && s1.due === '2030-01-05',
    `Sub 1: ${JSON.stringify(s1)}`,
  );

  // Com link: clicar abre (window.open interceptado).
  await page.evaluate(() => {
    window.__opened = [];
    window.open = (u) => (window.__opened.push(u), null);
  });
  await item.locator('[data-capa-link-btn]').click();
  assert(
    (await page.evaluate(() => window.__opened[0])) === 'https://exemplo.pt/ref',
    'openLink não chamado',
  );
  const other = page.locator('.qi-capa-item', { has: page.locator('input[value="Tarefa com link"]') });
  assert(
    !(await other.locator('[data-capa-link-btn]').evaluate((b) => b.classList.contains('is-empty'))),
    'Link existente marcado vazio',
  );
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
