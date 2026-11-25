import { normalizeSearch, withSearch } from './search-index.js';
import { askText } from './ask-dialog.js';
import { __pl } from './fair-page/pl.js';
import { formatMoney } from './money/currency.js';
import { confirmDelete } from './delete-confirm.js';

export function createProjectsView(ctx) {
  const {
    $,
    $$,
    loadUiModule,
    records,
    uiFilter,
    setUiFilter,
    esc,
    paintOnInput,
    toast,
    api,
    go,
    fmtDate,
    modal,
    closeModal,
    selectOptions,
    openFairDetail,
    getUser,
    getCurrent,
    uploadAttachment,
    downloadAuth,
    openAuth,
    fairActive,
    setScope,
    pageActive,
    getActiveScope,
  } = ctx;

  async function editProject(id = '', fairId = '') {
    const [
      { projectEditModalHtml },
      { collectKnownClients, renderClientComboboxHtml, bindClientCombobox },
      fairs,
      allProjects,
      profiles,
      old,
      atts,
    ] = await Promise.all([
      loadUiModule('listTables'),
      import('./client-history-modal.js'),
      records('fair', { archived: 'all' }),
      records('project', { archived: 'all' }),
      records('client_profile', { archived: 'all' }).catch(() => []),
      id
        ? api('/records/project/' + encodeURIComponent(id)).then((x) => x.item)
        : Promise.resolve({ fairId }),
      id
        ? api('/attachments?entityType=project&entityId=' + encodeURIComponent(id))
            .then((x) => x.items || [])
            .catch(() => [])
        : Promise.resolve([]),
    ]);
    const knownClients = collectKnownClients(allProjects, profiles);
    const clientComboHtml = renderClientComboboxHtml({
      inputId: 'epClient',
      value: old.client || '',
      clients: knownClients,
      esc,
    });
    modal(
      projectEditModalHtml({
        id,
        fairs,
        old,
        atts,
        clientComboHtml,
        selectOptions,
        fairActive,
        esc,
      }),
    );
    bindClientCombobox($('#editProjectForm'));
    let remainingAtts = atts.slice();
    $$('[data-ep-dl]').forEach(
      (b) =>
        (b.onclick = () => downloadAuth('/attachments/' + encodeURIComponent(b.dataset.epDl) + '/download')),
    );
    $$('[data-ep-open]').forEach(
      (b) =>
        (b.onclick = () => openAuth('/attachments/' + encodeURIComponent(b.dataset.epOpen) + '/download')),
    );
    $$('[data-ep-del]').forEach(
      (b) =>
        (b.onclick = async () => {
          const attId = b.dataset.epDel;
          if (!confirm('Remover este anexo do projeto?')) return;
          await api('/attachments/' + encodeURIComponent(attId), { method: 'DELETE' });
          remainingAtts = remainingAtts.filter((a) => String(a.id) !== String(attId));
          old.hasPlanFile = remainingAtts.length > 0;
          old.planFileName = remainingAtts[0]?.file_name || '';
          if (id) {
            await api('/records/project/' + encodeURIComponent(id), {
              method: 'PATCH',
              json: { hasPlanFile: old.hasPlanFile, planFileName: old.planFileName },
            }).catch(() => {});
          }
          const chip = b.closest('.plan-file');
          const box = chip?.parentElement;
          chip?.remove();
          if (box && !box.children.length) box.remove();
          toast('Anexo removido');
          if (fairId || getCurrent() === 'fairs') openFairDetail(old.fairId || fairId);
          else renderProjects(getActiveScope());
        }),
    );
    $('#editProjectForm').onsubmit = async (e) => {
      e.preventDefault();
      const data = {
        ...old,
        fairId: $('#epFair').value,
        projectName: $('#epName').value.trim(),
        client: $('#epClient').value.trim(),
        hall: $('#epHall').value.trim(),
        stand: $('#epStand').value.trim(),
        archived: $('#epArchived')?.value === '1',
        notes: $('#epNotes').value.trim(),
      };
      if (!data.fairId || !data.projectName) return toast('Feira e nome do Projeto são obrigatórios.');
      let savedId = id;
      if (id) await api('/records/project/' + encodeURIComponent(id), { method: 'PATCH', json: data });
      else {
        const res = await api('/records/project', { method: 'POST', json: data });
        savedId = res?.item?.id || '';
      }
      const file = $('#epPlanFile')?.files?.[0];
      if (file && savedId && uploadAttachment) {
        await uploadAttachment(file, {
          entityType: 'project',
          entityId: savedId,
          fairId: data.fairId,
          projectId: savedId,
          category: 'Planta do Stand',
        });
        await api('/records/project/' + encodeURIComponent(savedId), {
          method: 'PATCH',
          json: { ...data, hasPlanFile: true, planFileName: file.name },
        });
      }
      closeModal();
      toast(file ? 'Projeto e Planta guardados' : 'Projeto guardado');
      if (fairId || getCurrent() === 'fairs') openFairDetail(data.fairId);
      else renderProjects();
    };
  }

  async function duplicateProject(id) {
    const old = (await api('/records/project/' + encodeURIComponent(id))).item,
      name = await askText(
        'Nome do projeto duplicado:',
        `${old.projectName || old.name || 'Projeto'} · Cópia`,
      );
    if (!name) return;
    const data = { ...old, id: undefined, projectName: name };
    delete data.createdAt;
    delete data.updatedAt;
    await api('/records/project', { method: 'POST', json: data });
    toast('Projeto duplicado');
    renderProjects();
  }

  async function renderProjects(scope = null) {
    scope = setScope(scope);
    const [
      { bulkActionBar, syncVisibleSelection, bindBulkSelection },
      { projectGroupsHtml, projectKpisHtml },
      { projectClientsViewHtml, openClientHistoryModal },
    ] = await Promise.all([
      loadUiModule('bulkTable'),
      loadUiModule('listTables'),
      import('./client-history-modal.js'),
    ]);
    const opt = scope?.signal ? { signal: scope.signal } : {},
      [p, f, plans, budgets, costs, profiles] = await Promise.all([
        records('project', { archived: 'all' }, opt),
        records('fair', { archived: 'all' }, opt),
        api('/attachments?entityType=project')
          .then((x) => x.items || [])
          .catch(() => []),
        records('budget', { archived: 'all' }, opt).catch(() => []),
        records('cost', { archived: 'all' }, opt).catch(() => []),
        records('client_profile', { archived: 'all' }, opt).catch(() => []),
      ]);
    if (!pageActive(scope)) return;
    const fmap = new Map(f.map((x) => [String(x.id), x])),
      planMap = new Map();
    for (const a of plans) {
      const k = String(a.entity_id ?? a.entityId ?? '');
      if (k && !planMap.has(k)) planMap.set(k, a);
    }
    for (const x of p)
      withSearch(x, x.projectName || x.name, x.client, fmap.get(String(x.fairId))?.name, x.hall, x.stand);
    const selected = new Set(),
      canEdit = getUser()?.role !== 'viewer';
    let groupBy = uiFilter('projectGroupBy', 'fair');
    const euro = ctx.euro || ((v) => formatMoney(v));
    $('#view').innerHTML = `<div class="page-head"><div><h3>Projetos / Stands</h3>
        <p>Agrupados por Feira ou por Cliente, com histórico de edições, plantas e arquivo.</p></div><div class="actions">
        <div class="proc-tabs project-view-tabs" role="tablist" aria-label="Agrupar projetos">
          <button type="button" data-project-group-by="fair" class="${groupBy !== 'client' ? 'active' : ''}">🌍 Por Feira</button>
          <button type="button" data-project-group-by="client" class="${groupBy === 'client' ? 'active' : ''}">🏢 Por Cliente</button>
        </div>${
          canEdit ? '<button class="btn primary" id="newProject">+ Projeto</button>' : ''
        }</div></div><div id="projectKpis"></div><div
        class="toolbar project-toolbar"><input id="projectQ"
        placeholder="Pesquisar projeto, cliente, Feira..."><select id="projectFair"><option
        value="">Todas as Feiras</option>${f
          .map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`)
          .join('')}</select><select id="projectState"><option value="active">Ativos</option><option
        value="archived">Arquivados</option><option value="all">Todos os estados</option></select><select
        id="projectPlanFilter"><option value="">Com e sem planta</option><option
        value="with">Com planta</option><option value="without">Sem planta</option></select><button
        class="btn" id="projectClear">Limpar</button></div>${canEdit ? '<div id="projectBulkHost"></div>' : ''}<div
        id="projectGroups" class="project-groups"></div>`;
    $('#projectQ').value = uiFilter('projectQ', '');
    $('#projectFair').value = uiFilter('projectFair', '');
    $('#projectState').value = uiFilter('projectState', 'active');
    $('#projectPlanFilter').value = uiFilter('projectPlanFilter', '');
    const setArchivedBatch = async (ids, archived) => {
      await Promise.all(
        ids.map((pid) =>
          api('/records/project/' + encodeURIComponent(pid), {
            method: 'PATCH',
            json: { archived },
          }),
        ),
      );
    };
    const refreshBulk = () => {
      if (!canEdit) return;
      const host = $('#projectBulkHost');
      if (!host) return;
      host.innerHTML = bulkActionBar({
        count: selected.size,
        noun: 'Projeto',
        actions: [
          { id: 'archive', label: 'Arquivar selecionados' },
          { id: 'restore', label: 'Reativar selecionados' },
          { id: 'delete', label: 'Eliminar selecionados', tone: 'danger' },
        ],
      });
      const archBtn = host.querySelector('[data-bulk-action="archive"]');
      if (archBtn)
        archBtn.onclick = async () => {
          if (!selected.size) return;
          await setArchivedBatch([...selected], true);
          toast(`${__pl(selected.size, 'Projeto arquivado', 'Projetos arquivados')}`);
          renderProjects(getActiveScope());
        };
      const restBtn = host.querySelector('[data-bulk-action="restore"]');
      if (restBtn)
        restBtn.onclick = async () => {
          if (!selected.size) return;
          await setArchivedBatch([...selected], false);
          toast(`${__pl(selected.size, 'Projeto reativado', 'Projetos reativados')}`);
          renderProjects(getActiveScope());
        };
      const btn = host.querySelector('[data-bulk-action="delete"]');
      if (btn)
        btn.onclick = async () => {
          if (
            !selected.size ||
            !confirm(
              `Eliminar ${__pl(selected.size, 'Projeto selecionado', 'Projetos selecionados')}? Os que tiverem registos associados serão mantidos.`,
            )
          )
            return;
          const r = await api('/projects/bulk-delete-safe', { method: 'POST', json: { ids: [...selected] } }),
            deleted = r.deleted?.length || 0,
            blocked = r.blocked?.length || 0;
          toast(
            `${__pl(deleted, 'Projeto eliminado', 'Projetos eliminados')}${blocked ? ` · ${__pl(blocked, 'mantido', 'mantidos')} por terem registos associados` : ''}`,
          );
          renderProjects(getActiveScope());
        };
    };
    const paint = () => {
      setUiFilter('projectQ', $('#projectQ').value);
      setUiFilter('projectFair', $('#projectFair').value);
      const st = $('#projectState').value || 'active';
      setUiFilter('projectState', st);
      const pf = $('#projectPlanFilter').value;
      setUiFilter('projectPlanFilter', pf);
      const q = normalizeSearch($('#projectQ').value),
        fid = $('#projectFair').value;
      const byFair = p.filter((x) => !fid || String(x.fairId) === fid);
      const archivedCount = byFair.filter((x) => !!x.archived).length;
      const byState = byFair.filter((x) =>
        st === 'archived' ? !!x.archived : st === 'all' ? true : !x.archived,
      );
      $('#projectKpis').innerHTML = projectKpisHtml(byState, {
        planMap,
        activePlanFilter: pf,
        archivedCount,
        activeStateFilter: st,
      });
      $$('#projectKpis [data-project-kpi]').forEach((b) => {
        b.onclick = () => {
          const val = b.dataset.projectKpi || '';
          $('#projectPlanFilter').value = pf === val && val ? '' : val;
          paint();
        };
      });
      $$('#projectKpis [data-project-state-kpi]').forEach((b) => {
        b.onclick = () => {
          const next = st === 'archived' ? 'active' : 'archived';
          $('#projectState').value = next;
          paint();
        };
      });
      const xs = byState.filter((x) => {
        if (pf === 'with' && !planMap.has(String(x.id))) return false;
        if (pf === 'without' && planMap.has(String(x.id))) return false;
        return !q || x._search.includes(q);
      });
      if (groupBy === 'client') {
        selected.clear();
        $('#projectGroups').innerHTML = projectClientsViewHtml(xs, {
          fmap,
          planMap,
          budgets,
          costs,
          profiles,
          canEdit,
          esc,
          euro,
          fmtDate,
        });
      } else {
        syncVisibleSelection(
          selected,
          xs.map((x) => x.id),
        );
        $('#projectGroups').innerHTML = projectGroupsHtml(xs, {
          fmap,
          planMap,
          canEdit,
          selected,
          esc,
          fmtDate,
        });
        if (canEdit) bindBulkSelection($('#projectGroups'), selected, { onChange: refreshBulk });
      }
      refreshBulk();
      $('#projectGroups').onclick = async (e) => {
        const clientBtn = e.target.closest('[data-project-client]'),
          plan = e.target.closest('[data-project-plan]'),
          edit = e.target.closest('[data-project-edit]'),
          dup = e.target.closest('[data-project-dup]'),
          arch = e.target.closest('[data-project-archive]'),
          del = e.target.closest('[data-project-del]'),
          fair = e.target.closest('[data-project-fair]');
        if (clientBtn) {
          return openClientHistoryModal(clientBtn.dataset.projectClient, {
            ...ctx,
            euro,
            editProject,
            onChanged: () => renderProjects(getActiveScope()),
          });
        }
        if (plan)
          return openAuth('/attachments/' + encodeURIComponent(plan.dataset.projectPlan) + '/download');
        if (edit) return editProject(edit.dataset.projectEdit);
        if (dup) return duplicateProject(dup.dataset.projectDup);
        if (arch) {
          const id = arch.dataset.projectArchive;
          const cur = p.find((x) => String(x.id) === String(id));
          const nextArchived = !cur?.archived;
          await api('/records/project/' + encodeURIComponent(id), {
            method: 'PATCH',
            json: { archived: nextArchived },
          });
          toast(nextArchived ? 'Projeto arquivado' : 'Projeto reativado');
          return renderProjects(getActiveScope());
        }
        if (del) {
          const id = del.dataset.projectDel;
          if (!(await confirmDelete(api, 'project', id, 'Eliminar este Projeto?'))) return;
          const r = await api('/projects/bulk-delete-safe', { method: 'POST', json: { ids: [id] } }),
            blocked = r.blocked?.[0];
          if (blocked)
            return toast(
              `Não é possível eliminar: este Projeto tem ${__pl(blocked.dependencies, 'registo associado', 'registos associados')}.`,
            );
          toast('Projeto eliminado');
          return renderProjects(getActiveScope());
        }
        if (fair) {
          await go('fairs');
          return openFairDetail(fair.dataset.projectFair);
        }
      };
    };
    $$('[data-project-group-by]').forEach((btn) => {
      btn.onclick = () => {
        groupBy = btn.dataset.projectGroupBy || 'fair';
        setUiFilter('projectGroupBy', groupBy);
        $$('[data-project-group-by]').forEach((b) =>
          b.classList.toggle('active', b.dataset.projectGroupBy === groupBy),
        );
        paint();
      };
    });
    paintOnInput($('#projectQ'), paint);
    $('#projectFair').onchange = paint;
    $('#projectState').onchange = paint;
    $('#projectPlanFilter').onchange = paint;
    $('#projectClear').onclick = () => {
      $('#projectQ').value = '';
      $('#projectFair').value = '';
      $('#projectState').value = 'active';
      $('#projectPlanFilter').value = '';
      paint();
    };
    if ($('#newProject')) $('#newProject').onclick = () => editProject();
    paint();
  }

  function newProject(fairs) {
    return editProject('', fairs?.[0]?.id || '');
  }

  return { editProject, renderProjects, newProject };
}
