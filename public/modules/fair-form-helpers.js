// Stand Logistics — Helpers de Formulário de Feira, Listas Auto-Atualizáveis (Países, Cidades, Recintos, Nacionalidades, Funções) e Horários Diários por Fase

const STORAGE_KEY = 'sl_custom_lists_v1';

export const DEFAULT_VENUES = [
  {
    venue: 'Eurexpo Lyon',
    city: 'Lyon',
    country: 'França',
    address: "Bd de l'Europe, 69680 Chassieu, França",
  },
  {
    venue: 'ExCeL London',
    city: 'Londres',
    country: 'Reino Unido',
    address: 'Royal Victoria Dock, 1 Western Gateway, London E16 1XL, Reino Unido',
  },
  {
    venue: 'Expo Porte de Versailles',
    city: 'Paris',
    country: 'França',
    address: '1 Pl. de la Porte de Versailles, 75015 Paris, França',
  },
  {
    venue: 'Exponor',
    city: 'Matosinhos / Porto',
    country: 'Portugal',
    address: 'Av. Dr. António Macedo 574, 4454-515 Leça da Palmeira',
  },
  {
    venue: 'ExpoRiva',
    city: 'Riva del Garda',
    country: 'Itália',
    address: 'Quartiere Fieristico, Via Baltera 20, 38066 Riva del Garda TN, Itália',
  },
  {
    venue: 'Fiera Milano Rho',
    city: 'Milão (Rho)',
    country: 'Itália',
    address: 'Strada Statale Sempione 28, 20017 Rho MI, Itália',
  },
  {
    venue: 'Fiera Verona',
    city: 'Verona',
    country: 'Itália',
    address: 'Viale del Lavoro 8, 37135 Verona VR, Itália',
  },
  {
    venue: 'Fortezza da Basso',
    city: 'Florença',
    country: 'Itália',
    address: 'Viale Filippo Strozzi 1, 50129 Firenze FI, Itália',
  },
  {
    venue: 'IFEMA Madrid',
    city: 'Madrid',
    country: 'Espanha',
    address: 'Av. del Partenón 5, Barajas, 28042 Madrid, Espanha',
  },
  {
    venue: 'Messe Frankfurt',
    city: 'Frankfurt',
    country: 'Alemanha',
    address: 'Ludwig-Erhard-Anlage 1, 60327 Frankfurt am Main, Alemanha',
  },
  {
    venue: 'Messe Hamburg',
    city: 'Hamburgo',
    country: 'Alemanha',
    address: 'Messeplatz 1, 20357 Hamburg, Alemanha',
  },
  {
    venue: 'Paris Nord Villepinte',
    city: 'Paris',
    country: 'França',
    address: 'ZAC Paris Nord 2, 93420 Villepinte, França',
  },
];

export const DEFAULTS = {
  countries: [
    'Alemanha',
    'Áustria',
    'Bélgica',
    'Espanha',
    'França',
    'Itália',
    'Países Baixos',
    'Polónia',
    'Portugal',
    'Reino Unido',
    'Suíça',
  ],
  cities: [
    'Barcelona',
    'Bolonha',
    'Colónia',
    'Düsseldorf',
    'Florença',
    'Frankfurt',
    'Hamburgo',
    'Lisboa',
    'Londres',
    'Lyon',
    'Madrid',
    'Matosinhos / Porto',
    'Milão (Rho)',
    'Munique',
    'Paris',
    'Riva del Garda',
    'Valência',
    'Verona',
  ],
  venues: DEFAULT_VENUES.map((x) => x.venue),
  nationalities: [
    'Portuguesa',
    'Espanhola',
    'Francesa',
    'Italiana',
    'Alemã',
    'Brasileira',
    'Britânica',
    'Belga',
    'Neerlandesa',
    'Polaca',
    'Romena',
    'Ucraniana',
  ],
  roles: [
    'Chefe de Equipa',
    'Montador',
    'Carpinteiro',
    'Eletricista',
    'Pintor',
    'Serralheiro',
    'Motorista',
    'Logística / Carga',
    'Encarregado de Terreno',
  ],
};
export const DEFAULT_COUNTRIES = DEFAULTS.countries;
export const DEFAULT_CITIES = DEFAULTS.cities;

const safe = (s) =>
  String(s ?? '').replace(
    /[&<>'"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[c],
  );

function readStoredLists() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    const parsed = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object' && '' in parsed) delete parsed[''];
    return parsed || {};
  } catch {
    return {};
  }
}

function writeStoredLists(data) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {}
}

