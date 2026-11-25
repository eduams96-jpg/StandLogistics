import { __pl } from './fair-page/pl.js';

const safe = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

export function normClientKey(name = '') {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function collectKnownClients(projects = [], profiles = []) {
  const byKey = new Map();
  for (const cp of profiles) {
    const raw = String(cp?.name || '').trim();
    const k = normClientKey(raw);
    if (k && !byKey.has(k)) byKey.set(k, raw);
  }
  for (const p of projects) {
    const raw = String(p?.client || '').trim();
    const k = normClientKey(raw);
    if (k && !byKey.has(k)) byKey.set(k, raw);
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'pt'));
}

export function renderClientComboboxHtml({
  inputId = 'epClient',
  value = '',
  clients = [],
  placeholder = 'Selecionar ou escrever cliente...',
  esc = safe,
} = {}) {
  const encoded = esc(JSON.stringify(clients));
  return (
    `<div class="client-combo-wrap" data-client-combo="${encoded}">` +
    `<input id="${esc(inputId)}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off">` +
    `<button type="button" class="client-combo-toggle" data-client-combo-toggle tabindex="-1" aria-label="Sugestões de clientes">▾</button>` +
    `<div class="client-combo-menu is-hidden" data-client-combo-menu></div>` +
    `</div>`
  );
}

