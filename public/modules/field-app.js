const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
// Stand Logistics - Modo Terreno (Chefe de Equipa) + Modo Offline Resiliente
const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
const queryFairId =
  isBrowser && typeof location !== 'undefined'
    ? new URLSearchParams(location.search).get('fairId') || ''
    : '';
let token =
  isBrowser && typeof localStorage !== 'undefined' ? localStorage.getItem('stand_logistics_token') || '' : '';
let currentFairId =
  queryFairId ||
  (isBrowser && typeof localStorage !== 'undefined' ? localStorage.getItem('sl_field_fair_id') || '' : '');
let fairWorkspace = null;
let isSyncing = false;

export const OFFLINE_QUEUE_KEY = 'sl_field_offline_queue_v1';
export const OFFLINE_CACHE_KEY = 'sl_field_workspace_cache_v1';

const defaultStorage = () => (typeof localStorage !== 'undefined' ? localStorage : null);

export function getOfflineQueue(storage = defaultStorage()) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(OFFLINE_QUEUE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function setOfflineQueue(list, storage = defaultStorage()) {
  if (!storage) return;
  try {
    storage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(Array.isArray(list) ? list : []));
  } catch {}
}

export function enqueueOfflineAction(action, storage = defaultStorage()) {
  const queue = getOfflineQueue(storage);
  const entry = {
    id: `oq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    path: String(action.path || ''),
    method: String(action.method || 'POST').toUpperCase(),
    json: action.json || {},
    label: action.label || 'Alteração offline',
  };
  // Deduplicar cliques repetidos no mesmo item da checklist
  if (entry.method === 'PATCH' && entry.path.startsWith('/records/fair_checklist/')) {
    const idx = queue.findIndex((q) => q.method === 'PATCH' && q.path === entry.path);
    if (idx >= 0) {
      queue[idx] = entry;
      setOfflineQueue(queue, storage);
      return queue;
    }
  }
  queue.push(entry);
  setOfflineQueue(queue, storage);
  return queue;
}

export async function flushOfflineQueue(apiFn, storage = defaultStorage()) {
  const queue = getOfflineQueue(storage);
  if (!queue.length) return { synced: 0, remaining: 0 };
  const remaining = [];
  let synced = 0;
  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    try {
      await apiFn(item.path, { method: item.method, json: item.json, _bypassOfflineQueue: true });
      synced++;
    } catch {
      remaining.push(...queue.slice(i));
      break;
    }
  }
  setOfflineQueue(remaining, storage);
  return { synced, remaining: remaining.length };
}

export function saveWorkspaceCache(fairId, workspace, storage = defaultStorage()) {
  if (!storage || !fairId || !workspace) return;
  try {
    const raw = storage.getItem(OFFLINE_CACHE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[String(fairId)] = { savedAt: new Date().toISOString(), workspace };
    storage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(map));
  } catch {}
}

export function loadWorkspaceCache(fairId, storage = defaultStorage()) {
  if (!storage || !fairId) return null;
  try {
    const raw = storage.getItem(OFFLINE_CACHE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    return map[String(fairId)]?.workspace || null;
  } catch {
    return null;
  }
}

const $ = (sel) => (isBrowser ? document.querySelector(sel) : null);
const $$ = (sel) => (isBrowser ? document.querySelectorAll(sel) : []);

function toast(msg) {
  const t = $('#fieldToast');
  if (!t) return;
  t.textContent = msg;
  t.style.display = 'block';
  setTimeout(() => {
    t.style.display = 'none';
  }, 2600);
}

function updateNetStatusUI() {
  const pill = $('#fieldNetStatus');
  if (!pill) return;
  const pending = getOfflineQueue().length;
  const online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  if (!online || pending > 0) {
    pill.classList.add('offline');
    pill.textContent = !online
      ? `🟠 Offline${pending ? ` (${pending})` : ''}`
      : `🔄 Sincronizar (${pending})`;
  } else {
    pill.classList.remove('offline');
    pill.textContent = '🟢 Online';
  }
}

async function api(path, opt = {}) {
  const method = String(opt.method || 'GET').toUpperCase();
  const isMutation = method !== 'GET' && !opt._bypassOfflineQueue;
  const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (isMutation && isOfflineNow) {
    enqueueOfflineAction({ path, method, json: opt.json });
    updateNetStatusUI();
    return { ok: true, queuedOffline: true };
  }

  const headers = { 'content-type': 'application/json', ...(opt.headers || {}) };
  if (token) headers.authorization = `Bearer ${token}`;
  const reqInit = { ...opt, method, headers };
  if (opt.json !== undefined) {
    reqInit.body = JSON.stringify(opt.json);
    delete reqInit.json;
  }

  try {
    const res = await fetch('/api' + path, reqInit);
    if (res.status === 401) {
      const authRes = await fetch('/api/auth/desktop', { method: 'POST' })
        .then((r) => r.json())
        .catch(() => null);
      if (authRes?.token) {
        token = authRes.token;
        if (typeof localStorage !== 'undefined') localStorage.setItem('stand_logistics_token', token);
        headers.authorization = `Bearer ${token}`;
        return fetch('/api' + path, { ...reqInit, headers }).then((r) => r.json());
      }
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Erro na comunicação');
    return data;
  } catch (err) {
    if (isMutation) {
      enqueueOfflineAction({ path, method, json: opt.json });
      updateNetStatusUI();
      return { ok: true, queuedOffline: true };
    }
    throw err;
  }
}

async function syncOfflineNow() {
  if (isSyncing) return;
  const pending = getOfflineQueue().length;
  if (!pending) {
    updateNetStatusUI();
    return;
  }
  isSyncing = true;
  try {
    const res = await flushOfflineQueue(api);
    updateNetStatusUI();
    if (res.synced > 0) {
      toast(`✓ ${__pl(res.synced, 'registo', 'registos')} offline sincronizado(s) com a sede!`);
      await loadFairData();
    }
  } finally {
    isSyncing = false;
  }
}

// 1. Checklist de Carga
function renderChecklist() {
  const container = $('#checklistItemsList');
  if (!container) return;
  const stageFilter = $('#checklistStageFilter')?.value || 'all';
  const items = (fairWorkspace?.fair_checklist || []).filter((item) => {
    if (stageFilter === 'all') return true;
    return item.stage === stageFilter;
  });

  if (!items.length) {
    container.innerHTML =
      '<div style="text-align:center;color:#94a3b8;padding:20px">Sem itens para a fase selecionada.</div>';
    return;
  }

  container.innerHTML = items
    .map(
      (it) => `
    <div class="check-item ${it.checked ? 'done' : ''}" data-chk-id="${it.id}">
      <div class="check-box-lg">${it.checked ? '✓' : ''}</div>
      <div class="check-text">
        <b>${it.title || 'Item'}</b>
        <small>${[it.quantity, it.category, it.stage].filter(Boolean).join(' · ')}</small>
      </div>
    </div>
  `,
    )
    .join('');

  container.querySelectorAll('[data-chk-id]').forEach((el) => {
    el.onclick = async () => {
      const id = el.dataset.chkId;
      const it = fairWorkspace.fair_checklist.find((x) => String(x.id) === String(id));
      if (!it) return;
      const nextChecked = !it.checked;
      it.checked = nextChecked;
      el.classList.toggle('done', nextChecked);
      el.querySelector('.check-box-lg').textContent = nextChecked ? '✓' : '';
      saveWorkspaceCache(currentFairId, fairWorkspace);
      const r = await api(`/records/fair_checklist/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        json: { checked: nextChecked, checkedAt: nextChecked ? new Date().toISOString() : '' },
      });
      toast(
        r?.queuedOffline
          ? 'Guardado offline · sincroniza ao ter rede'
          : nextChecked
            ? 'Item marcado como conferido'
            : 'Item desmarcado',
      );
    };
  });
}

