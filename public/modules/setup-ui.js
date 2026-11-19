const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
export function createSetupPage(ctx) {
  const {
    $,
    api,
    records,
    getAppConfig,
    toast,
    go,
    esc,
    editWorker,
    editSupplier,
    chooseTemplateForFair,
    editFair,
  } = ctx;
  let activeScope = null;
  const pageActive = () => !activeScope || activeScope.active();
  async function createRecommendedStarterTemplate() {
    const existing = (await records('template', { archived: 'all' })).find(
      (x) => x.systemStarter === true || String(x.name || '').toLowerCase() === 'modelo base de feira',
    );
    if (existing) {
      toast('O Modelo Base de Feira já existe. Abre Feiras → Modelos para o gerir.');
      return go('fairs');
    }
    const data = {
      name: 'Modelo Base de Feira',
      kind: 'fair',
      category: 'Base',
      version: 1,
      systemStarter: true,
      updatedAt: new Date().toISOString(),
      base: { city: '', country: (await getAppConfig())?.country || 'Portugal', venue: '', notes: '' },
      projects: [],
      tasks: [
        { title: 'Confirmar equipa e disponibilidade' },
        { title: 'Validar documentação da equipa' },
        { title: 'Confirmar alojamento' },
        { title: 'Confirmar viagens' },
        { title: 'Confirmar transporte / camião' },
        { title: 'Rever acessos, passes e requisitos do recinto' },
        { title: 'Fechar orçamento e adjudicações' },
        { title: 'Confirmar contactos operacionais' },
      ],
      requirements: [
        { title: 'Documentação da equipa válida' },
        { title: 'Viagens tratadas' },
        { title: 'Alojamento confirmado' },
        { title: 'Acessos / passes tratados' },
      ],
      staffingNeeds: [],
      budgets: [
        'Camiões',
        'Empilhador',
        'Armazenamento',
        'Antecipações',
        'Manual Lift',
        'Hotel',
        'Despesas de Mobilidade',
        'Viagens',
      ].map((category) => ({ category, amount: 0 })),
      contacts: [],
      teamWorkerIds: [],
    };
    await api('/records/template', { method: 'POST', json: data });
    toast('Modelo Base criado');
    renderSetup();
  }

  async function renderSetup(scope = null) {
    if (scope) {
      activeScope = scope;
      scope.onCleanup?.(() => {
        if (activeScope === scope) activeScope = null;
      });
    }
    if (!pageActive()) return;
    const opt = scope?.signal ? { signal: scope.signal } : {},
      workspace = await api('/ui/workspace/setup', opt);
    if (!pageActive()) return;
    const cfg = workspace.config || null,
      counts = workspace.counts || {},
      workersCount = Number(counts.workers || 0),
      suppliersCount = Number(counts.suppliers || 0),
      fairsCount = Number(counts.fairs || 0),
      templatesCount = Number(counts.templates || 0),
      c = cfg || {
        id: 'main',
        companyName: '',
        defaultInternalCompany: '',
        country: 'Portugal',
        currency: 'EUR',
        startYear: new Date().getFullYear(),
        onboardingCompleted: false,
      };
    const steps = [
        ['Empresa', !!c.companyName, 'Dados base definidos'],
        [
          'Equipa',
          workersCount > 0,
          workersCount ? `${__pl(workersCount, 'trabalhador', 'trabalhadores')}` : 'Adicionar trabalhadores',
        ],
        [
          'Fornecedores',
          suppliersCount > 0,
          suppliersCount ? `${__pl(suppliersCount, 'fornecedor', 'fornecedores')}` : 'Adicionar fornecedores',
        ],
        [
          'Modelo base',
          templatesCount > 0,
          templatesCount ? `${__pl(templatesCount, 'modelo', 'modelos')}` : 'Criar estrutura habitual',
        ],
        [
          'Primeira Feira',
          fairsCount > 0,
          fairsCount ? `${__pl(fairsCount, 'feira', 'feiras')}` : 'Criar a primeira operação',
        ],
      ],
      done = steps.filter((x) => x[1]).length,
      pct = Math.round((done / steps.length) * 100);
    $('#view').innerHTML =
      `<div class="page-head"><div><h3>Primeiros passos</h3>
        <p>Configura apenas o essencial. Podes completar o resto à medida que fores usando o programa.</p>
        </div>${
          c.onboardingCompleted
            ? '<span class="tag">Configuração concluída</span>'
            : `<span
        class="tag">${done}/${steps.length} passos</span>`
        }</div>
    <div class="setup-overview card"><div><b>${pct}%</b><span>Preparação inicial</span></div><div
      class="setup-progress-line"><i style="width:${pct}%"></i></div>
      <p>A ordem recomendada é: empresa → alguns trabalhadores → fornecedores habituais → modelo base → primeira Feira real.</p>
      </div>
    <div class="onboarding-progress">${steps.map(([n, ok, m]) => `<div class="${ok ? 'done' : ''}"><i>${ok ? '✓' : '○'}</i><b>${n}</b><small>${m}</small></div>`).join('')}</div>
    <div class="setup-layout">
      <section class="card"><div class="card-head"><div><h4>1 · Dados da empresa</h4><small>Já vieram preenchidos do assistente de primeiro arranque. Podes ajustá-los aqui.</small></div></div>
        <form id="setupForm" class="form">
          <label class="full">Nome da empresa<input id="setupCompany" value="${esc(c.companyName || '')}" placeholder="Ex.: Quality Impact LDA" required></label>
          <label>Empresa dos trabalhadores internos<input id="setupInternalCompany" value="${esc(c.defaultInternalCompany || c.companyName || '')}"></label>
          <label>País<select
            id="setupCountry">${['Portugal', 'Espanha', 'França', 'Alemanha', 'Itália', 'Outro']
              .map(
                (x) => `<option
            ${x === c.country ? 'selected' : ''}>${x}</option>`,
              )
              .join('')}</select></label>
          <label>Moeda<select id="setupCurrency"><option value="EUR"
            ${c.currency === 'EUR' ? 'selected' : ''}>EUR (€)</option><option value="GBP"
            ${c.currency === 'GBP' ? 'selected' : ''}>GBP (£)</option><option value="USD"
            ${c.currency === 'USD' ? 'selected' : ''}>USD ($)</option></select></label>
          <label>Ano operacional inicial<input id="setupYear" type="number" min="2020" max="2100" value="${Number(c.startYear || new Date().getFullYear())}"></label>
          <label class="full">Notas / convenções internas<textarea id="setupNotes" rows="3">${esc(c.notes || '')}</textarea></label>
          <div class="modal-actions full"><button class="btn primary">Guardar dados base</button></div>
        </form>
      </section>
      <section class="card"><h4>2 · Preparar a operação</h4><p class="settings-note">Não precisas de importar tudo. Começa por uma Feira real e vai acrescentando o que precisares.</p>
        <div class="quick-start-grid">
          <button class="quick-start"
            id="setupWorker"><span>👷</span><b>Adicionar trabalhador</b><small>Começa por 3–5 pessoas habituais · ${__pl(workersCount, 'registado', 'registados')}</small></button>
          <button class="quick-start"
            id="setupSupplier"><span>🤝</span><b>Adicionar fornecedor</b><small>Hotéis, transportes, alugueres… · ${__pl(suppliersCount, 'registado', 'registados')}</small></button>
          <button class="quick-start"
            id="setupStarterTemplate"><span>🧩</span><b>${templatesCount ? 'Ver modelos' : 'Criar modelo base recomendado'}</b>` +
      `<small>${
        templatesCount
          ? `${__pl(templatesCount, 'modelo', 'modelos')} ` + `disponível(is)`
          : 'Tarefas, requisitos e categorias habituais'
      }</small></button>
          <button class="quick-start"
            id="setupFair"><span>🌍</span><b>Criar primeira Feira</b><small>Usa uma operação real para afinar o fluxo · ${__pl(fairsCount, 'registada', 'registadas')}</small></button>
          <button class="quick-start" id="setupImport"><span>⬆️</span><b>Importar listas</b><small>Opcional · CSV / XLSX</small></button>
          <button class="quick-start" id="setupToday"><span>⚡</span><b>Abrir Hoje</b><small>O cockpit ganha utilidade assim que houver dados reais.</small></button>
        </div>
        <div class="setup-tip"><b>Recomendação</b>
          <p>Não carregues toda a empresa logo no primeiro dia. Cria uma Feira real, acompanha-a do início ao fim e usa o que encontrares no trabalho diário para afinarmos o programa.</p>
          </div>
        <div class="setup-finish"><b>Quando estiveres pronto</b>
          <p>Concluir apenas esconde este assistente como página inicial. Podes voltar aqui a qualquer momento pelo menu.</p>
          <button class="btn primary"
          id="setupFinish">${c.onboardingCompleted ? 'Guardar e ir para Hoje' : 'Concluir configuração e abrir Hoje'}</button>
          </div>
      </section>
    </div>`;
    $('#setupForm').onsubmit = async (e) => {
      e.preventDefault();
      const data = {
        ...c,
        id: 'main',
        companyName: $('#setupCompany').value.trim(),
        defaultInternalCompany: $('#setupInternalCompany').value.trim() || $('#setupCompany').value.trim(),
        country: $('#setupCountry').value,
        currency: $('#setupCurrency').value,
        startYear: Number($('#setupYear').value) || new Date().getFullYear(),
        notes: $('#setupNotes').value.trim(),
        onboardingCompleted: !!c.onboardingCompleted,
      };
      if (cfg) await api('/records/app_config/main', { method: 'PATCH', json: data });
      else await api('/records/app_config', { method: 'POST', json: data });
      toast('Dados base guardados');
      renderSetup();
    };
    $('#setupWorker').onclick = () => editWorker();
    $('#setupSupplier').onclick = () => editSupplier();
    $('#setupStarterTemplate').onclick = () =>
      templatesCount ? go('fairs') : createRecommendedStarterTemplate();
    $('#setupFair').onclick = () => (templatesCount ? chooseTemplateForFair() : editFair());
    $('#setupImport').onclick = () => go('imports');
    $('#setupToday').onclick = () => go('today');
    $('#setupFinish').onclick = async () => {
      let data = await getAppConfig();
      if (!data) {
        if (!$('#setupCompany').value.trim()) return toast('Guarda primeiro o nome da empresa.');
        data = {
          id: 'main',
          companyName: $('#setupCompany').value.trim(),
          defaultInternalCompany: $('#setupInternalCompany').value.trim() || $('#setupCompany').value.trim(),
          country: $('#setupCountry').value,
          currency: $('#setupCurrency').value,
          startYear: Number($('#setupYear').value) || new Date().getFullYear(),
        };
        await api('/records/app_config', { method: 'POST', json: data });
      }
      await api('/records/app_config/main', {
        method: 'PATCH',
        json: { ...data, onboardingCompleted: true, completedAt: new Date().toISOString() },
      });
      toast('Configuração concluída');
      go('today');
    };
  }
  return {
    renderSetup,
    createRecommendedStarterTemplate,
    dispose() {
      activeScope = null;
    },
  };
}
