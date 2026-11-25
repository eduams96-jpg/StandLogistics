// Ligações dos ecrãs que os antigos testes de texto verificavam no código (ids, botões, textos, filtros,
// seleção em massa, separadores retirados, ficha de missão, modo terreno, foco do teclado e leitor).
// Cada passo diz de que teste antigo vem; o mapa completo está em .superpowers/sdd/…/text-tests.md.
import { e2e, goPage, assert, showFairTab } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';
import { createFair, createWorker, createSupplier, assignToFair, isoInDays } from './helpers/fixtures.mjs';

const count = (page, sel) => page.locator(sel).count();
async function has(page, sel, msg) {
  const found = await page
    .locator(sel)
    .first()
    .waitFor({ state: 'attached', timeout: 5000 })
    .then(
      () => true,
      () => false,
    );
  assert(found, msg || `${sel} em falta`);
}
async function hasNot(page, sel, msg) {
  assert((await count(page, sel)) === 0, msg || `${sel} não devia existir`);
}
const viewText = (page) => page.locator('#view').innerText();
async function closeModal(page) {
  if (await count(page, '#modal')) {
    await page.keyboard.press('Escape');
    await page.locator('#modal').waitFor({ state: 'detached' });
  }
}
// Seleciona a primeira linha da tabela e espera pela barra de ações em massa no anfitrião `host`.
async function bulkBar(page, host) {
  const boxes = `#${host} ~ * [data-bulk-select]:not([data-bulk-select-all])`;
  await has(page, boxes, `${host}: sem caixas de seleção`);
  await page.locator(boxes).first().check();
  await page.locator(`#${host} .bulk-action-bar`).waitFor({ timeout: 5000 });
}
// Páginas fora do menu (ex.: Trabalhadores, aberta a partir da Capacidade e da Equipa): o mesmo go() do menu,
// com um botão temporário em #nav (o menu trata os cliques por delegação).
async function goAny(page, name) {
  if (await count(page, `#nav [data-page="${name}"]`)) return goPage(page, name);
  await page.evaluate((n) => {
    const b = document.createElement('button');
    b.dataset.page = n;
    b.id = 'e2eGo';
    document.getElementById('nav').append(b);
    b.click();
    b.remove();
  }, name);
  await page.waitForLoadState('networkidle');
  await page.locator(`body[data-page="${name}"]`).waitFor({ state: 'attached' });
}
async function openFair(page, fairId) {
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fairId}"]`).click();
  await page.locator('.fair-page .fair-tabs').waitFor();
}

async function seed(api) {
  const demo = await seedDemoFair(api);
  const { fairId } = demo;
  const post = (type, json) => api.call(`/records/${type}`, { method: 'POST', json });
  const phoneWorker = await createWorker(api, { name: 'Telma Telefone', phone: '+351912345678' });
  await assignToFair(api, fairId, phoneWorker.id);
  await post('fair_attendance', { fairId, workerId: phoneWorker.id, date: isoInDays(27), hours: 8 });
  await post('fair_checklist', { fairId, title: 'Projetores LED', stage: 'Carga Armazém', checked: true });
  await post('fair_transport_doc', { fairId, docType: 'Guia CMR', ref: 'CMR-77', validUntil: isoInDays(40) });
  const other = await createFair(api, {
    name: 'Feira Segunda Ação',
    buildStart: `${isoInDays(48)}T08:30`,
    eventStart: isoInDays(50),
    eventEnd: isoInDays(52),
  });
  const supplier = await createSupplier(api, { name: 'Fornecedor Contrato' });
  await post('budget', { fairId, category: 'Camiões', amount: 1000 });
  await post('cost', {
    fairId,
    category: 'Camiões',
    amount: 500,
    costStage: 'Adjudicado',
    supplierId: supplier.id,
  });
  await post('rfq', {
    fairId,
    service: 'Eletricidade',
    status: 'Aberto',
    supplierIds: [],
    dueDate: isoInDays(-2),
  });
  await post('invoice', { fairId, number: 'FT 9', amount: 120, status: 'Recebida', supplierId: supplier.id });
  await post('document', { workerId: phoneWorker.id, type: 'Formação', expiry: isoInDays(200) });
  await post('task', { fairId, title: 'Enviar planta', due: isoInDays(1), state: 'Por fazer' });
  // Planta de um projeto (feedback-round3-v050: plantas abrem na ficha e em Projetos).
  const project = (await api.call(`/records/project?fairId=${fairId}`)).items[0];
  await api.call('/attachments', {
    method: 'POST',
    json: {
      entityType: 'project',
      entityId: project.id,
      fairId,
      fileName: 'planta.pdf',
      mimeType: 'application/pdf',
      dataBase64: Buffer.from('%PDF-1.4').toString('base64'),
    },
  });
  // Feira encerrada com fotografia no Arquivo (criada antes de abrir a app: a lista de feiras tem cache).
  const closed = await createFair(api, {
    name: 'Feira Encerrada Ação',
    eventStart: isoInDays(-60),
    eventEnd: isoInDays(-58),
    isClosed: true,
    state: 'Concluída',
  });
  await post('fair_archive', {
    fairId: closed.id,
    fairName: closed.name,
    closedAt: new Date().toISOString(),
  });
  // Subcontratado na equipa (horas no Modo Terreno) e 85 pessoas para a lista em janelas de 80 linhas.
  const sub = await createWorker(api, { name: 'Sérgio Subcontratado', company: 'SubCarp Lda' });
  await assignToFair(api, fairId, sub.id);
  for (let i = 0; i < 85; i++)
    await createWorker(api, { name: `Pessoa Lista ${String(i).padStart(2, '0')}` });
  const viewerLogin = { email: 'leitor.sessao@example.test', password: 'Leitor-Sessao-123' };
  await api.call('/users', {
    method: 'POST',
    json: { ...viewerLogin, displayName: 'Leitor Sessão', role: 'viewer' },
  });
  return { ...demo, fairId, other, closed, supplier, phoneWorker, viewerLogin };
}