// 2. Horas de Subcontratados
function renderSubcontractors() {
  const container = $('#subcontractorsList');
  if (!container) return;
  const team = fairWorkspace?.fair_team || [];
  const workers = fairWorkspace?.workers || [];
  const wm = new Map(workers.map((w) => [String(w.id), w]));

  // Identificar subcontratados: trabalhador onde contractType === 'subcontractor' OU empresa definida diferente da empresa principal
  const subs = team
    .map((t) => {
      const w = wm.get(String(t.workerId));
      return { ...t, worker: w };
    })
    .filter((t) => {
      const w = t.worker;
      if (!w) return false;
      const isSub =
        w.contractType === 'subcontractor' ||
        w.isExternal ||
        (w.company && !w.company.toLowerCase().includes('stand logistics'));
      return isSub;
    });

  if (!subs.length) {
    container.innerHTML =
      '<div style="text-align:center;color:#94a3b8;padding:20px">Sem pessoal subcontratado registado nesta Feira. Todos os elementos atribuídos são equipa interna.</div>';
    const btn = $('#saveSubHoursBtn');
    if (btn) btn.style.display = 'none';
    return;
  }
  const btn = $('#saveSubHoursBtn');
  if (btn) btn.style.display = 'block';

  container.innerHTML = subs
    .map((s) => {
      const wid = String(s.workerId);
      return `
      <div class="subcontractor-row" data-sub-wid="${wid}">
        <div class="subcontractor-head">
          <b>${s.worker.name}</b>
          <span>${s.worker.company || 'Subcontratado'}</span>
        </div>
        <div class="sub-inputs">
          <select class="sub-status">
            <option value="Presente" selected>Presente</option>
            <option value="Viagem">Viagem</option>
            <option value="Folga">Folga</option>
            <option value="Falta">Falta</option>
          </select>
          <input type="number" step="0.5" class="sub-hours" value="8" placeholder="Horas">
          <input type="number" step="0.5" class="sub-extra" value="0" placeholder="Extra">
        </div>
      </div>
    `;
    })
    .join('');
}