export function bindClientCombobox(root) {
  if (!root) return;
  root.querySelectorAll('[data-client-combo]').forEach((wrap) => {
    const input = wrap.querySelector('input');
    const toggle = wrap.querySelector('[data-client-combo-toggle]');
    const menu = wrap.querySelector('[data-client-combo-menu]');
    if (!input || !toggle || !menu) return;
    let items = [];
    try {
      items = JSON.parse(wrap.dataset.clientCombo || '[]');
    } catch {
      items = [];
    }
    const renderList = (filterText = '') => {
      const q = normClientKey(filterText);
      const filtered = q ? items.filter((c) => normClientKey(c).includes(q)) : items;
      if (!filtered.length) {
        const typed = input.value.trim();
        menu.innerHTML = typed
          ? `<div class="client-combo-empty">Novo cliente: <b>${safe(typed)}</b></div>`
          : `<div class="client-combo-empty">Sem clientes anteriores registados</div>`;
        return;
      }
      menu.innerHTML = filtered
        .slice(0, 40)
        .map(
          (c) =>
            `<button type="button" class="client-combo-opt" data-client-combo-val="${safe(c)}">👤 ${safe(c)}</button>`,
        )
        .join('');
    };
    const closeMenu = () => menu.classList.add('is-hidden');
    const openMenu = (txt = '') => {
      renderList(txt);
      menu.classList.remove('is-hidden');
    };
    toggle.addEventListener('mousedown', (e) => e.preventDefault());
    toggle.addEventListener('click', (e) => {
      e.preventDefault();
      if (menu.classList.contains('is-hidden')) {
        openMenu('');
        input.focus();
      } else closeMenu();
    });
    input.addEventListener('input', () => openMenu(input.value));
    input.addEventListener('focus', () => {
      if (items.length) openMenu(input.value);
    });
    input.addEventListener('blur', () => {
      setTimeout(() => {
        if (document.activeElement !== input) closeMenu();
      }, 150);
    });
    menu.addEventListener('mousedown', (e) => {
      const btn = e.target.closest('[data-client-combo-val]');
      if (!btn) return;
      e.preventDefault();
      input.value = btn.dataset.clientComboVal || '';
      closeMenu();
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  });
}

function fairYear(fx = {}) {
  const raw = String(fx?.eventStart || fx?.buildStart || fx?.anticipationStart || '');
  const m = raw.match(/^(\d{4})/);
  return m ? m[1] : '';
}

function formatPlace(x = {}) {
  return [
    x.hall && !/^pav/i.test(x.hall) ? `Pav. ${x.hall}` : x.hall,
    x.stand && !/^stand/i.test(x.stand) ? `Stand ${x.stand}` : x.stand,
  ]
    .filter(Boolean)
    .join(' · ');
}

function buildClientAggregates(projects = [], { fmap, budgets = [], costs = [], profiles = [] }) {
  const budgetByProj = new Map();
  for (const b of budgets) {
    if (b.archived || !b.projectId) continue;
    const k = String(b.projectId);
    budgetByProj.set(k, (budgetByProj.get(k) || 0) + (Number(b.amount) || 0));
  }
  const costByProj = new Map();
  for (const c of costs) {
    if (c.archived || !c.projectId) continue;
    const k = String(c.projectId);
    costByProj.set(k, (costByProj.get(k) || 0) + (Number(c.amount) || 0));
  }
  const profileMap = new Map();
  for (const cp of profiles) {
    if (cp.archived) continue;
    const k = cp.clientKey || normClientKey(cp.name);
    if (k) profileMap.set(k, cp);
  }
  return { budgetByProj, costByProj, profileMap };
}

export function projectClientsViewHtml(
  items = [],
  {
    fmap = new Map(),
    planMap = new Map(),
    budgets = [],
    costs = [],
    profiles = [],
    canEdit = true,
    esc = safe,
    euro = (v) => `${Number(v || 0).toFixed(2)} €`,
    fmtDate = (v) => v || '',
  } = {},
) {
  if (!items.length) return '<div class="empty">Sem projetos com estes filtros.</div>';
  const { budgetByProj, costByProj, profileMap } = buildClientAggregates(items, {
    fmap,
    budgets,
    costs,
    profiles,
  });
  const groups = new Map();
  for (const x of items) {
    const raw = String(x.client || '').trim();
    const k = normClientKey(raw) || '__none__';
    if (!groups.has(k)) {
      const prof = profileMap.get(k);
      groups.set(k, {
        key: k,
        displayName: prof?.name || raw || 'Sem cliente indicado',
        profile: prof || null,
        list: [],
      });
    }
    groups.get(k).list.push(x);
  }

  const ordered = [...groups.values()].sort((a, b) => {
    if (a.key === '__none__') return 1;
    if (b.key === '__none__') return -1;
    return b.list.length - a.list.length || a.displayName.localeCompare(b.displayName, 'pt');
  });

  return ordered
    .map((g) => {
      const sorted = g.list.slice().sort((a, b) => {
        const fa = fmap.get(String(a.fairId));
        const fb = fmap.get(String(b.fairId));
        return String(fb?.eventStart || fb?.buildStart || '').localeCompare(
          String(fa?.eventStart || fa?.buildStart || ''),
        );
      });
      const fairsSet = new Set(sorted.map((x) => String(x.fairId || '')).filter(Boolean));
      const countriesSet = new Set(
        [...fairsSet].map((fid) => String(fmap.get(fid)?.country || '').trim()).filter(Boolean),
      );
      const years = sorted
        .map((x) => fairYear(fmap.get(String(x.fairId))))
        .filter(Boolean)
        .sort();
      const yearSpan = years.length
        ? years[0] === years[years.length - 1]
          ? years[0]
          : `${years[0]} – ${years[years.length - 1]}`
        : '';
      const totalBudget = sorted.reduce((s, x) => s + (budgetByProj.get(String(x.id)) || 0), 0);
      const totalSpent = sorted.reduce((s, x) => s + (costByProj.get(String(x.id)) || 0), 0);
      const isNamed = g.key !== '__none__';
      const profSnippet = [g.profile?.contact, g.profile?.notes].filter(Boolean).join(' · ');

      const rowsHtml = sorted
        .map((x) => {
          const fx = fmap.get(String(x.fairId));
          const yr = fairYear(fx);
          const plan = planMap.get(String(x.id));
          const place = formatPlace(x);
          const pCost = costByProj.get(String(x.id)) || 0;
          const archTag = x.archived ? ' <span class="tag project-archived-tag">Arquivado</span>' : '';
          return (
            `<div class="client-stand-row${x.archived ? ' is-archived' : ''}">` +
            `<span class="client-stand-year">${esc(yr || '—')}</span>` +
            `<div class="client-stand-fair">${
              fx
                ? `<button type="button" class="link-btn" data-project-fair="${esc(fx.id)}"><b>🌍 ${esc(
                    fx.name,
                  )}</b></button><small>${esc([fx.city, fx.country].filter(Boolean).join(' · '))}${
                    fx.eventStart ? ` · ${fmtDate(fx.eventStart)}` : ''
                  }</small>`
                : '<span class="muted">Sem Feira</span>'
            }</div>` +
            `<div class="client-stand-info"><b>🏗️ ${esc(x.projectName || x.name || 'Stand')}</b>${archTag}` +
            `<small>${esc(place || 'Pavilhão / stand por indicar')}</small></div>` +
            `<div class="client-stand-fin">${
              pCost > 0 ? `<b>${euro(pCost)}</b><small>imputado</small>` : '<span class="muted">—</span>'
            }</div>` +
            `<div class="project-actions">${
              plan
                ? `<button type="button" class="btn compact" data-project-plan="${esc(plan.id)}" title="${esc(
                    plan.file_name || 'Planta',
                  )}">📐 Planta</button>`
                : '<span class="tag warn project-noplan">Sem planta</span>'
            }${
              canEdit
                ? `<button type="button" class="icon-btn" title="Editar" data-project-edit="${esc(
                    x.id,
                  )}">✎</button><button type="button" class="icon-btn" title="${
                    x.archived ? 'Reativar' : 'Arquivar'
                  }" data-project-archive="${esc(x.id)}">${x.archived ? '↩' : '📥'}</button>`
                : ''
            }</div></div>`
          );
        })
        .join('');

      return (
        `<section class="card project-group client-group-card">` +
        `<div class="project-group-head client-group-head">` +
        `<div class="client-group-title-wrap">` +
        (isNamed
          ? `<button type="button" class="link-btn project-group-title client-group-title" data-project-client="${esc(
              g.displayName,
            )}"><b>🏢 ${esc(g.displayName)}</b></button>`
          : `<b class="project-group-title muted">${esc(g.displayName)}</b>`) +
        `<small class="project-group-meta">${esc(
          [
            __pl(sorted.length, 'stand', 'stands'),
            __pl(fairsSet.size, 'feira', 'feiras'),
            countriesSet.size ? __pl(countriesSet.size, 'país', 'países') : '',
            yearSpan ? `parceria ${yearSpan}` : '',
            profSnippet,
          ]
            .filter(Boolean)
            .join(' · '),
        )}</small></div>` +
        `<div class="client-group-badges">` +
        (totalBudget > 0 ? `<span class="client-fin-pill bud">Orç. ${euro(totalBudget)}</span>` : '') +
        (totalSpent > 0 ? `<span class="client-fin-pill cost">Gasto ${euro(totalSpent)}</span>` : '') +
        (isNamed
          ? `<button type="button" class="btn compact primary" data-project-client="${esc(
              g.displayName,
            )}">📂 Ficha & Histórico</button>`
          : '') +
        `</div></div>` +
        `<div class="client-stand-list">${rowsHtml}</div></section>`
      );
    })
    .join('');
}