await e2e('Ligações dos ecrãs (administrador)', async ({ api, open, server }) => {
  const s = await seed(api);
  const { page, context, consoleErrors } = await open();
  page.on('dialog', (d) => d.accept()); // fechar janelas com alterações pede confirmação

  // Cabeçalho e menu (feedback-ronda-geral, qr-share, review-fixes-v048, ui-search-v03920, ui-foundation-v040).
  await has(page, '#headerFieldBtn', 'Botão Terreno em falta no cabeçalho');
  await hasNot(page, '#headerQrBtn');
  const body = await page.locator('body').innerText();
  assert(!body.includes('SQLite local'), 'Texto "SQLite local" visível');
  assert(!body.includes('📱 Conectar Móvel'), 'Botão "Conectar Móvel" visível');
  const labels = await page.locator('.btn-label').allTextContents();
  for (const l of ['Terreno', 'Conflitos', 'Notas'])
    assert(labels.includes(l), `Etiqueta recolhível em falta: ${l}`);
  await has(page, '#headerFieldBtn[data-field-url="/field.html"]', 'Ligação ao Modo Terreno em falta');
  await hasNot(page, '#nav [data-page="dashboard"]');
  await hasNot(page, '#nav [data-page="setup"]');
  await hasNot(page, '#nav [data-page="templates"]');
  assert(
    (await page.locator('.nav-label').allTextContents()).includes('Sistema'),
    'Grupo Sistema em falta no menu',
  );
  await has(page, 'a.skip-link[href="#view"]', 'Ligação "saltar para o conteúdo" em falta');
  await has(page, '#view[tabindex="-1"][aria-live="polite"]', '#view sem foco/aria-live');

  // Página no body e vista melhorada (ui-experience-v03935).
  await goPage(page, 'today');
  assert((await page.locator('body').getAttribute('data-page')) === 'today', 'body sem data-page');
  await has(page, '#view.ux-enhanced', '#view sem ux-enhanced');

  // Navegar pelo teclado passa o foco para o conteúdo (ui-foundation-v040).
  await page.locator('#nav [data-page="fairs"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForLoadState('networkidle');
  await page
    .waitForFunction(() => document.activeElement?.id === 'view', null, { timeout: 5000 })
    .catch(async () =>
      assert(
        false,
        `Foco não passou para o conteúdo: ${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80))}`,
      ),
    );
  assert((await page.locator('body').getAttribute('data-page')) === 'fairs', 'body sem data-page=fairs');

  // Botão Terreno abre o painel de terreno (feedback-ronda-geral).
  await page.locator('#headerFieldBtn').click();
  await page.locator('#modal').waitFor();
  if (await count(page, '#modal [data-pick-field-fair]'))
    await page.locator('#modal [data-pick-field-fair]').first().click();
  await page.locator('#modal', { hasText: 'Empilhadores' }).waitFor();
  const fieldLead = await page.locator('#modal').textContent();
  assert(
    fieldLead.includes('🏗️ Empilhadores') && !fieldLead.includes('Cais & Empilhadores'),
    'Painel de terreno: etiqueta Empilhadores',
  );
  await closeModal(page);

  // Feiras: Modelos, kanban, ferramentas de tabela, seleção em massa (fair-corrections-v0401, pacote3,
  // ui-bulk-table-v0394, ui-table-tools-v0396).
  await has(page, '#fairTableTools [data-table-sort]', 'Feiras sem ferramentas de tabela');
  await bulkBar(page, 'fairBulkHost');
  await page.locator('#fairViewModeBtn').click();
  await has(page, '[data-kanban-drop]', 'Vista kanban das Feiras em falta');
  await page.locator('#fairViewModeBtn').click();
  await page.locator('#fairTemplates').click();
  await page.waitForLoadState('networkidle');
  assert(
    (await page.locator('body').getAttribute('data-page')) === 'templates',
    'Atalho Modelos não abre Modelos',
  );

  // Projetos: a planta abre a partir da lista (feedback-round3-v050).
  await goPage(page, 'projects');
  await has(page, '#view [data-project-plan]', 'Projetos sem planta');

  // Editor de Feira: horas nas fases, setas nas listas, dias extra (fair-corrections-v0401, feedback-ronda-geral).
  await goPage(page, 'fairs');
  await page.locator('#newFair').click();
  await page.locator('#modal').waitFor();
  await has(page, '#modal input[type="time"]', 'Editor de Feira sem horas');
  await has(page, '#modal .combo-arrow-btn', 'Editor de Feira sem setas nas listas');
  for (const id of [
    'fAntStartDate',
    'fAntStartTime',
    'fBuildStartDate',
    'fBuildStartTime',
    'fEventStartDate',
    'fEventStartTime',
    'fDisStartDate',
    'fDisStartTime',
  ])
    await has(page, `#modal #${id}`, `Editor de Feira sem #${id}`);
  await hasNot(page, '#modal [data-staff-skills]');
  await hasNot(page, '#modal [data-staff-certs]');
  for (const phase of ['anticipation', 'build', 'dismantle'])
    await has(page, `#modal [data-phase-add-day="${phase}"]`, `Sem "+ dia" em ${phase}`);
  await closeModal(page);

  // Trabalhadores (feedback-ronda-geral, ui-bulk-table-v0394, ui-table-tools-v0396, upgrade-framework).
  await goAny(page, 'workers');
  // Lista em janelas: mostra 80 linhas e "mostrar mais" traz as restantes (ui-render-window-v03932).
  const workerRows = () => page.locator('#workerTable .worker-row:not(.head)').count();
  const allWorkers = (await api.call('/records/worker')).items.filter((w) => !w.archived).length;
  assert(allWorkers > 80, `Cenário com ${allWorkers} trabalhadores`);
  await page.locator('#workerTable .worker-row:not(.head)').first().waitFor();
  assert((await workerRows()) === 80, `Primeira janela com ${await workerRows()} linhas (esperado 80)`);
  for (let i = 0; i < 5 && (await workerRows()) < allWorkers; i++) {
    const before = await workerRows();
    await page.locator('#workerWindow [data-window-more]').click();
    await page.waitForFunction(
      (n) => document.querySelectorAll('#workerTable .worker-row:not(.head)').length > n,
      before,
    );
  }
  assert(
    (await workerRows()) === allWorkers,
    `Depois de "mostrar mais": ${await workerRows()} de ${allWorkers}`,
  );
  await has(page, '#workerTableTools [data-table-sort]', 'Trabalhadores sem ferramentas de tabela');
  assert(!(await viewText(page)).includes('Todas as qualificações'), 'Filtro de qualificações ainda visível');
  await bulkBar(page, 'workerBulkHost');
  await page.locator('#newWorker').click();
  await page.locator('#modal').waitFor();
  const workerForm = await page.locator('#modal').innerText();
  assert(!workerForm.includes('Contacto de emergência'), 'Contacto de emergência no formulário');
  assert(!workerForm.includes('Competências & certificações'), 'Competências no formulário');
  assert(workerForm.includes('Guardar + novo'), 'Trabalhador sem "Guardar + novo"');
  await has(page, '#modal .combo-arrow-btn', 'Nacionalidade sem seta');
  await closeModal(page);

  // Documentação (fundida em Equipa & Disponibilidade) e Viagens (feedback-ronda-geral, ui-table-tools-v0395).
  // Página com erro do servidor: "Voltar ao Hoje" volta a Hoje (ui-foundation-v040).
  const errorsBefore500 = consoleErrors.length;
  await page.route('**/api/ui/workspace/travel', (r) =>
    r.fulfill({ status: 500, body: '{"error":"teste"}' }),
  );
  await page.locator('#nav [data-page="travel"]').click();
  await page.locator('#view [data-view-home]').waitFor();
  await page.unroute('**/api/ui/workspace/travel');
  await page.locator('#view [data-view-home]').click();
  await page.locator('body[data-page="today"]').waitFor({ state: 'attached' });
  // Só os erros provocados por este 500 saem da lista; os de antes continuam a fazer falhar o teste.
  const provoked = consoleErrors.splice(errorsBefore500);
  assert(
    provoked.every((e) => /500|Internal Server Error|teste/i.test(e)),
    `Erros inesperados durante o passo do 500: ${provoked.join(' | ')}`,
  );

  await goPage(page, 'team');
  await hasNot(page, '#view [data-team-tab="documents"]', 'Aba Documentação devia estar integrada no perfil');
  await page.locator('#view [data-team-worker]').first().click();
  await page.locator('#workerProfileDocsCard').waitFor();
  await has(page, '#workerAddDocBtn', 'Perfil sem botão "+ Documento"');
  await closeModal(page);
  await goAny(page, 'documents');
  await page.locator('#docStatus').waitFor();
  await has(page, '#docStatus option[value="no_upload"]', 'Filtro "Sem upload de ficheiro" em falta');
  assert(
    (await page.locator('#docStatus option[value="no_upload"]').innerText()).includes(
      'Sem upload de ficheiro',
    ),
    'Filtro "Sem upload de ficheiro" sem o texto',
  );
  await has(page, '#view [data-table-sort]', 'Documentação sem ferramentas de tabela');
  await bulkBar(page, 'docBulkHost');
  await goPage(page, 'travel');
  // Viagem adjudicada sem valor é recusada (review-fixes-v048).
  await page.locator('#view [data-travel-edit]').first().click();
  await page.locator('#tStatus').selectOption('Adjudicado');
  await page.locator('#tCost').fill('');
  await page.locator('#tStatus').evaluate((el) => el.form.requestSubmit());
  await page
    .locator('#toast', { hasText: 'Indica o valor (€) para adjudicar e lançar em Custos.' })
    .waitFor();
  await closeModal(page);
  await has(page, '#view [data-table-sort]', 'Viagens sem ferramentas de tabela');
  await bulkBar(page, 'travelBulkHost');

  // Fornecedores (ui-table-tools-v0396, upgrade-framework).
  await goPage(page, 'suppliers');
  await has(page, '#supplierTableTools [data-table-sort]', 'Fornecedores sem ferramentas de tabela');
  await bulkBar(page, 'supplierBulkHost');
  await page.locator('#newSupplier').click();
  await page.locator('#modal').waitFor();
  assert(
    (await page.locator('#modal').innerText()).includes('Guardar + novo'),
    'Fornecedor sem "Guardar + novo"',
  );
  await closeModal(page);

  // Dinheiro (ui-table-tools-v0395, ui-procurement-v0397, ui-workflow-polish-v03916, ui-execution-polish-v03917,
  // ui-flow-polish-v03918, feedback-ronda-geral).
  await goPage(page, 'money');
  const moneyTab = async (tab) => {
    await page.locator(`[data-money-tab="${tab}"]`).click();
    await page.locator(`[data-money-tab="${tab}"][aria-selected="true"]`).waitFor();
    await page.waitForLoadState('networkidle');
  };
  await page.locator('[data-money-tab][aria-selected="true"]').waitFor();
  await has(page, '#moneyTabHost > *', 'Dinheiro sem conteúdo');
  await hasNot(page, '#finInvoiceRadarBtn');
  await hasNot(page, '#procInvoiceRadarBtn');
  await moneyTab('budget');
  await bulkBar(page, 'budgetBulkHost');
  await moneyTab('cost');
  await bulkBar(page, 'costBulkHost');
  await has(page, '#view [data-quick-cost-status]', 'Custos sem estado rápido');
  await has(page, '#view [data-fin-risk-fair]', 'Custos sem atalho de risco por feira');
  await moneyTab('rfq');
  for (const id of ['rfqFair', 'rfqSupplier', 'rfqDue']) await has(page, `#${id}`, `Filtro ${id} em falta`);
  await has(page, '#view [data-table-export="csv"]', 'Pedidos sem exportação CSV');
  await has(page, '#view [data-proc-focus]', 'Pedidos sem foco de compras');
  await bulkBar(page, 'rfqBulkHost');
  await page.locator('#rfqFair').selectOption(s.fairId);
  await has(page, '#view [data-clear-proc-filter="fair"]', 'Filtro de feira sem etiqueta para limpar');
  await moneyTab('inv');
  for (const id of ['invoiceFair', 'invoiceSupplier', 'invoiceDue'])
    await has(page, `#${id}`, `Filtro ${id} em falta`);
  await has(page, '#view [data-quick-invoice-status]', 'Faturas sem estado rápido');
  await bulkBar(page, 'invoiceBulkHost');
  await page.locator('#newBudget').click();
  await page.locator('#modal').waitFor();
  assert(
    (await page.locator('#modal').innerText()).includes('Grelha Completa da Feira'),
    'Orçamento sem grelha',
  );
  await closeModal(page);

  // Planeamento (ui-planning-team-v0398, ui-daily-ux-v03913, ui-review-polish-v03919).
  await goPage(page, 'planning');
  await has(page, '#planWindow', 'Planeamento sem janela de datas');
  assert((await viewText(page)).includes('Foco agora'), 'Planeamento sem "Foco agora"');
  await page.locator('#planWindow').selectOption({ index: 1 });
  await has(page, '#view [data-clear-plan-filter]', 'Filtro do planeamento sem etiqueta para limpar');
  // A janela de datas só filtra a lista; mês e semana mostram tudo (feedback-round3-v050).
  const visibleCount = async () => {
    const t = await page.locator('#planningFilterContext').innerText();
    const m = t.match(/(\d+)\s+de\s+(\d+)/);
    return m ? [Number(m[1]), Number(m[2])] : [null, null];
  };
  await page.locator('#planWindow').selectOption('overdue');
  await page.locator('[data-plan-view="list"]').click();
  await page.waitForLoadState('networkidle');
  const [inList, total] = await visibleCount();
  assert(total > 0 && inList < total, `Lista com janela "Atrasados": ${inList} de ${total}`);
  for (const view of ['month', 'week']) {
    await page.locator(`[data-plan-view="${view}"]`).click();
    await page.waitForLoadState('networkidle');
    const [inView, total2] = await visibleCount();
    assert(typeof total2 === 'number' && total2 > 0, `Vista ${view} sem contagem visível (${total2})`);
    assert(inView === total2, `Vista ${view} filtrada pela janela de datas: ${inView} de ${total2}`);
  }
  await page.locator('[data-plan-view="list"]').click();
  await page.locator('#planWindow').selectOption('');

  // Equipa: separadores e filtro que ficam, sem botão de subcontratados (ui-planning-team-v0398, feedback-round3).
  await goPage(page, 'team');
  await has(page, '#teamFair', 'Equipa sem filtro de feira');
  await hasNot(page, '#teamSubcontractorsBtn');
  await has(page, '#teamNewWorkerBtn', 'Equipa sem + Trabalhador');
  await page.locator('[data-team-tab="coverage"]').click();
  await page.waitForLoadState('networkidle');
  await goPage(page, 'today');
  await goPage(page, 'team');
  await has(
    page,
    '[data-team-tab="coverage"].active, [data-team-tab="coverage"][aria-selected="true"]',
    'Separador da Equipa não ficou guardado',
  );

  // Capacidade (ui-capacity-v0399, ui-qualification-forecast-v03912, feedback-round3-v050).
  await goPage(page, 'capacity');
  await has(page, '#view [data-capacity-fair]', 'Capacidade sem atalho para a feira');
  await hasNot(page, '#view [data-capacity-tab]');
  assert(
    (await page.locator('#pageTitle').innerText()).includes('Capacidade Anual'),
    'Título Capacidade Anual',
  );

  // Hoje (ui-flow-polish-v03918, ui-review-polish-v03919).
  await goPage(page, 'today');
  await has(page, '#view .today-kpi-action', 'Hoje sem atalhos nos indicadores');
  const todayText = await page.locator('#view').textContent();
  assert(todayText.includes('Bilhetes por confirmar'), 'Hoje sem "Bilhetes por confirmar"');
  assert(/Capa \d+\/\d+/.test(todayText), 'Hoje sem o progresso da Capa por feira');

  // Definições e Análises (ui-lifecycle-lazy-v03925, ui-search-v03920, upgrade-framework).
  await goPage(page, 'settings');
  await has(page, '#openSetupConfig', 'Definições sem acesso à configuração base');
  await has(page, '#configureSmtp', 'Definições sem SMTP');
  await goPage(page, 'reports');
  await has(page, '#view h3:has-text("Inteligência Operacional")', 'Análises sem Inteligência Operacional');

  // Atalhos do teclado (upgrade-framework: showShortcuts).
  await page.locator('#view').focus();
  await page.keyboard.press('Shift+?');
  await page.locator('#modal').waitFor();
  assert((await page.locator('#modal').innerText()).includes('Atalhos'), 'Atalhos do teclado não abrem');
  await closeModal(page);

  // Pesquisa global: um camião abre a ficha na secção Transportes (spotlight-search).
  const searchHit = async (q, label) => {
    await page.keyboard.press('Control+k');
    await page.locator('#modal input').first().fill(q);
    const hit = page
      .locator('#modal [data-search-index]')
      .filter({ has: page.locator(`span:text-is("${label}")`) });
    await hit.first().waitFor();
    await hit.first().click();
  };
  // A secção pedida fica no ecrã (fez scroll até ela).
  const inViewport = (sel) =>
    page.waitForFunction((q) => {
      const r = document.querySelector(q)?.getBoundingClientRect();
      return r && r.bottom > 0 && r.top < window.innerHeight;
    }, sel);
  await hasNot(page, '.fair-page');
  await searchHit('CMR-77', 'Doc. Transporte');
  await page.locator('.fair-page #fairSecTransport').waitFor();
  await inViewport('.fair-page #fairSecTransport');
  // Um alojamento abre a ficha na secção Alojamento (spotlight-search).
  await goPage(page, 'today');
  await has(page, '#view .today-kpi-action', 'Hoje por desenhar');
  await hasNot(page, '.fair-page');
  await searchHit('Ibis Roissy', 'Hotel');
  await page.locator('.fair-page #fairSecStay').waitFor();
  await inViewport('.fair-page #fairSecStay');

  // Ficha da Feira (feedback-ronda-geral, feedback-round3/4, fair-checklist, fair-attendance, fair-closeout,
  // fair-transport-doc, mission-sheet, qr-share, pacote3, ui-flow-polish-v03918).
  await openFair(page, s.fairId);
  await showFairTab(page, 'tudo');
  const fairText = await viewText(page);
  assert(fairText.includes('Apuramento de Custos'), 'Ficha sem "Apuramento de Custos"');
  assert(!fairText.includes('Checklist de Carga & Material'), 'Bloco da checklist ainda na ficha');
  await hasNot(page, '[data-fair-jump="fairSecChecklist"]');
  for (const id of ['fairConnectMobile', 'fairSecChecklist', 'fairRoomPlanner', 'fairOpenAttendance'])
    await hasNot(page, `#${id}`);
  await has(page, '[data-fair-review]', 'Ficha sem navegação entre feiras');
  // Presenças: o "→" de cada pessoa abre o detalhe (fair-attendance: fairAttendanceWorkerDetail).
  await page.locator('#fairSecAttendance [data-att-worker]').first().click();
  await page.locator('#modal').waitFor();
  await closeModal(page);
  await has(page, '[data-fair-plan]', 'Projeto sem planta na ficha');
  await hasNot(page, '.fair-page .fair-ops-bar');
  await has(page, '[data-truck-add-doc]', 'Camião sem "+ documento"');
  await has(page, '[data-transport-doc-edit]', 'Guia de transporte sem editar');
  await has(page, '[data-fair-project-clone]', 'Projeto sem duplicar');
  await has(page, '#fairOfflineBriefcase', 'Ficha sem Mala da Feira');
  await has(page, '#fairSecFinance [data-money-invoice-new]', 'Dinheiro da ficha sem "+ Fatura"');
  // Gerir equipa abre sem erro; Dossier abre a janela logo no clique; ficheiro explica o envio e envia em
  // binário (fair-corrections-v0401).
  await page.locator('#fairTeamBulk').click();
  await page.locator('#modal').waitFor();
  await closeModal(page);
  await page.locator('#fairAddFile').click();
  await page.locator('#modal').waitFor();
  const fileForm = await page.locator('#modal').innerText();
  for (const t of ['Guardar ficheiro', 'Como funciona', 'Máximo 25 MB · upload por streaming, sem Base64.'])
    assert(fileForm.includes(t), `Adicionar ficheiro sem "${t}"`);
  await page
    .locator('#modal input[type="file"]')
    .setInputFiles({ name: 'planta.txt', mimeType: 'text/plain', buffer: Buffer.from('planta') });
  const [upload] = await Promise.all([
    page.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/api/attachments/raw')),
    page.locator('#modal').getByRole('button', { name: 'Guardar ficheiro' }).click(),
  ]);
  assert(upload, 'Ficheiro não foi enviado por /api/attachments/raw');
  await page.locator('#modal').waitFor({ state: 'detached' });
  await page.getByTitle('Mais ações da Feira').click();
  const [dossier] = await Promise.all([context.waitForEvent('page'), page.locator('#fairDossier').click()]);
  await dossier.close();
  // Minuta de adjudicação: só por e-mail, sem WhatsApp (feedback-round4-v051).
  await page.locator('#fairSecAdjudicationBtn').evaluate((b) => b.click()); // está no menu "Mais" dos Transportes
  await page.locator('#modal').waitFor();
  await hasNot(page, '#modal #waAdjudicationBtn');
  await closeModal(page);
  // Capa da Feira sem botão de minuta; Guardar modelo pede o nome numa janela própria (sem window.prompt).
  await page.locator('#fairCapaBtn').click();
  await page.locator('#modal').waitFor();
  await hasNot(page, '#modal #qiAdjudicationEmailBtn');
  await closeModal(page);
  await page.getByTitle('Mais ações da Feira').click();
  await page.locator('#fairSaveTemplate').click();
  await page.locator('.ask-dialog', { hasText: 'Nome do modelo:' }).waitFor();
  await page.locator('.ask-dialog [data-ask-cancel]').click();
  await page.locator('.ask-dialog').waitFor({ state: 'detached' });
  await page.locator('#fairOfflineBriefcase').click();
  await page.locator('#modal [data-mb-tab="p5"]').waitFor();
  const sheetBody = await page.locator('#modal').innerText();
  assert(sheetBody.includes('Ficha de Feira'), 'Modal sem Ficha de Feira');
  await page.locator('#modal [data-mb-tab="p5"]').click();
  await page.locator('#mbCustomInstructions').waitFor();
  assert(!sheetBody.includes('Equipamento de Proteção Individual'), 'Ainda tem quadro amarelo EPI');
  await closeModal(page);

  // A cronologia mostra a hora das fases que a têm (fair-corrections-v0401).
  await openFair(page, s.other.id);
  await showFairTab(page, 'tudo');
  assert(
    (await page.locator('#fairSecTimeline').innerText()).includes('08:30'),
    'Cronologia sem a hora da montagem',
  );

  // Novo custo usa as categorias do orçamento (criação rápida e Dinheiro), com "Outra categoria…".
  await page.locator('#quickCreate').click();
  await page.locator('#modal [data-quick-kind="cost"]').click();
  await has(
    page,
    '#modal option:has-text("Selecionar categoria orçamentada"), #modal option:has-text("Sem categorias")',
    'Custo rápido sem categorias do orçamento',
  );
  await closeModal(page);
  await goPage(page, 'money');
  await page.locator('#newCost').click();
  await page.locator('#modal').waitFor();
  await has(page, '#modal option:has-text("Outra categoria…")', 'Novo custo sem "Outra categoria…"');
  await closeModal(page);

  // Arquivo: reabrir uma feira encerrada (ui-core-slim-v03926).
  await goPage(page, 'archive');
  await page.locator(`#view [data-archive-reopen="${s.closed.id}"]`).click();
  await page.locator('.fair-page .fair-tabs').waitFor();
  const reopened = (await api.call(`/records/fair/${s.closed.id}`)).item;
  assert(!reopened.isClosed, 'Arquivo: Reabrir não reabriu a feira');

  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);

  // Modo Terreno (field-mobile).
  const field = await context.newPage();
  await field.addInitScript((t) => localStorage.setItem('slLiteToken', t), api.token);
  await field.setViewportSize({ width: 390, height: 844 });
  await field.goto(`${server.baseUrl}/field.html?fairId=${encodeURIComponent(s.fairId)}`);
  assert((await field.locator('meta[name="viewport"]').count()) === 1, 'field.html sem viewport');
  assert((await field.locator('input[capture="environment"]').count()) > 0, 'field.html sem câmara');
  for (const id of ['tabChecklist', 'tabSubcontractors', 'tabOccurrence', 'tabMission', 'fieldNetStatus'])
    assert((await field.locator(`#${id}`).count()) === 1, `field.html sem #${id}`);
  assert(
    (await field.locator('script[src="/modules/field-app.js"]').count()) === 1,
    'field.html sem field-app.js',
  );
  // Conferir um item da checklist grava no servidor (field-mobile: /records/fair_checklist).
  await field.locator('[data-tab="tabChecklist"]').click();
  const item = field.locator('#checklistItemsList [data-chk-id]').first();
  await item.waitFor();
  const [patch] = await Promise.all([
    field.waitForRequest((r) => r.method() === 'PATCH' && r.url().includes('/api/records/fair_checklist/')),
    item.click(),
  ]);
  assert(typeof patch.postDataJSON().checked === 'boolean', 'Checklist: pedido sem o estado do item');
  // Horas de subcontratados e ocorrência com fotografia (field-mobile).
  await field.locator('[data-tab="tabSubcontractors"]').click();
  await field.locator('#subcontractorsList .subcontractor-row').first().waitFor();
  const [att] = await Promise.all([
    field.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/api/records/fair_attendance')),
    field.locator('#saveSubHoursBtn').click(),
  ]);
  assert(att.postDataJSON().fairId === s.fairId, 'Horas gravadas sem a feira');
  await field.locator('[data-tab="tabOccurrence"]').click();
  await field.locator('#occDesc').fill('Cabo danificado no stand');
  await field
    .locator('#occPhoto')
    .setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from('89504e47', 'hex') });
  const [occ, photo] = await Promise.all([
    field.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/api/records/occurrence')),
    field.waitForResponse(
      (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/attachments/raw',
    ),
    field.locator('#occurrenceForm').evaluate((f) => f.requestSubmit()),
  ]);
  assert(occ.postDataJSON().description === 'Cabo danificado no stand', 'Ocorrência sem a descrição');
  assert(photo.status() === 201, 'Fotografia não guardada: ' + photo.status());
  const { item: savedPhoto } = await photo.json();
  assert(
    savedPhoto.file_name === 'foto.png' && savedPhoto.fair_id === s.fairId && savedPhoto.size === 4,
    'Metadados da fotografia incorretos',
  );
  await field.close();

  // Sair e entrar como leitor na mesma janela: nada do administrador fica (ui-core-slim-v03926).
  const errorsBeforeLogout = consoleErrors.length;
  await page.locator('#logoutBtn').click();
  await page.locator('#loginEmail').waitFor();
  await page.locator('#loginEmail').fill(s.viewerLogin.email);
  await page.locator('#loginPassword').fill(s.viewerLogin.password);
  await page.locator('#loginForm').evaluate((f) => f.requestSubmit());
  await page
    .locator('#nav')
    .waitFor()
    .catch(async (e) => {
      // Diagnóstico: o que o ecrã de login mostra quando o menu não aparece.
      const state = await page
        .evaluate(() => ({
          loginError: document.querySelector('#loginError')?.textContent || '',
          token: !!localStorage.getItem('slLiteToken'),
          title: document.title,
        }))
        .catch(() => null);
      throw Error(
        `${e.message}\nEstado do login: ${JSON.stringify(state)}\nErros: ${consoleErrors.slice(-5).join(' | ')}`,
      );
    });
  await goPage(page, 'fairs');
  await has(page, '#fairTableTools [data-table-sort]', 'Feiras do leitor sem lista');
  await hasNot(page, '#view [data-bulk-select]');
  await hasNot(page, '#newFair');
  await hasNot(page, '#modal');
  const logoutNoise = consoleErrors.splice(errorsBeforeLogout);
  assert(
    logoutNoise.every((e) => /401|Unauthorized/i.test(e)),
    `Erros de consola ao sair/entrar: ${logoutNoise.join(' | ')}`,
  );
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Ligações dos ecrãs (leitor e entrada)', async ({ server, api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const login = { email: 'leitor.contratos@example.test', password: 'Leitor-Contratos-123' };
  await api.call('/users', {
    method: 'POST',
    json: { ...login, displayName: 'Leitor Contratos', role: 'viewer' },
  });
  const r = await fetch(server.apiUrl + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(login),
  });
  const { token } = await r.json();
  assert(token, 'Sem token do leitor');
  const viewer = await open({ token });
  // Leitor: sem seleção em massa nem "concluir" no planeamento; Equipa em modo consulta (ui-planning-team-v0398).
  await goPage(viewer.page, 'fairs');
  await has(viewer.page, '#fairTableTools [data-table-sort]', 'Feiras do leitor sem lista');
  await hasNot(viewer.page, '#view [data-bulk-select]');
  await goPage(viewer.page, 'planning');
  await has(viewer.page, '#planWindow', 'Planeamento do leitor por desenhar');
  await has(viewer.page, '#view [data-plan-view]', 'Planeamento do leitor sem vistas');
  await hasNot(viewer.page, '#view [data-plan-complete]');
  await hasNot(viewer.page, '#view [data-plan-focus-complete]');
  await goPage(viewer.page, 'team');
  // O leitor não vê o botão de indisponibilidade (Equipa em modo consulta).
  await has(viewer.page, '#view', 'Equipa do leitor por desenhar');
  await hasNot(viewer.page, '#newAvailability');
  // Leitor: a secção Dinheiro da ficha não oferece "+ Fatura" (money-smoke: a ficha passa canEdit).
  await openFair(viewer.page, fairId);
  await showFairTab(viewer.page, 'tudo');
  await has(viewer.page, '#fairSecFinance', 'Ficha do leitor sem Dinheiro');
  await hasNot(viewer.page, '#fairSecFinance [data-money-invoice-new]');
  await hasNot(viewer.page, '#fairSecFinance [data-money-invoice]');
  assert(viewer.consoleErrors.length === 0, `Erros de consola (leitor): ${viewer.consoleErrors.join(' | ')}`);

  // Ecrã de entrada: foco no e-mail (ui-foundation-v040).
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ channel: process.env.STAND_TEST_BROWSER_CHANNEL || undefined });
  try {
    const page = await browser.newPage();
    await page.goto(server.baseUrl + '/');
    await page.locator('#loginEmail').waitFor();
    await page.waitForFunction(() => document.activeElement?.id === 'loginEmail', null, { timeout: 3000 });
  } finally {
    await browser.close();
  }
});