// 4. Ficha de Missão e Resumo
function renderMissionSummary() {
  const host = $('#missionSummary');
  if (!host || !fairWorkspace) return;
  const f = fairWorkspace.fair || {};
  const projects = fairWorkspace.project || [];
  const contacts = fairWorkspace.contact || [];

  host.innerHTML = `
    <div style="font-size:16px;font-weight:700;color:#38bdf8;margin-bottom:4px">${f.name || 'Feira'}</div>
    <div style="font-size:13px;color:#cbd5e1;margin-bottom:12px">📍 ${[f.venue, f.city, f.country].filter(Boolean).join(' · ')}</div>
    
    <div style="font-size:12px;font-weight:700;color:#94a3b8;margin-bottom:6px">STANDS A MONTAR (${projects.length})</div>
    ${
      projects
        .map(
          (p) => `
      <div style="background:#1e293b;padding:8px 12px;border-radius:6px;margin-bottom:6px;border:1px solid #334155">
        <b>${p.projectName || p.name}</b> · Hall: ${p.hall || '—'} · Stand: ${p.stand || '—'}
        <br><small style="color:#94a3b8">${p.client || 'Sem cliente'}</small>
      </div>
    `,
        )
        .join('') || '<div style="color:#94a3b8;font-size:12px">Sem projetos associados.</div>'
    }

    <div style="font-size:12px;font-weight:700;color:#94a3b8;margin:12px 0 6px">CONTACTOS RÁPIDOS</div>
    ${
      contacts
        .map(
          (c) => `
      <div style="display:flex;justify-content:space-between;align-items:center;background:#1e293b;padding:8px 12px;border-radius:6px;margin-bottom:6px;border:1px solid #334155">
        <div>
          <b>${c.name}</b> (${c.role || 'Contacto'})
        </div>
        ${c.phone ? `<a href="tel:${c.phone}" style="background:#16a34a;color:#fff;padding:4px 8px;border-radius:4px;text-decoration:none;font-size:12px;font-weight:700">📞 Ligar</a>` : ''}
      </div>
    `,
        )
        .join('') || '<div style="color:#94a3b8;font-size:12px">Sem contactos de emergência.</div>'
    }
  `;
}

async function loadFairData() {
  if (!currentFairId) return;
  try {
    fairWorkspace = await api(`/fairs/${encodeURIComponent(currentFairId)}/workspace`);
    saveWorkspaceCache(currentFairId, fairWorkspace);
    renderChecklist();
    renderSubcontractors();
    renderMissionSummary();
  } catch {
    const cached = loadWorkspaceCache(currentFairId);
    if (cached) {
      fairWorkspace = cached;
      renderChecklist();
      renderSubcontractors();
      renderMissionSummary();
      toast('Modo offline: a apresentar dados guardados no telemóvel');
    } else {
      toast('Não foi possível carregar dados da feira');
    }
  }
}

