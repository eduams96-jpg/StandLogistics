// Stand Logistics — Vista Kanban de Feiras por Estado Operacional

export const KANBAN_COLUMNS = [
  { key: 'Em Orçamentação', label: '📝 Em Orçamentação', tone: '#64748b' },
  { key: 'Adjudicado', label: '🤝 Adjudicado', tone: '#0284c7' },
  { key: 'Em preparação', label: '🛠️ Em Preparação', tone: '#d97706' },
  { key: 'Em curso', label: '🚀 Em Curso', tone: '#2563eb' },
  { key: 'Concluída', label: '✅ Concluída', tone: '#16a34a' },
];

export function buildFairKanbanColumns(
  fairs = [],
  { projects = [], team = [], today = new Date().toISOString().slice(0, 10) } = {},
) {
  const projCountByFair = new Map();
  for (const p of projects || []) {
    if (p.archived) continue;
    const fid = String(p.fairId || '');
    projCountByFair.set(fid, (projCountByFair.get(fid) || 0) + 1);
  }

  const teamCountByFair = new Map();
  for (const t of team || []) {
    if (t.archived) continue;
    const fid = String(t.fairId || '');
    if (!teamCountByFair.has(fid)) teamCountByFair.set(fid, new Set());
    if (t.workerId) teamCountByFair.get(fid).add(String(t.workerId));
  }

  const todayMs = new Date(today + 'T12:00:00').getTime();
  const cols = new Map(KANBAN_COLUMNS.map((c) => [c.key, { ...c, items: [] }]));

  for (const f of fairs || []) {
    if (f.archived) continue;
    const st = f.isClosed ? 'Concluída' : cols.has(f.state) ? f.state : 'Em preparação';
    const start = String(f.buildStart || f.anticipationStart || f.eventStart || '').slice(0, 10);
    const end = String(f.dismantleEnd || f.eventEnd || start).slice(0, 10);
    let daysToStart = null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(start)) {
      daysToStart = Math.round((new Date(start + 'T12:00:00').getTime() - todayMs) / 86400000);
    }
    cols.get(st).items.push({
      ...f,
      kanbanState: st,
      start,
      end,
      daysToStart,
      projectCount: projCountByFair.get(String(f.id)) || 0,
      teamCount: teamCountByFair.get(String(f.id))?.size || 0,
    });
  }

  for (const col of cols.values()) {
    col.items.sort((a, b) => String(a.start || '9999').localeCompare(String(b.start || '9999')));
  }

  return [...cols.values()];
}

