import { askText } from './ask-dialog.js';
export function createTemplatesPage(ctx) {
  const {
    $,
    $$,
    d0,
    daysBetween,
    isoDay,
    addDays,
    loadUiModule,
    fairData,
    fairBounds,
    assignmentIds,
    api,
    toast,
    records,
    unique,
    esc,
    paintOnInput,
    modal,
    closeModal,
    go,
    openFairDetail,
  } = ctx;
  function dayDelta(base, dateValue) {
    const a = d0(base),
      b = d0(dateValue);
    return a && b ? daysBetween(a, b) : null;
  }
  function dateFromDelta(base, delta) {
    return delta == null || !base ? '' : isoDay(addDays(d0(base), Number(delta) || 0));
  }
  async function saveFairAsTemplate(fid) {
    const { normalizeStaffingNeeds } = await loadUiModule('staffingPlanning');
    const d = await fairData(fid),
      f = d.fair,
      base = f.eventStart || f.buildStart || fairBounds(f).start;
    const suggested = `${f.name || 'Feira'} · Modelo`;
    const name = await askText('Nome do modelo:', suggested);
    if (!name) return;
    const category = (await askText('Categoria do modelo:', 'Geral')) || 'Geral';
    const template = {
      name,
      kind: 'fair',
      category,
      version: 1,
      sourceFairId: fid,
      updatedAt: new Date().toISOString(),
      base: { city: f.city || '', country: f.country || '', venue: f.venue || '', notes: f.notes || '' },
      phaseOffsets: {},
    };
    for (const k of [
      'anticipationStart',
      'anticipationEnd',
      'buildStart',
      'buildEnd',
      'eventStart',
      'eventEnd',
      'dismantleStart',
      'dismantleEnd',
    ])
      template.phaseOffsets[k] = dayDelta(base, f[k]);
    template.projects = d.project.map((x) => ({
      projectName: x.projectName || x.name || '',
      client: x.client || '',
      hall: x.hall || '',
      stand: x.stand || '',
      notes: x.notes || '',
    }));
    template.tasks = d.task.map((x) => ({
      title: x.title || '',
      dueDelta: dayDelta(base, x.due),
      notes: x.notes || '',
    }));
    template.requirements = d.requirement.map((x) => ({
      title: x.title || '',
      dueDelta: dayDelta(base, x.due),
      notes: x.notes || '',
    }));
    template.budgets = d.budget.map((x) => ({
      category: x.category || '',
      amount: Number(x.amount || 0),
      projectName: d.project.find((p) => String(p.id) === String(x.projectId))?.projectName || '',
    }));
    template.contacts = d.contact.map((x) => ({
      name: x.name || '',
      role: x.role || '',
      phone: x.phone || '',
      email: x.email || '',
    }));
    template.staffingNeeds = normalizeStaffingNeeds(f.staffingNeeds);
    template.teamWorkerIds = assignmentIds(d.fair_team, fid);
    await api('/records/template', { method: 'POST', json: template });
    toast('Modelo criado a partir da Feira');
  }
  async function renderTemplates(scope = null) {
    const opt = scope?.signal ? { signal: scope.signal } : {},
      [{ normalizeStaffingNeeds }, workspace] = await Promise.all([
        loadUiModule('staffingPlanning'),
        api('/ui/workspace/templates', opt),
      ]);
    if (scope && !scope.active()) return;
    const { templates = [] } = workspace,
      cats = unique(templates.map((x) => x.category || 'Geral')).sort();
    $('#view').innerHTML = `<div class="page-head"><div><h3>Modelos</h3>
        <p>Estruturas reutilizáveis com categorias e controlo de versão.</p></div><button class="btn primary"
        id="newTemplate">+ Modelo simples</button></div><div class="toolbar"><input id="tplQ"
        placeholder="Pesquisar modelo..."><select id="tplCategory"><option
        value="">Todas as categorias</option>${cats.map((x) => `<option>${esc(x)}</option>`).join('')}</select>
        </div><div id="templateHost"></div>`;
    const paint = () => {
      const q = $('#tplQ').value.toLowerCase(),
        cat = $('#tplCategory').value,
        xs = templates.filter(
          (t) =>
            (!cat || (t.category || 'Geral') === cat) &&
            `${t.name || ''} ${t.category || ''} ${t.base?.city || ''}`.toLowerCase().includes(q),
        );
      $('#templateHost').innerHTML = `<div class="template-grid">${
        xs
          .map(
            (t) =>
              `<article class="template-card"><div>
          <span>${esc(t.category || 'Geral')} · v${Number(t.version || 1)}</span>
          <h4>${esc(t.name || 'Modelo')}</h4>
          <small>${esc([t.base?.city, t.base?.country, t.base?.venue].filter(Boolean).join(' · '))}</small>
          </div><div class="template-metrics">
          <span><b>${t.projects?.length || 0}</b> projetos</span><span><b>${t.tasks?.length || 0}</b> tarefas</span><span>` +
              `<b>${t.requirements?.length || 0}</b> requisitos</span><span><b>${t.teamWorkerIds?.length || 0}</b> equipa</span>` +
              `<span><b>${normalizeStaffingNeeds(t.staffingNeeds).reduce((n, x) => n + x.required, 0)}</b> necessidade</span>
          </div><div class="actions"><button class="btn primary"
          data-template-use="${esc(t.id)}">Criar Feira</button><button class="btn"
          data-template-copy="${esc(t.id)}">Duplicar</button><button class="btn"
          data-template-edit="${esc(t.id)}">Editar</button><button class="btn danger"
          data-template-del="${esc(t.id)}">Eliminar</button></div></article>`,
          )
          .join('') ||
        '<div ' +
          'class="empty helpful">Ainda sem modelos. Podes criar um modelo simples aqui ou abrir uma Feira e ' +
          'usar “Guardar modelo”.</div>'
      }</div>`;
      $$('[data-template-use]').forEach((b) => (b.onclick = () => applyFairTemplate(b.dataset.templateUse)));
      $$('[data-template-edit]').forEach(
        (b) => (b.onclick = () => editTemplateSimple(b.dataset.templateEdit)),
      );
      $$('[data-template-copy]').forEach(
        (b) => (b.onclick = () => duplicateTemplate(b.dataset.templateCopy)),
      );
      $$('[data-template-del]').forEach(
        (b) =>
          (b.onclick = async () => {
            if (confirm('Eliminar este modelo?')) {
              await api('/records/template/' + encodeURIComponent(b.dataset.templateDel), {
                method: 'DELETE',
              });
              renderTemplates();
            }
          }),
      );
    };
    $('#newTemplate').onclick = () => editTemplateSimple();
    paintOnInput($('#tplQ'), paint);
    $('#tplCategory').onchange = paint;
    paint();
  }
  async function duplicateTemplate(id) {
    const old = (await api('/records/template/' + encodeURIComponent(id))).item,
      data = {
        ...old,
        id: undefined,
        name: `${old.name || 'Modelo'} · Cópia`,
        version: 1,
        updatedAt: new Date().toISOString(),
      };
    delete data.createdAt;
    await api('/records/template', { method: 'POST', json: data });
    toast('Modelo duplicado');
    renderTemplates();
  }
  async function editTemplateSimple(id = '') {
    const { normalizeStaffingNeeds } = await loadUiModule('staffingPlanning');
    const old = id
      ? (await api('/records/template/' + encodeURIComponent(id))).item
      : {
          name: '',
          kind: 'fair',
          category: 'Geral',
          version: 1,
          base: {},
          tasks: [],
          requirements: [],
          budgets: [],
          contacts: [],
          staffingNeeds: [],
          teamWorkerIds: [],
        };
    modal(`<div class="modal-head"><h3>${id ? 'Editar modelo' : 'Novo modelo'}</h3><button class="btn" data-close>Fechar</button></div><form id="templateForm" class="form">
    <label class="full">Nome<input id="tplName" value="${esc(old.name || '')}"
      required></label><label>Categoria<input id="tplCategoryEdit"
      value="${esc(old.category || 'Geral')}"></label><label>Versão<input
      value="v${Number(old.version || 1)}" disabled></label><label>Cidade<input id="tplCity"
      value="${esc(old.base?.city || '')}"></label><label>País<input id="tplCountry"
      value="${esc(old.base?.country || '')}"></label><label>Recinto<input id="tplVenue"
      value="${esc(old.base?.venue || '')}"></label>
    <label class="full">Tarefas padrão <small>uma por linha</small><textarea id="tplTasks" rows="5">${esc((old.tasks || []).map((x) => x.title).join('\n'))}</textarea></label>
    <label class="full">Requisitos padrão <small>um por linha</small><textarea id="tplReqs" rows="5">${esc((old.requirements || []).map((x) => x.title).join('\n'))}</textarea></label>
    <label class="full">Necessidades de equipa <small>Formato: Função;Quantidade</small><textarea id="tplStaffing" rows="4">${esc(
      normalizeStaffingNeeds(old.staffingNeeds)
        .map((x) => `${x.role};${x.required}`)
        .join('\n'),
    )}</textarea></label>
    <label class="full">Categorias de orçamento <small>Formato: Categoria;Valor</small><textarea
      id="tplBudgets"
      rows="4">${esc((old.budgets || []).map((x) => `${x.category};${x.amount || 0}`).join('\n'))}</textarea></label>
    <div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`);
    $('#templateForm').onsubmit = async (e) => {
      e.preventDefault();
      const lines = (v) =>
          v
            .split(/\r?\n/)
            .map((x) => x.trim())
            .filter(Boolean),
        budgets = lines($('#tplBudgets').value).map((line) => {
          const [category, amount] = line.split(';');
          return {
            category: category?.trim() || '',
            amount: Number(String(amount || '0').replace(',', '.')) || 0,
          };
        });
      const staffingNeeds = normalizeStaffingNeeds(
          lines($('#tplStaffing').value).map((line) => {
            const [role, required] = line.split(';');
            return {
              role: role?.trim() || '',
              required: Number(String(required || '0').replace(',', '.')) || 0,
            };
          }),
        ),
        data = {
          ...old,
          name: $('#tplName').value.trim(),
          category: $('#tplCategoryEdit').value.trim() || 'Geral',
          kind: 'fair',
          version: id ? Number(old.version || 1) + 1 : 1,
          updatedAt: new Date().toISOString(),
          base: {
            ...(old.base || {}),
            city: $('#tplCity').value.trim(),
            country: $('#tplCountry').value.trim(),
            venue: $('#tplVenue').value.trim(),
          },
          tasks: lines($('#tplTasks').value).map((title) => ({ title })),
          requirements: lines($('#tplReqs').value).map((title) => ({ title })),
          staffingNeeds,
          budgets,
        };
      if (id) await api('/records/template/' + encodeURIComponent(id), { method: 'PATCH', json: data });
      else await api('/records/template', { method: 'POST', json: data });
      closeModal();
      toast('Modelo guardado');
      renderTemplates();
    };
  }
  async function chooseTemplateForFair() {
    const templates = await records('template', { archived: 'all' });
    if (!templates.length) {
      toast('Ainda não existem modelos.');
      return go('templates');
    }
    modal(
      `<div class="modal-head"><h3>Criar Feira a partir de modelo</h3><button class="btn"
        data-close>Fechar</button></div><div class="template-picker">${templates
          .map(
            (t) =>
              `<button
        data-pick-template="${esc(t.id)}"><b>${esc(t.name)}</b><small>${t.tasks?.length || 0} tarefas ` +
              `· ${t.requirements?.length || 0} requisitos · ${t.budgets?.length || 0} linhas de orçamento</small></button>`,
          )
          .join('')}</div>`,
    );
    $$('[data-pick-template]').forEach(
      (b) =>
        (b.onclick = () => {
          closeModal();
          applyFairTemplate(b.dataset.pickTemplate);
        }),
    );
  }
  async function applyFairTemplate(id) {
    const { normalizeStaffingNeeds } = await loadUiModule('staffingPlanning');
    const t = (await api('/records/template/' + encodeURIComponent(id))).item;
    modal(
      `<div class="modal-head"><h3>Nova Feira · ${esc(t.name || 'Modelo')}</h3><button class="btn"
        data-close>Fechar</button></div><form id="applyTemplate" class="form"><label
        class="full">Nome da nova Feira<input id="atName" required></label><label>Início da Feira<input
        id="atStart" type="date" required></label><label>Fim da Feira<input id="atEnd"
        type="date"></label><label class="full"><span>Copiar</span><div class="copy-options"><label><input
        type="checkbox" id="atProjects" checked> Projetos</label><label><input type="checkbox" id="atTasks"
        checked> Tarefas</label><label><input type="checkbox" id="atReqs"
        checked> Requisitos</label><label><input type="checkbox" id="atBudgets"
        checked> Orçamento</label><label><input type="checkbox" id="atContacts"
        checked> Contactos</label><label><input type="checkbox" id="atTeam"> Equipa habitual</label></div>
        </label><div class="modal-actions full"><button type="button" class="btn"
        data-close>Cancelar</button><button class="btn primary">Criar Feira</button></div></form>`,
    );
    $('#applyTemplate').onsubmit = async (e) => {
      e.preventDefault();
      const start = $('#atStart').value,
        end = $('#atEnd').value || dateFromDelta(start, t.phaseOffsets?.eventEnd ?? 2),
        f = {
          name: $('#atName').value.trim(),
          city: t.base?.city || '',
          country: t.base?.country || '',
          venue: t.base?.venue || '',
          notes: t.base?.notes || '',
          staffingNeeds: normalizeStaffingNeeds(t.staffingNeeds),
          state: 'Em Orçamentação',
          eventStart: start,
          eventEnd: end,
          isClosed: false,
        };
      for (const k of [
        'anticipationStart',
        'anticipationEnd',
        'buildStart',
        'buildEnd',
        'dismantleStart',
        'dismantleEnd',
      ])
        f[k] = dateFromDelta(start, t.phaseOffsets?.[k]);
      const created = (await api('/records/fair', { method: 'POST', json: f })).item,
        fid = created.id,
        projectIds = new Map();
      if ($('#atProjects').checked)
        for (const x of t.projects || []) {
          const p = (await api('/records/project', { method: 'POST', json: { ...x, fairId: fid } })).item;
          projectIds.set(x.projectName, p.id);
        }
      if ($('#atTasks').checked)
        for (const x of t.tasks || [])
          await api('/records/task', {
            method: 'POST',
            json: {
              fairId: fid,
              title: x.title,
              due: dateFromDelta(start, x.dueDelta),
              notes: x.notes || '',
              state: 'Por fazer',
            },
          });
      if ($('#atReqs').checked)
        for (const x of t.requirements || [])
          await api('/records/requirement', {
            method: 'POST',
            json: {
              fairId: fid,
              title: x.title,
              due: dateFromDelta(start, x.dueDelta),
              notes: x.notes || '',
              state: 'Por tratar',
            },
          });
      if ($('#atBudgets').checked)
        for (const x of t.budgets || [])
          await api('/records/budget', {
            method: 'POST',
            json: {
              fairId: fid,
              projectId: projectIds.get(x.projectName) || '',
              category: x.category,
              amount: Number(x.amount || 0),
            },
          });
      if ($('#atContacts').checked)
        for (const x of t.contacts || [])
          await api('/records/contact', { method: 'POST', json: { ...x, fairId: fid } });
      if ($('#atTeam').checked)
        for (const wid of t.teamWorkerIds || [])
          await api('/records/fair_team', { method: 'POST', json: { fairId: fid, workerId: wid } });
      closeModal();
      toast('Feira criada a partir do modelo');
      await go('fairs');
      openFairDetail(fid);
    };
  }
  return {
    saveFairAsTemplate,
    renderTemplates,
    duplicateTemplate,
    editTemplateSimple,
    chooseTemplateForFair,
    applyFairTemplate,
  };
}