export async function startFieldApp() {
  if (!isBrowser) return;

  updateNetStatusUI();
  window.addEventListener('online', () => {
    updateNetStatusUI();
    syncOfflineNow();
  });
  window.addEventListener('offline', () => {
    updateNetStatusUI();
    toast('Sem rede: alterações serão guardadas na fila offline');
  });

  const netPill = $('#fieldNetStatus');
  if (netPill) {
    netPill.onclick = () => syncOfflineNow();
  }

  // Inicialização de Abas
  $$('.field-tab').forEach((btn) => {
    btn.onclick = () => {
      $$('.field-tab').forEach((b) => b.classList.remove('active'));
      $$('.panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      const panel = $('#' + btn.dataset.tab);
      if (panel) panel.classList.add('active');
    };
  });

  const dateInput = $('#subAttDate');
  if (dateInput) dateInput.value = new Date().toISOString().slice(0, 10);

  const stageFilter = $('#checklistStageFilter');
  if (stageFilter) stageFilter.onchange = renderChecklist;

  const saveSubBtn = $('#saveSubHoursBtn');
  if (saveSubBtn) {
    saveSubBtn.onclick = async () => {
      const date = $('#subAttDate')?.value || new Date().toISOString().slice(0, 10);
      const rows = $$('#subcontractorsList .subcontractor-row');
      let count = 0;
      let queued = false;
      for (const row of rows) {
        const wid = row.dataset.subWid;
        const status = row.querySelector('.sub-status')?.value || 'Presente';
        const hours = Number(row.querySelector('.sub-hours')?.value || 0);
        const extraHours = Number(row.querySelector('.sub-extra')?.value || 0);

        const r = await api('/records/fair_attendance', {
          method: 'POST',
          json: {
            fairId: currentFairId,
            workerId: wid,
            date,
            status,
            hours,
            extraHours,
            notes: 'Registo via Modo Terreno',
          },
        });
        if (r?.queuedOffline) queued = true;
        count++;
      }
      toast(
        queued
          ? `Horas guardadas na fila offline (${count})`
          : `Horas guardadas para ${__pl(count, 'subcontratado', 'subcontratados')}`,
      );
    };
  }

  // Registo de Ocorrências com Fotografia
  const photoInput = $('#occPhoto');
  const photoPreview = $('#occPhotoPreview');
  let currentPhotoBase64 = '';

  if (photoInput && photoPreview) {
    photoInput.onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
        currentPhotoBase64 = evt.target.result;
        photoPreview.src = currentPhotoBase64;
        photoPreview.style.display = 'block';
      };
      reader.readAsDataURL(file);
    };
  }

  const occForm = $('#occurrenceForm');
  if (occForm) {
    occForm.onsubmit = async (e) => {
      e.preventDefault();
      const desc = $('#occDesc')?.value.trim();
      const type = $('#occType')?.value;
      const severity = $('#occSeverity')?.value;

      try {
        const r = await api('/records/occurrence', {
          method: 'POST',
          json: {
            fairId: currentFairId,
            type,
            severity,
            description: desc,
            date: new Date().toISOString().slice(0, 10),
            status: 'Aberta',
          },
        });

        if (photoInput?.files?.[0] && !r?.queuedOffline) {
          const file = photoInput.files[0];
          const formData = new FormData();
          formData.append('file', file);
          formData.append('entityType', 'fair');
          formData.append('entityId', currentFairId);
          formData.append('category', 'Ocorrência');

          await fetch('/api/attachments', {
            method: 'POST',
            headers: { authorization: `Bearer ${token}` },
            body: formData,
          });
        }

        toast(
          r?.queuedOffline
            ? 'Ocorrência guardada na fila offline!'
            : 'Ocorrência e fotografia enviadas para a sede!',
        );
        if ($('#occDesc')) $('#occDesc').value = '';
        if (photoInput) photoInput.value = '';
        if (photoPreview) photoPreview.style.display = 'none';
      } catch (err) {
        toast('Erro ao reportar ocorrência: ' + err.message);
      }
    };
  }

  const openMissionBtn = $('#openMissionFullBtn');
  if (openMissionBtn) {
    openMissionBtn.onclick = () => {
      window.open(`/field.html`, '_blank');
    };
  }

  // Carregar Feiras
  try {
    const fairsRes = await api('/records/fair?archived=0');
    const fairs = (fairsRes.items || []).filter((f) => !f.archived && !f.isClosed && f.state !== 'Cancelada');
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('sl_field_fairs_list_v1', JSON.stringify(fairs));
      } catch {}
    }
    const select = $('#fieldFairSelect');
    if (!fairs.length) {
      if (select) select.innerHTML = '<option value="">Sem feiras ativas</option>';
      return;
    }
    if (select) {
      select.innerHTML = fairs
        .map(
          (f) =>
            `<option value="${f.id}" ${f.id === currentFairId ? 'selected' : ''}>${f.name || 'Feira'} (${f.city || '—'})</option>`,
        )
        .join('');
      currentFairId = select.value;
      select.onchange = () => {
        currentFairId = select.value;
        if (typeof localStorage !== 'undefined') localStorage.setItem('sl_field_fair_id', currentFairId);
        loadFairData();
      };
    }
    await loadFairData();
    await syncOfflineNow();
  } catch (err) {
    // Fallback offline para lista de feiras
    let cachedFairs = [];
    if (typeof localStorage !== 'undefined') {
      try {
        cachedFairs = JSON.parse(localStorage.getItem('sl_field_fairs_list_v1') || '[]');
      } catch {}
    }
    const select = $('#fieldFairSelect');
    if (cachedFairs.length && select) {
      select.innerHTML = cachedFairs
        .map(
          (f) =>
            `<option value="${f.id}" ${f.id === currentFairId ? 'selected' : ''}>${f.name || 'Feira'} (${f.city || '—'})</option>`,
        )
        .join('');
      currentFairId = select.value;
      await loadFairData();
    } else {
      toast('Erro ao carregar feiras: ' + err.message);
    }
  }
}

if (isBrowser) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startFieldApp);
  } else {
    startFieldApp();
  }
}