export function renderFairKanbanHtml(
  columns = [],
  { esc = (v) => String(v ?? ''), fmtDate = (v) => v || '—', canEdit = true } = {},
) {
  const colKeys = KANBAN_COLUMNS.map((c) => c.key);

  return `
    <div class="fair-kanban-board fkb-grid-gtc-gap12-aistart">
      ${columns
        .map((col) => {
          const colIdx = colKeys.indexOf(col.key);
          const prevState = colIdx > 0 ? colKeys[colIdx - 1] : '';
          const nextState = colIdx >= 0 && colIdx < colKeys.length - 1 ? colKeys[colIdx + 1] : '';

          return `
          <div class="kanban-col" data-kanban-drop="${esc(col.key)}"
            style="background:#f8fafc;border:1px solid #e2e8f0;border-top:3px solid ${col.tone};border-radius:8px;padding:10px;min-height:260px">
            <div class="fkb-flex-between-aicenter-mb10">
              <b class="fkb-fs12-c">${esc(col.label)}</b>
              <span class="tag fkb-b700">${col.items.length}</span>
            </div>
            <div class="fkb-grid-gap8">
              ${
                col.items.length
                  ? col.items
                      .map((f) => {
                        const badge =
                          f.daysToStart === null
                            ? ''
                            : f.daysToStart < 0
                              ? `<span class="fkb-fs10-c">Há ${Math.abs(f.daysToStart)}d</span>`
                              : f.daysToStart === 0
                                ? '<span class="fkb-fs10-c-b700">Hoje!</span>'
                                : f.daysToStart <= 14
                                  ? `<span class="fkb-fs10-c-b7002">Em ${f.daysToStart}d</span>`
                                  : `<span class="fkb-fs10-c2">Em ${f.daysToStart}d</span>`;

                        return `
                  <article class="kanban-card fkb-bg-bd-r-p10" draggable="${canEdit ? 'true' : 'false'}"
                    data-kanban-fair="${esc(f.id)}">
                    <div class="fkb-flex-between-aistart-gap4">
                      <button type="button" class="link-btn fkb-left-fs13-b700-c" data-open-fair="${esc(f.id)}">${esc(f.name || 'Feira')}</button>
                      ${badge}
                    </div>
                    <div class="fkb-fs11-c-mt4">${esc([f.city, f.country].filter(Boolean).join(' · ') || 'Local por definir')}</div>
                    <div class="fkb-fs11-c-mt3">📅 ${fmtDate(f.start)}${f.end && f.end !== f.start ? ` → ${fmtDate(f.end)}` : ''}</div>
                    <div class="fkb-flex-between-aicenter-mt8">
                      <span>📐 <b>${f.projectCount}</b> stand(s) · 👷 <b>${f.teamCount}</b></span>
                      ${
                        canEdit
                          ? `
                        <span class="fkb-iflex-gap3">
                          ${prevState ? `<button type="button" class="icon-btn" title="Mover para ${esc(prevState)}" data-kanban-move="${esc(f.id)}|${esc(prevState)}">←</button>` : ''}
                          ${nextState ? `<button type="button" class="icon-btn" title="Avançar para ${esc(nextState)}" data-kanban-move="${esc(f.id)}|${esc(nextState)}">→</button>` : ''}
                        </span>
                      `
                          : ''
                      }
                    </div>
                  </article>
                `;
                      })
                      .join('')
                  : '<div class="fkb-fs11-c-center-p24-6">Sem feiras nesta fase</div>'
              }
            </div>
          </div>
        `;
        })
        .join('')}
    </div>
  `;
}

export function bindFairKanbanEvents(host, { items = [], api, toast, openFairDetail, onRefresh } = {}) {
  if (!host) return;

  const moveFairState = async (fid, targetState) => {
    const old = items.find((x) => String(x.id) === String(fid));
    if (!old || old.state === targetState) return;
    await api('/records/fair/' + encodeURIComponent(fid), {
      method: 'PATCH',
      json: {
        ...old,
        state: targetState,
        isClosed: targetState === 'Concluída' ? true : false,
      },
    });
    toast(`"${old.name}" movida para ${targetState}`);
    if (onRefresh) onRefresh();
  };

  host.querySelectorAll('[data-kanban-fair]').forEach((card) => {
    card.ondragstart = (e) => {
      e.dataTransfer.setData('text/plain', card.dataset.kanbanFair);
      e.dataTransfer.effectAllowed = 'move';
    };
  });

  host.querySelectorAll('[data-kanban-drop]').forEach((col) => {
    col.ondragover = (e) => {
      e.preventDefault();
      col.style.background = '#eff6ff';
    };
    col.ondragleave = () => {
      col.style.background = '#f8fafc';
    };
    col.ondrop = (e) => {
      e.preventDefault();
      col.style.background = '#f8fafc';
      const fid = e.dataTransfer.getData('text/plain');
      const targetState = col.dataset.kanbanDrop;
      if (fid && targetState) moveFairState(fid, targetState);
    };
  });

  host.onclick = (e) => {
    const moveBtn = e.target.closest('[data-kanban-move]');
    if (moveBtn) {
      e.stopPropagation();
      const [fid, nextState] = moveBtn.dataset.kanbanMove.split('|');
      return moveFairState(fid, nextState);
    }
    const openBtn = e.target.closest('[data-open-fair]');
    if (openBtn) {
      return openFairDetail(openBtn.dataset.openFair);
    }
  };
}
