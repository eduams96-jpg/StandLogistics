// v0.61: acessibilidade básica: separadores da ficha, foco nas janelas, Esc só no topo, rótulos em botões de ícone.
import { e2e, goPage, assert, showFairTab, openFromStatusPanel } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';

async function openFair(page, fairId, tab = 'tudo') {
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fairId}"]`).click();
  await page.locator('#fairStatusPanel').waitFor();
  await showFairTab(page, tab);
}

const selectedTab = (page) =>
  page.evaluate(() => document.querySelector('.fair-tabs [aria-selected="true"]')?.dataset.fairTab);
const focusedTab = (page) => page.evaluate(() => document.activeElement?.dataset?.fairTab || '');
const insideModal = (page) => page.evaluate(() => !!document.activeElement?.closest('#modal'));

await e2e('A11y: separadores da ficha', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const { page, consoleErrors } = await open({ width: 1366, height: 768 });
  await openFair(page, fairId, 'preparar');
  const info = await page.evaluate(() => {
    const list = document.querySelector('.fair-tabs');
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const sel = tabs.find((t) => t.getAttribute('aria-selected') === 'true');
    const panel = document.getElementById(sel?.getAttribute('aria-controls') || '');
    return {
      role: list.getAttribute('role'),
      label: list.getAttribute('aria-label'),
      n: tabs.length,
      selected: tabs.filter((t) => t.getAttribute('aria-selected') === 'true').length,
      tabbable: tabs.filter((t) => t.tabIndex === 0).length,
      controlsOk: tabs.every((t) => {
        const p = document.getElementById(t.getAttribute('aria-controls') || '');
        return p && p.getAttribute('role') === 'tabpanel';
      }),
      panelLabelled: !!sel && !!sel.id && panel?.getAttribute('aria-labelledby') === sel.id,
    };
  });
  assert(info.role === 'tablist' && info.label, `tablist em falta: ${JSON.stringify(info)}`);
  assert(info.n === 7 && info.selected === 1 && info.tabbable === 1, `Separadores: ${JSON.stringify(info)}`);
  assert(info.controlsOk, 'aria-controls não aponta para um tabpanel');
  assert(info.panelLabelled, 'O tabpanel não está ligado (aria-labelledby) ao separador ativo');

  await page.locator('.fair-tabs [aria-selected="true"]').focus();
  await page.keyboard.press('ArrowRight');
  assert((await selectedTab(page)) === 'montar' && (await focusedTab(page)) === 'montar', 'ArrowRight');
  await page.keyboard.press('ArrowLeft');
  assert((await selectedTab(page)) === 'preparar' && (await focusedTab(page)) === 'preparar', 'ArrowLeft');
  await page.keyboard.press('End');
  assert((await selectedTab(page)) === 'tudo' && (await focusedTab(page)) === 'tudo', 'End');
  await page.keyboard.press('Home');
  assert((await selectedTab(page)) === 'orcamentar' && (await focusedTab(page)) === 'orcamentar', 'Home');
  await page.keyboard.press('ArrowLeft');
  assert((await selectedTab(page)) === 'tudo', 'ArrowLeft a partir do primeiro não volta ao último');
  const sel = await page.evaluate(
    () => document.querySelectorAll('.fair-tabs [aria-selected="true"]').length,
  );
  assert(sel === 1, `aria-selected=true: ${sel}`);
  const panelLabel = await page.evaluate(() =>
    document.getElementById('fairTabPanel')?.getAttribute('aria-labelledby'),
  );
  assert(panelLabel === 'fairTab-tudo', `Depois de mudar, o tabpanel aponta para ${panelLabel}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('A11y: janelas (foco, Tab preso, Esc no topo)', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const { page, consoleErrors } = await open({ width: 1366, height: 768 });
  await openFair(page, fairId);

  // Foco preso e devolvido ao botão de origem, sem a ficha subir.
  const opener = page.locator('#fairAddTruck');
  await opener.focus();
  await page.evaluate(() => window.scrollTo(0, 600));
  const y0 = await page.evaluate(() => window.scrollY);
  assert(y0 > 100, `A ficha não tem scroll para o teste: ${y0}`);
  await opener.press('Enter');
  await page.locator('#modal.side').waitFor();
  await page.waitForTimeout(350);
  assert(await insideModal(page), 'O foco não foi para a janela ao abrir');
  const dlg = await page.evaluate(() => {
    const d = document.querySelector('#modal [role="dialog"]');
    const t = document.getElementById(d.getAttribute('aria-labelledby') || '');
    return { modal: d.getAttribute('aria-modal'), title: t?.textContent || '' };
  });
  assert(dlg.modal === 'true' && dlg.title, `Diálogo sem aria-labelledby: ${JSON.stringify(dlg)}`);
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    assert(await insideModal(page), `Tab escapou da janela ao fim de ${i + 1} passos`);
  }
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Shift+Tab');
    assert(await insideModal(page), `Shift+Tab escapou da janela ao fim de ${i + 1} passos`);
  }
  // Shift+Tab com o foco na própria caixa vai para o último focável, sem sair da janela.
  await page.evaluate(() => {
    const box = document.getElementById('modalContainer');
    box.tabIndex = -1;
    box.focus();
  });
  await page.keyboard.press('Shift+Tab');
  assert(
    await page.evaluate(() => {
      const a = document.activeElement;
      return !!a?.closest('#modal') && a.id !== 'modalContainer';
    }),
    'Shift+Tab com o foco na caixa saiu da janela',
  );
  // Painel lateral: a ficha atrás continua utilizável; Tab fora do painel não rouba o foco.
  await page.locator('#fairEdit').focus();
  await page.keyboard.press('Tab');
  assert(!(await insideModal(page)), 'O Tab roubou o foco da ficha para o painel lateral');
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'detached' });
  const back = await page.evaluate(() => ({ id: document.activeElement?.id, y: window.scrollY }));
  assert(back.id === 'fairAddTruck', `O foco não voltou ao botão de origem: ${back.id}`);
  assert(Math.abs(back.y - y0) <= 2, `A ficha subiu ao fechar: ${y0} -> ${back.y}`);

  // Duas janelas empilhadas: Esc fecha só a de cima.
  await page.locator('#fairTransportPanelBtn').click();
  await page.locator('#addQuoteBtn').waitFor();
  await page.locator('#addQuoteBtn').click();
  await page.locator('[data-side-back]').waitFor();
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  await page.locator('#addQuoteBtn').waitFor();
  assert((await page.locator('#modal').count()) === 1, 'Esc fechou as duas janelas empilhadas');
  assert(await insideModal(page), 'Depois de voltar à janela de baixo o foco saiu da janela');
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'detached' });

  // Sem handlers duplicados: depois de várias aberturas/fechos, um Esc fecha uma janela só.
  for (let i = 0; i < 3; i++) {
    await page.locator('#fairAddTruck').click();
    await page.locator('#modal.side').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('#modal').waitFor({ state: 'detached' });
  }
  await page.locator('#fairTransportPanelBtn').click();
  await page.locator('#addQuoteBtn').waitFor();
  await page.locator('#addQuoteBtn').click();
  await page.locator('[data-side-back]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#addQuoteBtn').waitFor();
  assert((await page.locator('#modal').count()) === 1, 'Após 3 ciclos, um Esc fechou mais do que uma janela');
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'detached' });

  // Pendência aberta pelo "→" (a ficha é redesenhada ao fechar o Transporte): fica no mesmo sítio e o foco volta ao "→".
  await openFromStatusPanel(page, 'sem matrícula');
  await page.locator('#addQuoteBtn').waitFor();
  // fim do scroll suave até à secção: duas leituras iguais seguidas
  let yOpen = -1;
  for (let i = 0, same = 0; i < 60 && same < 2; i++) {
    await page.waitForTimeout(100);
    const y = await page.evaluate(() => window.scrollY);
    same = y === yOpen ? same + 1 : 0;
    yOpen = y;
  }
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'detached' });
  await page.waitForTimeout(600);
  const after = await page.evaluate(() => ({
    y: window.scrollY,
    go: document.activeElement?.hasAttribute('data-status-go'),
  }));
  assert(Math.abs(after.y - yOpen) <= 2, `A ficha subiu ao fechar o Transporte: ${yOpen} -> ${after.y}`);
  assert(after.go, 'O foco não voltou ao "→" da pendência');
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('A11y: janela centrada e pergunta', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const { page } = await open({ width: 1366, height: 768 });
  await page.evaluate(() => localStorage.setItem('slLitePanelMode', 'janela'));
  await openFair(page, fairId);
  const opener = page.locator('#fairAddTruck');
  await opener.focus();
  await opener.press('Enter');
  await page.locator('#modal').waitFor();
  await page.waitForFunction(() => !!document.activeElement?.closest('#modal'), null, { timeout: 2000 });
  assert(await insideModal(page), 'Janela centrada: o foco não foi para a janela');
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    assert(await insideModal(page), 'Janela centrada: Tab escapou');
  }
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'detached' });
  assert(
    (await page.evaluate(() => document.activeElement?.id)) === 'fairAddTruck',
    'Janela centrada: o foco não voltou ao botão',
  );
  // Pergunta de texto (substitui prompt()): foco preso, rotulada e devolve o foco.
  await page.evaluate(async () => {
    const m = await import('/modules/ask-dialog.js');
    window.__ask = m.askText('Nome?', 'x');
  });
  await page.locator('.ask-dialog').waitFor();
  const labelled = await page.evaluate(() => {
    const d = document.querySelector('.ask-dialog');
    return (
      !!d.getAttribute('aria-labelledby') && !!document.getElementById(d.getAttribute('aria-labelledby'))
    );
  });
  assert(labelled, 'A pergunta não tem aria-labelledby');
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    assert(
      await page.evaluate(() => !!document.activeElement?.closest('.ask-dialog')),
      'Tab escapou da pergunta',
    );
  }
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Tab');
  assert(
    await page.evaluate(() => !!document.activeElement?.closest('.ask-dialog')),
    'Tab com o foco fora da pergunta não voltou a ela',
  );
  await page.keyboard.press('Escape');
  await page.locator('.ask-dialog').waitFor({ state: 'detached' });
  assert(
    (await page.evaluate(() => document.activeElement?.id)) === 'fairAddTruck',
    'A pergunta não devolveu o foco ao elemento de origem',
  );
  assert((await page.evaluate(() => window.__ask)) === null, 'Esc na pergunta não devolve null');
});

await e2e('A11y: botões só com ícone têm aria-label', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const { page } = await open({ width: 1366, height: 768 });
  const SYMBOL = '^[\\s✕✖×→←↑↓▾▸⋯⋮…✎✏️🗑️✓+＋–−\\-]+$';
  const missing = () =>
    page.evaluate((re) => {
      const rx = new RegExp(re, 'u');
      return [...document.querySelectorAll('button, summary')]
        .filter((b) => b.offsetParent !== null && (b.textContent || '').trim() && rx.test(b.textContent))
        .filter((b) => !(b.getAttribute('aria-label') || '').trim())
        .map((b) => `${b.textContent.trim()} ${b.outerHTML.slice(0, 90)}`);
    }, SYMBOL);
  await openFair(page, fairId);
  const found = await page.evaluate(
    (re) =>
      [...document.querySelectorAll('button')].filter((b) => new RegExp(re, 'u').test(b.textContent || ''))
        .length,
    SYMBOL,
  );
  assert(found > 3, `Poucos botões de ícone na ficha para o teste: ${found}`);
  let bad = await missing();
  assert(bad.length === 0, `Botões de ícone sem aria-label na ficha: ${bad.slice(0, 5).join(' || ')}`);
  for (const name of ['today', 'planning', 'team', 'money']) {
    await goPage(page, name);
    bad = await missing();
    assert(bad.length === 0, `Botões de ícone sem aria-label em ${name}: ${bad.slice(0, 5).join(' || ')}`);
  }
  // Regras do rótulo: "s" não é ícone; aria-label existente fica; o título vence o nome do símbolo.
  const rules = await page.evaluate(async () => {
    const host = document.createElement('div');
    host.innerHTML =
      '<button id="t1" title="Guardar">s</button><button id="t2" aria-label="Meu nome" title="Outro">×</button>' +
      '<button id="t3" title="Eliminar custo">×</button><button id="t4">×</button>';
    document.body.appendChild(host);
    await new Promise((r) => setTimeout(r, 50));
    const g = (id) => document.getElementById(id).getAttribute('aria-label');
    const out = [g('t1'), g('t2'), g('t3'), g('t4')];
    host.remove();
    return out;
  });
  assert(rules[0] === null, `Botão "s" tratado como ícone: ${rules[0]}`);
  assert(rules[1] === 'Meu nome', `aria-label existente foi sobreposto: ${rules[1]}`);
  assert(rules[2] === 'Eliminar custo', `O título não tem precedência: ${rules[2]}`);
  assert(rules[3] === 'Remover', `Nome do símbolo em falta: ${rules[3]}`);
  await openFair(page, fairId);
  await page.locator('#fairTransportPanelBtn').click();
  await page.locator('#addQuoteBtn').waitFor();
  bad = await missing();
  assert(bad.length === 0, `Botões de ícone sem aria-label no Transporte: ${bad.slice(0, 5).join(' || ')}`);
});