export async function openClientHistoryModal(clientName, ctx) {
  const {
    $,
    $$,
    records,
    api,
    modal,
    closeModal,
    toast,
    esc = safe,
    fmtDate = (v) => v || '',
    go,
    openFairDetail,
    openAuth,
    getUser,
    editProject,
    onChanged,
  } = ctx;
  const euro =
    ctx.euro ||
    ((v) => new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(Number(v) || 0));
  const targetKey = normClientKey(clientName);
  if (!targetKey) return;

  const [projects, fairs, budgets, costs, profiles, plans] = await Promise.all([
    records('project', { archived: 'all' }),
    records('fair', { archived: 'all' }),
    records('budget', { archived: 'all' }),
    records('cost', { archived: 'all' }),
    records('client_profile', { archived: 'all' }).catch(() => []),
    api('/attachments?entityType=project')
      .then((x) => x.items || [])
      .catch(() => []),
  ]);

  const fmap = new Map(fairs.map((f) => [String(f.id), f]));
  const planMap = new Map();
  for (const a of plans) {
    const k = String(a.entity_id ?? a.entityId ?? '');
    if (k && !planMap.has(k)) planMap.set(k, a);
  }
  const { budgetByProj, costByProj, profileMap } = buildClientAggregates(projects, {
    fmap,
    budgets,
    costs,
    profiles,
  });

  const clientProjects = projects
    .filter((p) => normClientKey(p.client) === targetKey)
    .sort((a, b) => {
      const fa = fmap.get(String(a.fairId));
      const fb = fmap.get(String(b.fairId));
      return String(fb?.eventStart || fb?.buildStart || '').localeCompare(
        String(fa?.eventStart || fa?.buildStart || ''),
      );
    });

  const prof = profileMap.get(targetKey) || {};
  const displayName = prof.name || clientProjects[0]?.client || clientName;
  const canEdit = getUser?.()?.role !== 'viewer';

  const otherClients = collectKnownClients(projects, profiles).filter((c) => normClientKey(c) !== targetKey);

  const activeCount = clientProjects.filter((p) => !p.archived).length;
  const archivedCount = clientProjects.length - activeCount;
  const fairsSet = new Set(clientProjects.map((p) => String(p.fairId || '')).filter(Boolean));
  const countriesSet = new Set(
    [...fairsSet].map((fid) => String(fmap.get(fid)?.country || '').trim()).filter(Boolean),
  );
  const years = clientProjects
    .map((p) => fairYear(fmap.get(String(p.fairId))))
    .filter(Boolean)
    .sort();
  const firstYear = years[0] || '—';
  const lastYear = years[years.length - 1] || '—';
  const totalBudget = clientProjects.reduce((s, p) => s + (budgetByProj.get(String(p.id)) || 0), 0);
  const totalSpent = clientProjects.reduce((s, p) => s + (costByProj.get(String(p.id)) || 0), 0);

  const timelineHtml = clientProjects.length
    ? clientProjects
        .map((p) => {
          const fx = fmap.get(String(p.fairId));
          const yr = fairYear(fx) || '—';
          const place = formatPlace(p);
          const plan = planMap.get(String(p.id));
          const pBud = budgetByProj.get(String(p.id)) || 0;
          const pCost = costByProj.get(String(p.id)) || 0;
          const isClosed = fx?.isClosed || /concl|fech|arquiv/i.test(String(fx?.state || ''));
          return (
            `<div class="ch-tl-row${p.archived ? ' is-archived' : ''}">` +
            `<div class="ch-tl-year"><span>${esc(yr)}</span></div>` +
            `<div class="ch-tl-fair">${
              fx
                ? `<button type="button" class="link-btn" data-ch-fair="${esc(fx.id)}"><b>🌍 ${esc(
                    fx.name,
                  )}</b></button><small>${esc(
                    [fx.city, fx.country, fx.venue].filter(Boolean).join(' · '),
                  )}${fx.eventStart ? ` · ${fmtDate(fx.eventStart)}` : ''}</small>`
                : '<b>Sem Feira associada</b>'
            }</div>` +
            `<div class="ch-tl-stand"><b>🏗️ ${esc(p.projectName || p.name || 'Stand')}</b>` +
            `<small>${esc(place || 'Pavilhão / stand não indicado')}</small></div>` +
            `<div class="ch-tl-fin">${
              pBud > 0 || pCost > 0
                ? `${pBud > 0 ? `<small>Orç.: ${euro(pBud)}</small>` : ''}${
                    pCost > 0 ? `<b>Gasto: ${euro(pCost)}</b>` : ''
                  }`
                : '<span class="muted">Sem custos diretos</span>'
            }</div>` +
            `<div class="ch-tl-state"><span class="tag ${
              p.archived || isClosed ? 'project-archived-tag' : 'ok'
            }">${p.archived ? 'Stand arquivado' : isClosed ? 'Edição concluída' : 'Ativo'}</span></div>` +
            `<div class="ch-tl-actions">${
              plan
                ? `<button type="button" class="btn compact primary" data-ch-plan="${esc(
                    plan.id,
                  )}" title="${esc(plan.file_name || 'Abrir planta')}">📐 Planta</button>`
                : '<span class="tag warn project-noplan">Sem planta</span>'
            }${
              canEdit && editProject
                ? `<button type="button" class="btn compact" data-ch-edit="${esc(p.id)}">✎ Stand</button>`
                : ''
            }</div></div>`
          );
        })
        .join('')
    : '<div class="empty">Ainda não existem stands associados a este cliente.</div>';

  modal(
    `<div class="ch-modal-root">` +
      `<div class="modal-head ch-modal-head">` +
      `<div><h3>🏢 Ficha & Histórico do Cliente · ${esc(displayName)}</h3>` +
      `<small>Histórico completo de stands montados, feiras, plantas de edições anteriores e notas fixas.</small></div>` +
      `<button type="button" class="btn" data-close>Fechar</button></div>` +
      `<div class="ch-kpis">` +
      `<div class="ch-kpi kpi-stands"><span>Stands montados</span><b>${clientProjects.length}</b>` +
      `<small>${activeCount} ativos · ${archivedCount} arquivados</small></div>` +
      `<div class="ch-kpi kpi-fairs"><span>Feiras & Países</span><b>${fairsSet.size}</b>` +
      `<small>${__pl(countriesSet.size, 'país', 'países')}${
        countriesSet.size ? ` (${esc([...countriesSet].slice(0, 3).join(', '))})` : ''
      }</small></div>` +
      `<div class="ch-kpi kpi-years"><span>Período de trabalho</span><b>${
        firstYear === lastYear ? esc(firstYear) : `${esc(firstYear)} → ${esc(lastYear)}`
      }</b><small>${years.length ? `${__pl(new Set(years).size, 'ano', 'anos')} com edições` : 'Sem datas'}</small></div>` +
      `<div class="ch-kpi kpi-budget"><span>Orçamentado nos stands</span><b>${euro(totalBudget)}</b>` +
      `<small>Orçamentos imputados ao cliente</small></div>` +
      `<div class="ch-kpi kpi-spent"><span>Gasto / Adjudicado</span><b>${euro(totalSpent)}</b>` +
      `<small>Custos associados aos stands</small></div>` +
      `</div>` +
      `<div class="ch-panels-grid">` +
      `<form id="clientProfileForm" class="ch-panel">` +
      `<div class="ch-panel-head"><b>📌 Notas Fixas & Contacto Comercial</b>` +
      `<small>Fica gravado na ficha deste cliente para próximas edições.</small></div>` +
      `<div class="ch-form-grid">` +
      `<label>Contacto comercial<input id="cpContact" value="${esc(prof.contact || '')}" ${
        canEdit ? '' : 'readonly'
      } placeholder="Ex.: Eng.º João Silva"></label>` +
      `<label>Email / Telefone<input id="cpPhoneEmail" value="${esc(prof.phoneEmail || '')}" ${
        canEdit ? '' : 'readonly'
      } placeholder="Ex.: comercial@cliente.pt · +351..."></label>` +
      `<label class="full">Preferências habituais de acabamento / stand<textarea id="cpNotes" rows="2" ${
        canEdit ? '' : 'readonly'
      } placeholder="Ex.: Iluminação quente, piso elevado branco, depósito trancado...">${esc(
        prof.notes || '',
      )}</textarea></label>` +
      `</div>` +
      (canEdit
        ? `<div class="ch-panel-actions"><button class="btn primary" id="cpSaveBtn">Guardar ficha do cliente</button></div>`
        : '') +
      `</form>` +
      (canEdit
        ? `<form id="clientMergeForm" class="ch-panel ch-panel-merge">` +
          `<div class="ch-panel-head"><b>🔗 Renomear / Unificar Cliente</b>` +
          `<small>Atualiza de uma só vez grafias diferentes nos projetos antigos e atuais.</small></div>` +
          `<div class="ch-form-grid">` +
          `<label class="full">Nome oficial a aplicar nos projetos<input id="cmTargetName" value="${esc(
            displayName,
          )}" required></label>` +
          `<label class="full">Unificar também projetos com outro nome duplicado (opcional)<select id="cmAlsoMerge">` +
          `<option value="">— Apenas renomear este cliente (${clientProjects.length} stands) —</option>` +
          otherClients
            .map(
              (c) =>
                `<option value="${esc(normClientKey(c))}">Fundir também "${esc(c)}" neste cliente</option>`,
            )
            .join('') +
          `</select></label></div>` +
          `<div class="ch-panel-actions"><button class="btn" id="cmMergeBtn">Unificar / Atualizar projetos</button></div>` +
          `</form>`
        : '') +
      `</div>` +
      `<div class="ch-timeline-card">` +
      `<div class="ch-timeline-head"><h4>🗓️ Linha Cronológica por Ano & Edição (${clientProjects.length})</h4>` +
      `<small>Acesso com 1 clique às plantas de anos anteriores e às respetivas Feiras.</small></div>` +
      `<div class="ch-timeline">${timelineHtml}</div>` +
      `</div>` +
      `</div>`,
  );

  $$('[data-ch-plan]').forEach((b) => {
    b.onclick = () => openAuth('/attachments/' + encodeURIComponent(b.dataset.chPlan) + '/download');
  });
  $$('[data-ch-fair]').forEach((b) => {
    b.onclick = async () => {
      const fid = b.dataset.chFair;
      closeModal();
      await go('fairs');
      openFairDetail(fid);
    };
  });
  $$('[data-ch-edit]').forEach((b) => {
    b.onclick = () => {
      const pid = b.dataset.chEdit;
      closeModal();
      editProject(pid);
    };
  });

  const profForm = $('#clientProfileForm');
  if (profForm && canEdit) {
    profForm.onsubmit = async (e) => {
      e.preventDefault();
      const payload = {
        ...prof,
        clientKey: targetKey,
        name: displayName,
        contact: $('#cpContact').value.trim(),
        phoneEmail: $('#cpPhoneEmail').value.trim(),
        notes: $('#cpNotes').value.trim(),
      };
      if (prof.id) {
        await api('/records/client_profile/' + encodeURIComponent(prof.id), {
          method: 'PATCH',
          json: payload,
        });
      } else {
        await api('/records/client_profile', { method: 'POST', json: payload });
      }
      toast('Ficha do cliente guardada');
      onChanged?.();
    };
  }

  const mergeForm = $('#clientMergeForm');
  if (mergeForm && canEdit) {
    mergeForm.onsubmit = async (e) => {
      e.preventDefault();
      const newName = $('#cmTargetName').value.trim();
      if (!newName) return toast('Indica o nome oficial do cliente.');
      const extraKey = $('#cmAlsoMerge')?.value || '';
      const keysToUpdate = new Set([targetKey, ...(extraKey ? [extraKey] : [])]);
      const affected = projects.filter((p) => keysToUpdate.has(normClientKey(p.client)));
      await Promise.all(
        affected.map((p) =>
          api('/records/project/' + encodeURIComponent(p.id), {
            method: 'PATCH',
            json: { client: newName },
          }),
        ),
      );
      const newKey = normClientKey(newName);
      const existingNewProf = profiles.find((x) => !x.archived && normClientKey(x.name) === newKey);
      const mergedContact = $('#cpContact')?.value.trim() || prof.contact || existingNewProf?.contact || '';
      const mergedPhone =
        $('#cpPhoneEmail')?.value.trim() || prof.phoneEmail || existingNewProf?.phoneEmail || '';
      const mergedNotes = $('#cpNotes')?.value.trim() || prof.notes || existingNewProf?.notes || '';
      const profTarget = existingNewProf || prof;
      if (profTarget?.id) {
        await api('/records/client_profile/' + encodeURIComponent(profTarget.id), {
          method: 'PATCH',
          json: {
            ...profTarget,
            clientKey: newKey,
            name: newName,
            contact: mergedContact,
            phoneEmail: mergedPhone,
            notes: mergedNotes,
          },
        });
      } else if (mergedContact || mergedPhone || mergedNotes) {
        await api('/records/client_profile', {
          method: 'POST',
          json: {
            clientKey: newKey,
            name: newName,
            contact: mergedContact,
            phoneEmail: mergedPhone,
            notes: mergedNotes,
          },
        });
      }
      if (extraKey && extraKey !== newKey) {
        const dupProf = profiles.find(
          (x) => !x.archived && (x.clientKey || normClientKey(x.name)) === extraKey,
        );
        if (dupProf?.id && dupProf.id !== profTarget?.id) {
          await api('/records/client_profile/' + encodeURIComponent(dupProf.id), {
            method: 'DELETE',
          }).catch(() => {});
        }
      }
      toast(`Cliente unificado em ${__pl(affected.length, 'projeto', 'projetos')}`);
      onChanged?.();
      openClientHistoryModal(newName, ctx);
    };
  }
}