export function getDynamicList(category, extraValues = []) {
  const stored = category ? readStoredLists() : {};
  const base = (category && DEFAULTS[category]) || [];
  const custom = category && Array.isArray(stored[category]) ? stored[category] : [];
  const merged = new Map();
  for (const item of [...base, ...custom, ...(extraValues || [])]) {
    const clean = String(item || '').trim();
    if (!clean) continue;
    const key = clean
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    if (!merged.has(key)) merged.set(key, clean);
  }
  return [...merged.values()].sort((a, b) => a.localeCompare(b, 'pt'));
}

export function rememberDynamicValue(category, value) {
  const clean = String(value || '').trim();
  if (!category || !clean) return;
  const stored = readStoredLists();
  const list = Array.isArray(stored[category]) ? stored[category] : [];
  const key = clean
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const allExisting = [...(DEFAULTS[category] || []), ...list].map((x) =>
    String(x || '')
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase(),
  );
  if (!allExisting.includes(key)) {
    list.push(clean);
    stored[category] = list;
    writeStoredLists(stored);
  }
}

export function comboInputHtml({
  id = '',
  dataAttr = '',
  category = '',
  value = '',
  placeholder = '',
  required = false,
  extraValues = [],
  esc = safe,
} = {}) {
  const listId = `dl_${category}_${id || Math.random().toString(36).slice(2, 7)}`;
  const items = getDynamicList(category, [value, ...extraValues]);
  return `<div class="combo-field" data-combo-field="${esc(category)}">
    <input ${id ? `id="${esc(id)}"` : ''} ${dataAttr} list="${esc(listId)}" value="${esc(value || '')}"
      placeholder="${esc(placeholder || 'Selecionar ou escrever...')}" ${required ? 'required' : ''}
      autocomplete="off">
    <button type="button" class="combo-arrow-btn" data-combo-toggle title="Ver opções disponíveis" tabindex="-1">▾</button>
    <datalist id="${esc(listId)}">${items.map((x) => `<option value="${esc(x)}"></option>`).join('')}</datalist>
    <div class="combo-dropdown hidden" data-combo-menu>
      ${items.map((x) => `<button type="button" class="combo-option" data-combo-val="${esc(x)}">${esc(x)}</button>`).join('')}
    </div>
  </div>`;
}

export function bindComboFields(root, { onSelect, getItems } = {}) {
  if (!root) return;
  const fields = root.querySelectorAll('[data-combo-field]');
  fields.forEach((wrap) => {
    if (wrap.dataset.comboBound === '1') return;
    wrap.dataset.comboBound = '1';
    const category = wrap.dataset.comboField;
    const input = wrap.querySelector('input');
    const toggle = wrap.querySelector('[data-combo-toggle]');
    const menu = wrap.querySelector('[data-combo-menu]');
    const dl = wrap.querySelector('datalist');
    if (!input || !toggle || !menu) return;

    const refreshMenu = (filterText = '') => {
      const items = getItems ? getItems(category, input) : getDynamicList(category, [input.value]);
      if (dl) dl.innerHTML = items.map((x) => `<option value="${safe(x)}"></option>`).join('');
      const q = String(filterText || '')
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      const filtered = q
        ? items.filter((x) =>
            x
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .toLowerCase()
              .includes(q),
          )
        : items;
      menu.innerHTML = filtered.length
        ? filtered
            .map(
              (x) =>
                `<button type="button" class="combo-option" data-combo-val="${safe(x)}">${safe(x)}</button>`,
            )
            .join('')
        : `<div class="combo-empty">Prime Guardar para adicionar "${safe(input.value)}" à lista</div>`;
    };

    const closeMenu = () => menu.classList.add('hidden');
    const openMenu = (filterText = '') => {
      document.querySelectorAll('[data-combo-menu]:not(.hidden)').forEach((m) => {
        if (m !== menu) m.classList.add('hidden');
      });
      refreshMenu(filterText);
      menu.classList.remove('hidden');
    };

    // Sem isto, o mousedown na seta tira o foco ao campo e o fecho por blur (160 ms) fecha o menu acabado de abrir.
    toggle.addEventListener('mousedown', (e) => e.preventDefault());
    toggle.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (menu.classList.contains('hidden')) {
        openMenu('');
        input.focus();
      } else {
        closeMenu();
      }
    });

    input.addEventListener('input', () => {
      openMenu(input.value);
    });

    input.addEventListener('blur', () => {
      setTimeout(() => {
        if (document.activeElement === input) return;
        closeMenu();
        if (input.value.trim()) rememberDynamicValue(category, input.value.trim());
      }, 160);
    });

    menu.addEventListener('mousedown', (e) => {
      const opt = e.target.closest('[data-combo-val]');
      if (!opt) return;
      e.preventDefault();
      const chosen = opt.dataset.comboVal;
      input.value = chosen;
      rememberDynamicValue(category, chosen);
      closeMenu();
      input.dispatchEvent(new Event('change', { bubbles: true }));
      if (onSelect) onSelect(category, chosen, input);
    });
  });
}

