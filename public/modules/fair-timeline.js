// Linha do tempo (Gantt) multi-feira — puro no modelo e carregado à vez.
const day = (v) => {
  const s = String(v || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
};

const toMs = (d) => Date.parse(`${d}T12:00:00Z`);
const diffDays = (a, b) => Math.round((toMs(b) - toMs(a)) / 864e5);

export function buildFairTimelineModel(fairs = [], { today = '' } = {}) {
  const rows = (fairs || [])
    .map((f) => {
      const start = day(f.anticipationStart) || day(f.buildStart) || day(f.eventStart);
      const end =
        day(f.dismantleEnd) || day(f.dismantleStart) || day(f.eventEnd) || day(f.eventStart) || start;
      if (!start || !end) return null;
      return {
        id: f.id,
        name: f.name || 'Feira',
        city: f.city || '',
        state: f.state || '',
        start,
        end: end < start ? start : end,
        buildStart: day(f.buildStart),
        eventStart: day(f.eventStart),
        eventEnd: day(f.eventEnd),
        dismantleEnd: day(f.dismantleEnd),
        overlap: false,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name, 'pt'));

  if (!rows.length) return { minDay: '', maxDay: '', totalDays: 0, todayPct: null, rows: [] };

  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      if (rows[j].start <= rows[i].end && rows[j].end >= rows[i].start) {
        rows[i].overlap = true;
        rows[j].overlap = true;
      }
    }
  }

  const minDay = rows.reduce((m, r) => (r.start < m ? r.start : m), rows[0].start);
  const maxDay = rows.reduce((m, r) => (r.end > m ? r.end : m), rows[0].end);
  const totalDays = Math.max(1, diffDays(minDay, maxDay) + 1);
  const pct = (d) => Math.max(0, Math.min(100, (diffDays(minDay, d) / totalDays) * 100));
  const now = day(today);
  const todayPct = now && now >= minDay && now <= maxDay ? Number(pct(now).toFixed(2)) : null;

  for (const r of rows) {
    const left = pct(r.start);
    const span = Math.max(2, ((diffDays(r.start, r.end) + 1) / totalDays) * 100);
    r.leftPct = Number(left.toFixed(2));
    r.widthPct = Number(Math.min(100 - r.leftPct, span).toFixed(2));
  }
  return { minDay, maxDay, totalDays, todayPct, rows };
}

export function openFairTimelineModal(fairs, { modal, closeModal, esc, fmtDate, openFairDetail }) {
  const today = new Date().toISOString().slice(0, 10);
  const model = buildFairTimelineModel(fairs, { today });
  const body = model.rows.length
    ? `<div class="tl-axis"><span>${fmtDate(model.minDay)}</span><span>${model.totalDays} dias</span><span>${fmtDate(model.maxDay)}</span></div>
       <div class="tl-list">${model.rows
         .map(
           (r) => `<button type="button" class="tl-row" data-tl-fair="${esc(r.id)}">
             <span class="tl-label"><b>${esc(r.name)}</b><small>${fmtDate(r.start)} → ${fmtDate(r.end)}</small></span>
             <span class="tl-track">
               ${model.todayPct != null ? `<i class="tl-today" style="--tl-today:${model.todayPct}%"></i>` : ''}
               <i class="tl-bar ${r.overlap ? 'overlap' : ''}" style="--tl-left:${r.leftPct}%;--tl-width:${r.widthPct}%"></i>
             </span>
             <span class="tl-meta">${r.overlap ? '<span class="tag tl-tag-warn">Sobreposição</span>' : '<span class="tag">Livre</span>'}</span>
           </button>`,
         )
         .join('')}</div>`
    : '<div class="empty">Sem feiras com datas definidas para mostrar na linha do tempo.</div>';

  modal(
    `<div class="modal-head"><div><h3>Linha do tempo das Feiras</h3><small>${model.rows.length} feiras ordenadas por início</small></div><button class="btn" data-close>Fechar</button></div>${body}`,
    { width: 960 },
  );
  document.querySelectorAll('[data-tl-fair]').forEach((b) => {
    b.onclick = () => {
      closeModal(false);
      openFairDetail(b.dataset.tlFair);
    };
  });
}
