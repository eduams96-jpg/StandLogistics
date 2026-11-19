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
    <div class="fair-kanban-board" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;align-items:start;margin-top:8px">
      ${columns
        .map((col) => {
          const colIdx = colKeys.indexOf(col.key);
          const prevState = colIdx > 0 ? colKeys[colIdx - 1] : '';
          const nextState = colIdx >= 0 && colIdx < colKeys.length - 1 ? colKeys[colIdx + 1] : '';

          return `
          <div class="kanban-col" data-kanban-drop="${esc(col.key)}"
            style="background:#f8fafc;border:1px solid #e2e8f0;border-top:3px solid ${col.tone};border-radius:8px;padding:10px;min-height:260px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;padding-bottom:6px;border-bottom:1px solid #e2e8f0">
              <b style="font-size:12px;color:#0f172a">${esc(col.label)}</b>
              <span class="tag" style="font-weight:700">${col.items.length}</span>
            </div>
            <div style="display:grid;gap:8px">
              ${
                col.items.length
                  ? col.items
                      .map((f) => {
                        const badge =
                          f.daysToStart === null
                            ? ''
                            : f.daysToStart < 0
                              ? `<span style="font-size:10px;color:#64748b">Há ${Math.abs(f.daysToStart)}d</span>`
                              : f.daysToStart === 0
                                ? '<span style="font-size:10px;color:#dc2626;font-weight:700">Hoje!</span>'
                                : f.daysToStart <= 14
                                  ? `<span style="font-size:10px;color:#d97706;font-weight:700">Em ${f.daysToStart}d</span>`
                                  : `<span style="font-size:10px;color:#475569">Em ${f.daysToStart}d</span>`;

                        return `
                  <article class="kanban-card" draggable="${canEdit ? 'true' : 'false'}"
                    data-kanban-fair="${esc(f.id)}"
                    style="background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:10px;box-shadow:0 1px 3px rgba(0,0,0,.04);cursor:pointer">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:4px">
                      <button type="button" class="link-btn" data-open-fair="${esc(f.id)}" style="text-align:left;font-size:13px;font-weight:700;color:#0f172a">${esc(f.name || 'Feira')}</button>
                      ${badge}
                    </div>
                    <div style="font-size:11px;color:#475569;margin-top:4px">${esc([f.city, f.country].filter(Boolean).join(' · ') || 'Local por definir')}</div>
                    <div style="font-size:11px;color:#64748b;margin-top:3px">📅 ${fmtDate(f.start)}${f.end && f.end !== f.start ? ` → ${fmtDate(f.end)}` : ''}</div>
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;padding-top:6px;border-top:1px dashed #e2e8f0;font-size:11px;color:#334155">
                      <span>📐 <b>${f.projectCount}</b> stand(s) · 👷 <b>${f.teamCount}</b></span>
                      ${
                        canEdit
                          ? `
                        <span style="display:inline-flex;gap:3px">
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
                  : '<div style="font-size:11px;color:#94a3b8;text-align:center;padding:24px 6px">Sem feiras nesta fase</div>'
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