// Helpers para Horários Diários de Antecipação, Montagem e Desmontagem + Feira (só Datas)
const splitDt = (v) => {
  const s = String(v || '').trim();
  if (!s) return { date: '', time: '' };
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/);
  return { date: m?.[1] || s.slice(0, 10), time: m?.[2] || '' };
};

function addDaysIso(isoDate, days = 1) {
  if (!isoDate) return '';
  const d = new Date(isoDate.slice(0, 10) + 'T12:00:00');
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function extractPhaseDays(
  fair = {},
  phaseKey = 'build',
  startField = 'buildStart',
  endField = 'buildEnd',
) {
  const saved = fair?.phaseSchedule?.[phaseKey];
  if (Array.isArray(saved) && saved.length) {
    return saved.map((r) => ({
      date: String(r.date || '').slice(0, 10),
      startTime: String(r.startTime || ''),
      endTime: String(r.endTime || ''),
    }));
  }
  const s = splitDt(fair?.[startField]);
  const e = splitDt(fair?.[endField]);
  if (!s.date && !e.date) return [{ date: '', startTime: '', endTime: '' }];
  if (!e.date || s.date === e.date) {
    return [{ date: s.date || e.date, startTime: s.time || '', endTime: e.time || '' }];
  }
  const rows = [];
  let cur = s.date;
  let guard = 0;
  while (cur && cur <= e.date && guard < 25) {
    rows.push({
      date: cur,
      startTime: s.time || '08:00',
      endTime: e.time || '19:00',
    });
    cur = addDaysIso(cur, 1);
    guard++;
  }
  return rows.length ? rows : [{ date: s.date, startTime: s.time, endTime: e.time }];
}

function renderPhaseDayRow(phasePrefix, row = {}, idx = 0, esc = safe) {
  const isFirst = idx === 0;
  return `<div class="phase-day-row" data-phase-day-row="${esc(phasePrefix)}">
    <input type="date" aria-label="Data do dia ${idx + 1}" data-day-date ${isFirst ? `id="${esc(phasePrefix)}StartDate"` : ''} value="${esc(row.date || '')}">
    <input type="time" aria-label="Hora de início" data-day-start ${isFirst ? `id="${esc(phasePrefix)}StartTime"` : ''} value="${esc(row.startTime || '')}">
    <input type="time" aria-label="Hora de fim" data-day-end value="${esc(row.endTime || '')}">
    <button type="button" class="icon-btn danger phase-day-remove" data-phase-day-remove title="Remover este dia">×</button>
  </div>`;
}

export function renderFairScheduleSectionHtml(old = {}, esc = safe) {
  const antDays = extractPhaseDays(old, 'anticipation', 'anticipationStart', 'anticipationEnd');
  const buildDays = extractPhaseDays(old, 'build', 'buildStart', 'buildEnd');
  const disDays = extractPhaseDays(old, 'dismantle', 'dismantleStart', 'dismantleEnd');
  const evStart = splitDt(old.eventStart);
  const evEnd = splitDt(old.eventEnd);

  const phaseBox = (title, sub, phaseKey, prefix, days) => `
    <section class="phase-card phase-days-box" data-phase-box="${esc(phaseKey)}" data-phase-prefix="${esc(prefix)}">
      <div class="phase-card-head"><b>${title}</b>${sub ? `<small>${esc(sub)}</small>` : ''}<button
        type="button" class="btn compact phase-add-day-btn"
        data-phase-add-day="${esc(phaseKey)}">+ Dia</button></div>
      <div class="phase-day-cols"><span>Data</span><span>Início</span><span>Fim</span><span></span></div>
      <div class="phase-days-list" data-phase-days-list="${esc(phaseKey)}">
        ${days.map((r, i) => renderPhaseDayRow(prefix, r, i, esc)).join('')}
      </div>
      <input type="hidden" id="${esc(prefix)}EndDate" value="${esc(days[days.length - 1]?.date || '')}">
      <input type="hidden" id="${esc(prefix)}EndTime" value="${esc(days[days.length - 1]?.endTime || '')}">
    </section>
  `;

  return `
    <div class="fair-schedule full">
      <div class="fair-schedule-head"><b>Horários</b><small>Um dia por linha, com a hora de entrada e de saída do pavilhão. Na Feira basta a data de início e de fim.</small></div>
      <div class="fair-schedule-grid">
        ${phaseBox('🔧 Antecipação', 'opcional', 'anticipation', 'fAnt', antDays)}
        ${phaseBox('🏗️ Montagem', '', 'build', 'fBuild', buildDays)}
        <section class="phase-card phase-event-only">
          <div class="phase-card-head"><b>🎯 Feira</b><small>evento</small></div>
          <div class="phase-event-grid">
            <label>Início<input id="fEventStartDate" type="date" value="${esc(evStart.date)}"></label>
            <label>Fim<input id="fEventEndDate" type="date" value="${esc(evEnd.date)}"></label>
          </div>
          <input type="hidden" id="fEventStartTime" value="">
          <input type="hidden" id="fEventEndTime" value="">
        </section>
        ${phaseBox('📦 Desmontagem', '', 'dismantle', 'fDis', disDays)}
      </div>
    </div>
  `;
}

export function bindFairScheduleSection(root) {
  if (!root) return;
  root.querySelectorAll('[data-phase-box]').forEach((box) => {
    const phaseKey = box.dataset.phaseBox;
    const prefix = box.dataset.phasePrefix;
    const list = box.querySelector(`[data-phase-days-list="${phaseKey}"]`);
    const addBtn = box.querySelector(`[data-phase-add-day="${phaseKey}"]`);

    const reindexRows = () => {
      const rows = [...list.querySelectorAll('.phase-day-row')];
      rows.forEach((r, idx) => {
        const lbl = r.querySelector('label span');
        if (lbl) lbl.textContent = `Dia ${idx + 1} (Data)`;
        const dIn = r.querySelector('[data-day-date]');
        const sIn = r.querySelector('[data-day-start]');
        if (idx === 0) {
          if (dIn) dIn.id = `${prefix}StartDate`;
          if (sIn) sIn.id = `${prefix}StartTime`;
        } else {
          if (dIn && dIn.id === `${prefix}StartDate`) dIn.removeAttribute('id');
          if (sIn && sIn.id === `${prefix}StartTime`) sIn.removeAttribute('id');
        }
      });
    };

    const bindRemovers = () => {
      list.querySelectorAll('[data-phase-day-remove]').forEach((btn) => {
        btn.onclick = () => {
          const rows = list.querySelectorAll('.phase-day-row');
          if (rows.length <= 1) {
            const r = rows[0];
            r.querySelector('[data-day-date]').value = '';
            r.querySelector('[data-day-start]').value = '';
            r.querySelector('[data-day-end]').value = '';
            return;
          }
          btn.closest('.phase-day-row')?.remove();
          reindexRows();
        };
      });
    };

    if (addBtn) {
      addBtn.onclick = () => {
        const rows = [...list.querySelectorAll('.phase-day-row')];
        const lastRow = rows[rows.length - 1];
        const lastDate = lastRow?.querySelector('[data-day-date]')?.value || '';
        const lastStart = lastRow?.querySelector('[data-day-start]')?.value || '08:00';
        const lastEnd = lastRow?.querySelector('[data-day-end]')?.value || '19:00';
        const nextDate = lastDate ? addDaysIso(lastDate, 1) : '';
        list.insertAdjacentHTML(
          'beforeend',
          renderPhaseDayRow(prefix, { date: nextDate, startTime: lastStart, endTime: lastEnd }, rows.length),
        );
        reindexRows();
        bindRemovers();
      };
    }

    bindRemovers();
  });
}

export function readFairScheduleSection(root, phaseValueFn) {
  const compose = phaseValueFn || ((d, t) => (d ? (t ? `${d}T${t}` : d) : ''));
  const phaseSchedule = {};
  const bounds = {};

  for (const [phaseKey, startKey, endKey] of [
    ['anticipation', 'anticipationStart', 'anticipationEnd'],
    ['build', 'buildStart', 'buildEnd'],
    ['dismantle', 'dismantleStart', 'dismantleEnd'],
  ]) {
    const list = root?.querySelector(`[data-phase-days-list="${phaseKey}"]`);
    const rawRows = list
      ? [...list.querySelectorAll('.phase-day-row')]
          .map((r) => ({
            date: r.querySelector('[data-day-date]')?.value || '',
            startTime: r.querySelector('[data-day-start]')?.value || '',
            endTime: r.querySelector('[data-day-end]')?.value || '',
          }))
          .filter((r) => r.date)
      : [];
    rawRows.sort((a, b) => a.date.localeCompare(b.date));
    phaseSchedule[phaseKey] = rawRows;
    if (rawRows.length) {
      const first = rawRows[0];
      const last = rawRows[rawRows.length - 1];
      bounds[startKey] = compose(first.date, first.startTime);
      bounds[endKey] = compose(last.date, last.endTime);
    } else {
      bounds[startKey] = '';
      bounds[endKey] = '';
    }
  }

  const evStart = root?.querySelector('#fEventStartDate')?.value || '';
  const evEnd = root?.querySelector('#fEventEndDate')?.value || '';

  return {
    ...bounds,
    eventStart: evStart,
    eventEnd: evEnd || evStart,
    phaseSchedule,
  };
}
