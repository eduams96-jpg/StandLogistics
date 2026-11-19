import { revealFairElement } from './fair-page/shell.js';
import { renderTransportOverview } from './area-overview/transport-block.js';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
export function createCommandUi(ctx) {
  const {
    $,
    $$,
    modal,
    closeModal,
    editFair,
    editWorker,
    editSupplier,
    records,
    fairActive,
    fairData,
    goScoped,
    selectOptions,
    toast,
    api,
    esc,
    openFairDetail,
    go,
    loadUiModule,
    favoritePages,
    recentPages,
    recentEntities,
    titles,
    fmtDate,
    euro,
    rememberEntity,
    workerProfile,
    supplierProfile,
    getUser,
    getCurrent,
  } = ctx;
  const fairPickButton = (f, attr, icon) =>
    `<button type="button" ${attr}="${esc(f.id)}"><span>${icon}</span><b>${esc(f.name)}</b><small>${esc([f.city, f.country].filter(Boolean).join(' · '))}</small></button>`;
  const fairPickerHtml = (title, fairs, attr, icon) =>
    `<div class="modal-head"><div><h3>${title}</h3><small>Escolhe a Feira:</small></div><button class="btn" data-close>Fechar</button></div>` +
    `<div class="quick-create-grid">${fairs.map((f) => fairPickButton(f, attr, icon)).join('')}</div>`;
  async function openQuickCreate() {
    modal(`<div class="modal-head"><div><h3>Criação rápida</h3><small>Escolhe o que queres criar. Os dados necessários só são carregados depois da escolha.</small></div><button class="btn"
      data-close>Fechar</button></div><div class="quick-create-grid">
    <button data-quick-kind="fair"><span>🌍</span><b>Feira</b><small>Nova operação</small></button>
    <button data-quick-kind="project"><span>🏗️</span><b>Projeto / Stand</b><small>Associar a uma Feira</small></button>
    <button data-quick-kind="worker"><span>👷</span><b>Trabalhador</b><small>Nova pessoa</small></button>
    <button data-quick-kind="supplier"><span>🤝</span><b>Fornecedor</b><small>Novo parceiro</small></button>
    <button data-quick-kind="task"><span>✓</span><b>Tarefa</b><small>Ligada a uma Feira</small></button>
    <button data-quick-kind="requirement"><span>📋</span><b>Requisito</b><small>Ligado a uma Feira</small></button>
    <button data-quick-kind="travel"><span>✈️</span><b>Viagem</b><small>Voo / carro</small></button>
    <button data-quick-kind="cost"><span>💶</span><b>Custo</b><small>Adjudicado ou gasto</small></button>
    <button data-quick-kind="file"><span>🗂️</span><b>Ficheiro</b><small>Anexo rápido</small></button>
  </div>`);
    $$('[data-quick-kind]').forEach(
      (b) =>
        (b.onclick = async () => {
          const kind = b.dataset.quickKind;
          closeModal();
          if (kind === 'fair') return editFair();
          if (kind === 'project') return quickProject();
          if (kind === 'worker') return editWorker();
          if (kind === 'supplier') return editSupplier();
          if (kind === 'task') return quickPointGlobal('task');
          if (kind === 'requirement') return quickPointGlobal('requirement');
          if (kind === 'travel') return quickTravelGlobal();
          if (kind === 'cost') return quickCostGlobal();
          if (kind === 'file') return go('files');
        }),
    );
  }

  async function quickProject() {
    const fairs = (await records('fair', { archived: 'all' })).filter(fairActive);
    if (!fairs.length) {
      toast('Cria primeiro uma Feira.');
      return editFair();
    }
    modal(
      `<div class="modal-head"><h3>Novo Projeto / Stand</h3><button class="btn" data-close>Fechar</button></div><form id="qpForm" class="form"><label class="full">Feira<select
        id="qpFair">${selectOptions(fairs, '', (x) => x.name, 'Selecionar Feira')}</select></label><label>Projeto / Stand<input id="qpName" required></label><label>Cliente<input
        id="qpClient"></label><label>Hall<input id="qpHall"></label><label>N.º Stand<input id="qpStand"></label><div class="modal-actions full"><button type="button" class="btn"
        data-close>Cancelar</button><button class="btn primary">Criar</button></div></form>`,
    );
    $('#qpForm').onsubmit = async (e) => {
      e.preventDefault();
      const fairId = $('#qpFair').value;
      if (!fairId) return toast('Seleciona uma Feira.');
      await api('/records/project', {
        method: 'POST',
        json: {
          fairId,
          projectName: $('#qpName').value.trim(),
          client: $('#qpClient').value.trim(),
          hall: $('#qpHall').value.trim(),
          stand: $('#qpStand').value.trim(),
        },
      });
      closeModal();
      toast('Projeto criado');
    };
  }
  async function quickPointGlobal(type) {
    const fairs = (await records('fair', { archived: 'all' })).filter(fairActive);
    if (!fairs.length) {
      toast('Cria primeiro uma Feira.');
      return;
    }
    const label = type === 'task' ? 'Tarefa' : 'Requisito';
    modal(
      `<div class="modal-head"><h3>Novo ${label}</h3><button class="btn" data-close>Fechar</button></div><form id="qpointForm" class="form"><label class="full">Feira<select
        id="qpointFair">${selectOptions(fairs, '', (x) => x.name, 'Selecionar Feira')}</select></label><label class="full">${label}<input id="qpointTitle" required></label><label>Prazo<input
        id="qpointDue" type="date"></label><label>Estado<select
        id="qpointState">${(type === 'task' ? ['Por fazer', 'Em curso', 'Concluído'] : ['Por tratar', 'Em curso', 'Concluído', 'Não aplicável']).map((x) => `<option>${x}</option>`).join('')}</select>
        </label><label class="full">Notas<textarea id="qpointNotes" rows="2"></textarea></label><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button
        class="btn primary">Criar</button></div></form>`,
    );
    $('#qpointForm').onsubmit = async (e) => {
      e.preventDefault();
      const fairId = $('#qpointFair').value;
      if (!fairId) return toast('Seleciona uma Feira.');
      await api('/records/' + type, {
        method: 'POST',
        json: {
          fairId,
          title: $('#qpointTitle').value.trim(),
          due: $('#qpointDue').value,
          state: $('#qpointState').value,
          notes: $('#qpointNotes').value.trim(),
        },
      });
      closeModal();
      toast(`${label} criado`);
    };
  }
  async function quickTravelGlobal() {
    const fairs = (await records('fair', { archived: 'all' })).filter(fairActive);
    if (!fairs.length) return toast('Cria primeiro uma Feira.');
    const workers = (await records('worker', { archived: 'all' })).filter((x) => !x.archived);
    modal(
      `<div class="modal-head"><h3>Nova viagem</h3><button class="btn" data-close>Fechar</button></div><form id="qtForm" class="form"><label>Feira<select
        id="qtFair">${selectOptions(fairs, '', (x) => x.name, 'Selecionar Feira')}</select></label><label>Tipo<select id="qtType"><option>Voo Ida</option><option>Voo Volta</option>
        <option>Aluguer de Carro</option></select></label><label>Data<input id="qtDate" type="date"></label><label>Companhia / Empresa<input id="qtCompany"></label><label
        class="full">Trabalhadores<div
        class="bulk-list ` +
        `compact">${workers.map((w) => `<label><input type="checkbox" value="${esc(w.id)}"> <span><b>${esc(w.name)}</b><small>${esc(w.role || '')}</small></span></label>`).join('')}</div>
        </label><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Criar</button></div></form>`,
    );
    $('#qtForm').onsubmit = async (e) => {
      e.preventDefault();
      const fairId = $('#qtFair').value;
      if (!fairId) return toast('Seleciona uma Feira.');
      const ids = $$('#qtForm .bulk-list input:checked').map((x) => x.value),
        passengerStatus = {};
      ids.forEach((id) => (passengerStatus[id] = 'Por tratar'));
      await api('/records/travel', {
        method: 'POST',
        json: {
          fairId,
          type: $('#qtType').value,
          date: $('#qtDate').value,
          company: $('#qtCompany').value.trim(),
          workerIds: ids,
          passengerStatus,
        },
      });
      closeModal();
      toast('Viagem criada');
    };
  }
  async function quickCostGlobal(preferredFairId = '') {
    const [fairs, suppliers, budgets] = await Promise.all([
        records('fair', { archived: 'all' }),
        records('supplier', { archived: 'all' }),
        records('budget', { archived: 'all' }),
      ]),
      active = fairs.filter(fairActive);
    if (!active.length) return toast('Cria primeiro uma Feira.');
    const categories = (fid) =>
      [
        ...new Set(
          budgets
            .filter((x) => String(x.fairId) === String(fid) && String(x.category || '').trim())
            .map((x) => String(x.category).trim()),
        ),
      ].sort((a, b) => a.localeCompare(b, 'pt'));
    const categoryOptions = (fid) => {
      const xs = categories(fid);
      return `<option
        value="">${xs.length ? 'Selecionar categoria orçamentada' : 'Sem categorias orçamentadas'}</option>${xs.map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join('')}<option
        value="__other__">Outra categoria…</option>`;
    };
    modal(
      `<div class="modal-head"><h3>Novo custo</h3><button class="btn" data-close>Fechar</button></div><form id="qcForm" class="form"><label>Feira<select
        id="qcFair">${selectOptions(active, preferredFairId, (x) => x.name, 'Selecionar Feira')}</select></label><label>Fase<select id="qcStage"><option>Adjudicado</option><option>Gasto</option>
        </select></label><label>Categoria<select id="qcCat">${categoryOptions(preferredFairId || '')}</select><input id="qcCatOther" class="hidden"
        placeholder="Outra categoria"></label><label>Valor<input id="qcAmount" type="number" min="0" step="0.01" required></label><label>Fornecedor<select id="qcSupplier">${selectOptions(
          suppliers.filter((x) => !x.archived),
          '',
          (x) => x.name,
          'Sem fornecedor',
        )}</select></label><label>Descrição<input id="qcDesc"></label><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button
        class="btn primary">Criar</button></div></form>`,
    );
    const syncCats = () => {
      $('#qcCat').innerHTML = categoryOptions($('#qcFair').value);
      $('#qcCatOther').classList.add('hidden');
      $('#qcCatOther').value = '';
    };
    $('#qcFair').onchange = syncCats;
    $('#qcCat').onchange = () =>
      $('#qcCatOther').classList.toggle('hidden', $('#qcCat').value !== '__other__');
    if (preferredFairId) syncCats();
    $('#qcForm').onsubmit = async (e) => {
      e.preventDefault();
      const fairId = $('#qcFair').value;
      if (!fairId) return toast('Seleciona uma Feira.');
      const category =
        $('#qcCat').value === '__other__' ? $('#qcCatOther').value.trim() : $('#qcCat').value.trim();
      if (!category) return toast('Seleciona ou indica uma categoria.');
      const supplierId = $('#qcSupplier').value,
        s = suppliers.find((x) => String(x.id) === String(supplierId));
      await api('/records/cost', {
        method: 'POST',
        json: {
          fairId,
          costStage: $('#qcStage').value,
          category,
          amount: Number($('#qcAmount').value) || 0,
          supplierId,
          vendor: s?.name || '',
          description: $('#qcDesc').value.trim(),
        },
      });
      closeModal();
      toast('Custo criado');
      if (preferredFairId && getCurrent() === 'fairs') openFairDetail(fairId);
    };
  }
  async function openGlobalSearch() {
    const [{ bindPaletteKeyboard }, { debounce, searchResultPresentation, commandMatches }] =
      await Promise.all([loadUiModule('dailyUx'), loadUiModule('searchUi')]);
    const types = [
      'fair',
      'project',
      'worker',
      'supplier',
      'travel',
      'cost',
      'invoice',
      'rfq',
      'document',
      'fair_transport_doc',
      'fair_checklist',
      'truck',
      'accommodation',
      'note',
    ];
    const labels = {
      fair: 'Feira',
      project: 'Projeto',
      worker: 'Trabalhador',
      supplier: 'Fornecedor',
      travel: 'Viagem',
      cost: 'Custo',
      invoice: 'Fatura',
      rfq: 'Pedido',
      document: 'Documento',
      fair_transport_doc: 'Doc. Transporte',
      fair_checklist: 'Item Carga',
      truck: 'Camião',
      accommodation: 'Hotel',
      note: 'Nota',
    };
    const favs = favoritePages().filter((x) => x !== 'templates'),
      recents = recentPages().filter((x) => x !== 'templates' && !favs.includes(x)),
      recentItems = recentEntities();
    const pageButton = (p) => `<button data-search-page="${p}">${esc(titles[p] || p)}</button>`;
    modal(
      `<div class="modal-head"><div><h3>Pesquisa global</h3><small>Pesquisa no servidor local sem carregar a base inteira para o ecrã.</small></div><button class="btn" data-close>Fechar</button>
        </div><input id="globalQ" class="global-search-input" autofocus placeholder="Pesquisa ou escreve uma ação…"><div class="global-search-hint">
        <span>Usa ↑ ↓ para navegar e Enter para abrir</span><span><kbd>Ctrl K</kbd> pesquisar · <kbd>Alt N</kbd> criar</span></div><div id="globalShortcuts"
        class="global-shortcuts">` +
        `${favs.length ? `<div><b>★ Favoritos</b>${favs.map(pageButton).join('')}</div>` : ''}${recents.length ? `<div><b>Páginas recentes</b>${recents.map(pageButton).join('')}</div>` : ''}${
          recentItems.length
            ? `<div><b>Registos recentes</b>${recentItems
                .slice(0, 6)
                .map(
                  (x) =>
                    `<button data-recent-type="${esc(x.type)}" data-recent-id="${esc(x.id)}">${esc(x.label)}</button>`,
                )
                .join('')}</div>`
            : ''
        }</div><div id="globalResults" class="global-results"><div class="empty">${favs.length || recents.length ? 'Pesquisa acima ou usa os atalhos.' : 'Começa a escrever para pesquisar.'}</div>
        </div>`,
    );
    $$('[data-search-page]').forEach(
      (b) =>
        (b.onclick = () => {
          closeModal();
          go(b.dataset.searchPage);
        }),
    );
    $$('[data-recent-type]').forEach(
      (b) => (b.onclick = () => openSearchResult(b.dataset.recentType, b.dataset.recentId)),
    );
    const createCommands = [
        { label: 'Nova Feira', terms: 'nova feira criar feira', run: () => editFair() },
        { label: 'Novo Trabalhador', terms: 'novo trabalhador criar trabalhador', run: () => editWorker() },
        {
          label: 'Novo Projeto / Stand',
          terms: 'novo projeto stand criar projeto',
          run: () => quickProject(),
        },
        {
          label: 'Nova Tarefa',
          terms: 'nova tarefa criar tarefa ponto',
          run: () => quickPointGlobal('task'),
        },
        {
          label: 'Novo Requisito',
          terms: 'novo requisito criar requisito ponto',
          run: () => quickPointGlobal('requirement'),
        },
        { label: 'Nova Viagem', terms: 'nova viagem criar viagem voo carro', run: () => quickTravelGlobal() },
        {
          label: 'Novo Custo',
          terms: 'novo custo criar custo financeiro gasto adjudicado',
          run: () => quickCostGlobal(),
        },
      ],
      commands = [
        ...(getUser()?.role === 'viewer' ? [] : createCommands),
        {
          label: 'Planeamento',
          terms: 'planeamento agenda calendario hoje atrasados',
          run: () => go('planning'),
        },
        { label: 'Feiras', terms: 'feiras operacao eventos', run: () => go('fairs') },
        {
          label: 'Equipa & Disponibilidade',
          terms: 'equipa trabalhadores disponibilidade conflitos',
          run: () => go('team'),
        },
        { label: 'Alertas', terms: 'alertas automacoes prioridades', run: () => go('alerts') },
        {
          label: 'Dados',
          terms: 'dados caixa entrada importar ficheiros migracao qualidade',
          run: () => go('data'),
        },
        { label: 'Análises', terms: 'analises relatorios previsoes custos', run: () => go('reports') },
        { label: 'Definições', terms: 'definicoes configuracao settings', run: () => go('settings') },
      ];
    let seq = 0,
      lastResults = [];
    const paint = debounce(async () => {
      const input = $('#globalQ'),
        host = $('#globalResults'),
        shortcuts = $('#globalShortcuts');
      if (!input || !host) return;
      const my = ++seq,
        q = input.value.trim().toLowerCase();
      if (shortcuts) shortcuts.style.display = q.length >= 2 ? 'none' : '';
      if (q.length < 2) {
        host.innerHTML = '<div class="empty">Escreve pelo menos 2 caracteres.</div>';
        lastResults = [];
        return;
      }
      const cmd = commands.filter((x) => commandMatches(x, q));
      host.innerHTML = '<div class="search-loading">A pesquisar…</div>';
      let items = [];
      try {
        items =
          (
            await api(
              `/search?q=${encodeURIComponent(q)}&types=${encodeURIComponent(types.join(','))}&limit=60`,
            )
          ).items || [];
      } catch (e) {
        if (my !== seq) return;
        host.innerHTML = `<div class="empty bad">${esc(e.message)}</div>`;
        return;
      }
      if (my !== seq || $('#globalQ') !== input || $('#globalResults') !== host) return;
      lastResults = items;
      host.innerHTML =
        cmd
          .map(
            (x, i) =>
              `<button class="global-result command-result" data-command="${i}"><span>Ação</span><div><b>${esc(x.label)}</b><small>Executar comando</small></div><i>↵</i></button>`,
          )
          .join('') +
        items
          .map(({ type, item }, i) => {
            const p = searchResultPresentation(type, item, { fmtDate, euro });
            return `<button class="global-result" data-search-index="${i}"><span>${esc(labels[type] || type)}</span><div><b>${esc(p.title || 'Resultado')}</b><small>${esc(p.meta || '')}</small></div>
              <i>→</i></button>`;
          })
          .join('');
      if (!cmd.length && !items.length) host.innerHTML = '<div class="empty">Sem resultados.</div>';
      $$('[data-command]').forEach(
        (b) =>
          (b.onclick = () => {
            const x = cmd[Number(b.dataset.command)];
            closeModal();
            x?.run();
          }),
      );
      $$('[data-search-index]').forEach(
        (b) =>
          (b.onclick = () => {
            const x = lastResults[Number(b.dataset.searchIndex)];
            if (x?.item?.id) openSearchResult(x.type, x.item.id, { [x.type]: [x.item] });
          }),
      );
    }, 60);
    $('#globalQ').oninput = paint;
    bindPaletteKeyboard($('#globalQ'), $('#globalResults'));
    setTimeout(() => $('#globalQ')?.focus(), 10);
  }

  async function openSearchResult(type, id, cache = {}) {
    const x =
      (cache[type] || []).find((r) => String(r.id) === String(id)) ||
      (await api('/records/' + encodeURIComponent(type) + '/' + encodeURIComponent(id))).item;
    rememberEntity(
      type,
      id,
      x.name || x.projectName || x.title || x.number || x.type || id,
      [x.city, x.client, x.role, x.company, x.ref, x.hotel].filter(Boolean).join(' · '),
    );
    closeModal();
    if (type === 'fair') {
      await go('fairs');
      return openFairDetail(id);
    }
    if (type === 'worker') {
      await go('workers');
      return workerProfile(id);
    }
    if (type === 'supplier') {
      await go('suppliers');
      return supplierProfile(id);
    }
    if (type === 'note') {
      const m = await import('./notes-pad.js');
      return m.openNotesPadModal({ $, $$, esc, fmtDate, api, records, modal, closeModal, toast }, '', id);
    }
    if (['fair_transport_doc', 'fair_checklist', 'truck', 'accommodation'].includes(type)) {
      const fairId = x.fairId || '';
      if (fairId) {
        await go('fairs');
        await openFairDetail(fairId);
        const jumpId = {
          fair_transport_doc: 'fairSecTransport',
          truck: 'fairSecTransport',
          accommodation: 'fairSecStay',
        }[type];
        const sec = document.getElementById(jumpId),
          el =
            (type === 'truck' &&
              document.querySelector(`[data-fair-truck="${CSS.escape(id)}"]`)?.closest('[data-leg]')) ||
            sec;
        if (sec) sec.classList.remove('fair-empty-section');
        if (el) {
          revealFairElement(el);
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        return;
      }
    }
    const page =
      {
        project: 'projects',
        travel: 'travel',
        cost: 'cost',
        invoice: 'invoice',
        rfq: 'rfq',
        document: 'documents',
      }[type] || 'dashboard';
    await go(page);
    const fairId = x.fairId || '';
    if (fairId && confirm('Abrir também a Feira associada?')) openFairDetail(fairId);
  }
  async function renderFleet() {
    const [fairs, trucks, docs] = await Promise.all([
      records('fair', { archived: 'all' }),
      records('truck', { archived: 'all' }),
      records('fair_transport_doc', { archived: 'all' }),
    ]);
    const activeFairs = fairs.filter(fairActive);
    const fMap = new Map(fairs.map((f) => [String(f.id), f]));
    const activeTrucks = trucks.filter((t) => !t.archived);
    const quotes = docs.filter((d) => !d.archived && d.docType === 'freight_quote');
    const claims = docs.filter((d) => !d.archived && d.docType === 'cargo_claim');

    $('#view').innerHTML = `
    <div class="page-head">
      <div>
        <h3>🚚 Central de Transportes</h3>
        <p>Gestão integrada de Camiões, Simulador 2D de LDM / Cubagem, Cotações de Frete (Exportação/Importação) e Danos de Carga (CMR).</p>
      </div>
      <div class="actions fleet-actions">
        <select id="transportFairSelect">
          <option value="">Selecionar Feira (${__pl(activeFairs.length, 'ativa', 'ativas')})…</option>
          ${activeFairs.map((f) => `<option value="${esc(f.id)}">${esc(f.name)} (${esc(f.city || '')})</option>`).join('')}
        </select>
        <button class="btn primary" id="openFleetBtn">📅 Cronograma de Frotas</button>
        <button class="btn" id="openGlobalLdmBtn">📐 Calculador 2D LDM</button>
        <button class="btn" id="openGlobalQuotesBtn">💶 Cotações de Frete (${quotes.length})</button>
        <button class="btn" id="openGlobalClaimsBtn">⚠️ Danos CMR (${claims.length})</button>
      </div>
    </div>
    <div id="areaOverviewHost"></div>
    <div class="grid four fleet-kpis">
      <div class="card kpi" id="openFleetCenterBtn">
        <span>📅 Cronograma de Frotas</span>
        <strong>${__pl(activeTrucks.length, 'Camião', 'Camiões')}</strong>
        <small>Ver linhas temporais e trânsitos entre feiras →</small>
      </div>
      <div class="card kpi" id="cardOpenLdm">
        <span>📐 Simulador 2D de LDM & Carga</span>
        <strong>Planta 2D (C×L×A)</strong>
        <small>Calcular metros de chão e estiva de paletes →</small>
      </div>
      <div class="card kpi" id="cardOpenQuotes">
        <span>💶 Cotações de Frete</span>
        <strong>${__pl(quotes.length, 'Proposta', 'Propostas')}</strong>
        <small>1 FTL / Grupagem · Exportação & Importação →</small>
      </div>
      <div class="card kpi" id="cardOpenClaims">
        <span>⚠️ Danos de Carga & CMR</span>
        <strong>${__pl(claims.length, 'Registo', 'Registos')}</strong>
        <small>Reservas CMR e autos de não-conformidade →</small>
      </div>
    </div>

    <div class="card fleet-trucks">
      <div class="section-head">
        <h4>🚛 Camiões & Transportes Registados nas Feiras (${activeTrucks.length})</h4>
      </div>
      ${
        activeTrucks.length
          ? `<div class="table">
        <div class="row head">
          <span>Feira</span><span>Transportadora / Viatura</span><span>Matrícula / Motorista</span><span>Partida → Retorno</span><span>Estado / Valor</span><span>Ações</span>
        </div>
        ${activeTrucks
          .map((t) => {
            const f = fMap.get(String(t.fairId)) || {};
            const isAdj = t.status === 'Adjudicado';
            return `<div class="row">
            <div><b>${esc(f.name || 'Sem feira')}</b><br><small class="muted">${esc([f.city, f.country].filter(Boolean).join(' · '))}</small></div>
            <div><b>${esc(t.company || t.name || 'Camião')}</b><br><small class="muted">${esc(t.cargoType || t.vehicleType || 'TIR 13.6m')}</small></div>
            <div><code class="tag">${esc(t.plate || 'S/ matr.')}</code><br><small class="muted">${esc(t.driver || '—')}</small></div>
            <div><small>📤 ${fmtDate(t.departureDate || t.date)}<br>📥 ${fmtDate(t.returnDate || t.unloadDate)}</small></div>
            <div>
              <span class="tag ${isAdj ? 'ok' : 'warn'}">${esc(t.status || 'Planeado')}</span>
              ${Number(t.costAmount) > 0 ? `<br><b>${euro(t.costAmount)}</b>` : ''}
            </div>
            <div class="fleet-row-actions">
              ${
                t.fairId
                  ? `<button class="btn compact" data-tr-ldm="${esc(t.fairId)}" data-tr-id="${esc(t.id)}">📐 LDM</button>` +
                    `<button class="btn compact" data-tr-quotes="${esc(t.fairId)}">💶 Frete</button><button class="btn compact" data-tr-fair="${esc(t.fairId)}">Feira →</button>`
                  : ''
              }
            </div>
          </div>`;
          })
          .join('')}
      </div>`
          : `<div class="empty">Ainda não existem camiões registados nas feiras. Abre uma Feira ou usa o Calculador 2D de LDM acima para simular a carga.</div>`
      }
    </div>
  `;

    const getSelectedFairId = () => $('#transportFairSelect')?.value || activeFairs[0]?.id || '';
    const openTimeline = async () => {
      const m = await import('./fleet-timeline-ui.js');
      m.openFleetTimelineModal(getSelectedFairId(), {
        $,
        $$,
        esc,
        fmtDate,
        api,
        modal,
        closeModal,
        toast,
        goScoped,
      });
    };
    const openLdm = async (fid = '', tid = '') => {
      const m = await import('./fair-cargo-planner.js');
      m.openCargoPlannerModal(fid || getSelectedFairId(), tid, fairData, {
        $,
        $$,
        esc,
        api,
        modal,
        closeModal,
        toast,
        openFairDetail,
      });
    };
    const openQuotes = async (fid = '') => {
      const targetFid = fid || getSelectedFairId();
      const m = await import('./freight-quotes-ui.js');
      m.openFreightQuotesModal(targetFid, fairData, {
        $,
        $$,
        esc,
        euro,
        fmtDate,
        api,
        modal,
        closeModal,
        toast,
        openFairDetail,
      });
    };
    const openClaims = async (fid = '') => {
      const targetFid = fid || getSelectedFairId();
      if (!targetFid) return toast('Cria primeiro uma Feira ativa para registar danos de carga.');
      const m = await import('./cargo-damage-claims.js');
      m.openCargoDamageClaimsModal(targetFid, '', fairData, {
        $,
        $$,
        esc,
        euro,
        fmtDate,
        api,
        modal,
        closeModal,
        toast,
        openFairDetail,
      });
    };

    $('#openFleetBtn').onclick = openTimeline;
    $('#openFleetCenterBtn').onclick = openTimeline;
    $('#openGlobalLdmBtn').onclick = () => openLdm();
    $('#cardOpenLdm').onclick = () => openLdm();
    $('#openGlobalQuotesBtn').onclick = () => openQuotes();
    $('#cardOpenQuotes').onclick = () => openQuotes();
    $('#openGlobalClaimsBtn').onclick = () => openClaims();
    $('#cardOpenClaims').onclick = () => openClaims();

    $$('[data-tr-ldm]').forEach((b) => (b.onclick = () => openLdm(b.dataset.trLdm, b.dataset.trId)));
    $$('[data-tr-quotes]').forEach((b) => (b.onclick = () => openQuotes(b.dataset.trQuotes)));
    $$('[data-tr-fair]').forEach(
      (b) =>
        (b.onclick = async () => {
          const fid = b.dataset.trFair;
          await go('fairs');
          openFairDetail(fid);
        }),
    );
    renderTransportOverview($('#areaOverviewHost'), ctx);
  }
  async function renderCargoClaims() {
    $('#view').innerHTML =
      `<div class="page-head"><div><h3>Danos de Carga & Sinistros (CMR)</h3><p>Registo e emissão de autos formais de não-conformidade e quebras no transporte.</p></div><div class="actions"><button
        class="btn primary" id="openClaimsBtn">⚠️ Abrir Registo de Danos</button></div></div><div class="empty helpful" style="padding:40px 20px;text-align:center">
        <h4>⚠️ Registo de Não-Conformidades & Danos de Carga</h4><p
        style="margin:8px 0 16px;color:#64748b">Regista danos em transporte, reservas no documento CMR e gera o auto formal com 1 clique.</p><button class="btn primary"
        id="openClaimsCenterBtn">Abrir Danos de Transporte</button></div>`;
    const open = async () => {
      const fairs = (await records('fair', { archived: 'all' })).filter(fairActive);
      if (!fairs.length) return toast('Cria primeiro uma Feira ativa para registar danos de carga.');
      if (fairs.length === 1) {
        const m = await import('./cargo-damage-claims.js');
        return m.openCargoDamageClaimsModal(fairs[0].id, '', fairData, {
          $,
          $$,
          esc,
          euro,
          fmtDate,
          api,
          modal,
          closeModal,
          toast,
          openFairDetail,
        });
      }
      modal(fairPickerHtml('⚠️ Danos de Carga & Sinistros (CMR)', fairs, 'data-pick-claims-fair', '⚠️'));
      $$('[data-pick-claims-fair]').forEach(
        (b) =>
          (b.onclick = async () => {
            const fid = b.dataset.pickClaimsFair;
            closeModal();
            const m = await import('./cargo-damage-claims.js');
            m.openCargoDamageClaimsModal(fid, '', fairData, {
              $,
              $$,
              esc,
              euro,
              fmtDate,
              api,
              modal,
              closeModal,
              toast,
              openFairDetail,
            });
          }),
      );
    };
    $('#openClaimsBtn').onclick = open;
    $('#openClaimsCenterBtn').onclick = open;
    open();
  }
  async function renderFieldLeadPage() {
    $('#view').innerHTML =
      `<div class="page-head"><div><h3>Painel do Encarregado de Terreno</h3><p>Modo "Dia de Montagem / Obra" para acompanhamento no local.</p></div><div class="actions"><button class="btn primary"
        id="openFieldBtn">👷 Abrir Painel de Terreno</button></div></div><div class="empty helpful" style="padding:40px 20px;text-align:center"><h4>👷 Painel do Encarregado de Terreno</h4><p
        style="margin:8px 0 16px;color:#64748b">Acesso direto ao controlo diário de cais, camiões agendados, equipa e checklist operacional.</p><button class="btn primary"
        id="openFieldCenterBtn">Abrir Modo Terreno</button></div>`;
    const open = async () => {
      const m = await import('./field-lead-dashboard.js');
      m.openFieldLeadFromHeader({
        $,
        $$,
        esc,
        fmtDate,
        api,
        records,
        recentEntities,
        getCurrent,
        fairData,
        modal,
        closeModal,
        toast,
        openFairDetail,
      });
    };
    $('#openFieldBtn').onclick = open;
    $('#openFieldCenterBtn').onclick = open;
    open();
  }
  async function renderSubcontractorsPage() {
    $('#view').innerHTML =
      `<div class="page-head"><div><h3>Mapa de Horas de Subcontratados</h3><p>Registo de subcontratados, dias de presença e folha de assinaturas no local.</p></div><div class="actions"><button
        class="btn primary" id="openSubBtn">⏱️ Abrir Mapa de Horas</button></div></div><div class="empty helpful" style="padding:40px 20px;text-align:center">
        <h4>⏱️ Mapa de Horas de Subcontratados</h4><p
        style="margin:8px 0 16px;color:#64748b">Identifica o subcontratado, aponta os dias e imprime a folha para o responsável no local recolher as assinaturas.</p><button class="btn primary"
        id="openSubCenterBtn">Abrir Folha de Subcontratados</button></div>`;
    const open = async () => {
      const fairs = (await records('fair', { archived: 'all' })).filter(fairActive);
      if (!fairs.length) return toast('Cria primeiro uma Feira ativa para abrir o Mapa de Horas.');
      if (fairs.length === 1) {
        const m = await import('./subcontractor-timesheet.js');
        return m.openSubcontractorTimesheetModal(fairs[0].id, fairData, {
          $,
          $$,
          esc,
          fmtDate,
          api,
          modal,
          closeModal,
          toast,
          openFairDetail,
        });
      }
      modal(fairPickerHtml('⏱️ Mapa de Horas de Subcontratados', fairs, 'data-pick-sub-fair', '⏱️'));
      $$('[data-pick-sub-fair]').forEach(
        (b) =>
          (b.onclick = async () => {
            const fid = b.dataset.pickSubFair;
            closeModal();
            const m = await import('./subcontractor-timesheet.js');
            m.openSubcontractorTimesheetModal(fid, fairData, {
              $,
              $$,
              esc,
              fmtDate,
              api,
              modal,
              closeModal,
              toast,
              openFairDetail,
            });
          }),
      );
    };
    $('#openSubBtn').onclick = open;
    $('#openSubCenterBtn').onclick = open;
    open();
  }
  return {
    openQuickCreate,
    quickCostGlobal,
    openGlobalSearch,
    renderFleet,
    renderCargoClaims,
    renderFieldLeadPage,
    renderSubcontractorsPage,
  };
}
