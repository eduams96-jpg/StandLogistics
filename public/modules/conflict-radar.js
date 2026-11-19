const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
// Stand Logistics — Detetor e Mapa Visual de Sobreposições (Equipa & Camiões em Simultâneo)

const normDate = (v) => {
  const s = String(v || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
};

const normPlate = (v) =>
  String(v || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();

export function fairOperationalWindow(f = {}) {
  const start = normDate(f.anticipationStart || f.buildStart || f.eventStart);
  const end = normDate(f.dismantleEnd || f.eventEnd || f.buildEnd || start);
  return { start, end: end && start && end >= start ? end : start };
}

export function computeOverlapWindow(s1, e1, s2, e2) {
  const aS = normDate(s1),
    aE = normDate(e1 || s1);
  const bS = normDate(s2),
    bE = normDate(e2 || s2);
  if (!aS || !aE || !bS || !bE) return null;
  if (aS > bE || bS > aE) return null;
  const overlapStart = aS > bS ? aS : bS;
  const overlapEnd = aE < bE ? aE : bE;
  const days = Math.max(
    1,
    Math.round((new Date(overlapEnd + 'T12:00:00') - new Date(overlapStart + 'T12:00:00')) / 86400000) + 1,
  );
  return { overlapStart, overlapEnd, days };
}

export function analyzeResourceOverlaps({
  fairs = [],
  team = [],
  workers = [],
  trucks = [],
  availability = [],
  focusFairId = '',
} = {}) {
  const activeFairs = fairs
    .filter((f) => !f.archived && !f.isClosed && f.state !== 'Concluída' && f.state !== 'Cancelada')
    .map((f) => ({ ...f, _win: fairOperationalWindow(f) }))
    .filter((f) => f._win.start)
    .sort((a, b) => a._win.start.localeCompare(b._win.start));

  const wm = new Map(workers.map((w) => [String(w.id), w]));
  const concurrentFairPairs = [];
  const workerConflicts = [];
  const truckConflicts = [];
  const fairConflictCount = new Map();
  const bumpFair = (id) => fairConflictCount.set(String(id), (fairConflictCount.get(String(id)) || 0) + 1);

  for (let i = 0; i < activeFairs.length; i++) {
    const fA = activeFairs[i];
    const teamA = team.filter((x) => !x.archived && String(x.fairId) === String(fA.id));
    const teamSetA = new Set(teamA.map((x) => String(x.workerId)));
    const trucksA = trucks.filter((x) => !x.archived && String(x.fairId) === String(fA.id));

    // Verificar indisponibilidades (férias/baixas) sobrepostas na própria feira
    for (const wid of teamSetA) {
      const w = wm.get(wid);
      for (const av of availability.filter((x) => !x.archived && String(x.workerId) === wid)) {
        const ow = computeOverlapWindow(
          fA._win.start,
          fA._win.end,
          av.startDate || av.start,
          av.endDate || av.end,
        );
        if (ow) {
          if (!focusFairId || String(fA.id) === String(focusFairId)) {
            workerConflicts.push({
              kind: 'unavailability',
              workerId: wid,
              workerName: w?.name || 'Trabalhador',
              role: w?.role || '',
              company: w?.company || '',
              fairA: fA,
              fairB: null,
              reason: av.reason || av.type || 'Indisponível',
              ...ow,
            });
            bumpFair(fA.id);
          }
        }
      }
    }

    for (let j = i + 1; j < activeFairs.length; j++) {
      const fB = activeFairs[j];
      const ow = computeOverlapWindow(fA._win.start, fA._win.end, fB._win.start, fB._win.end);
      if (!ow) continue;
      if (focusFairId && String(fA.id) !== String(focusFairId) && String(fB.id) !== String(focusFairId))
        continue;

      const teamB = team.filter((x) => !x.archived && String(x.fairId) === String(fB.id));
      const sharedWorkers = [];
      const seenWid = new Set();
      for (const tb of teamB) {
        const wid = String(tb.workerId);
        if (teamSetA.has(wid) && !seenWid.has(wid)) {
          seenWid.add(wid);
          const w = wm.get(wid);
          const conflict = {
            kind: 'fair_overlap',
            workerId: wid,
            workerName: w?.name || 'Trabalhador',
            role: tb.role || w?.role || '',
            company: w?.company || '',
            fairA: fA,
            fairB: fB,
            ...ow,
          };
          workerConflicts.push(conflict);
          sharedWorkers.push(conflict);
          bumpFair(fA.id);
          bumpFair(fB.id);
        }
      }

      const trucksB = trucks.filter((x) => !x.archived && String(x.fairId) === String(fB.id));
      const sharedTrucks = [];
      const seenPlates = new Set();
      for (const tA of trucksA) {
        const pA = normPlate(tA.plate);
        if (!pA) continue;
        for (const tB of trucksB) {
          const pB = normPlate(tB.plate);
          if (pA === pB && !seenPlates.has(pA)) {
            seenPlates.add(pA);
            const tConflict = {
              plate: tA.plate || tB.plate,
              company: tA.company || tB.company || 'Viatura',
              driver: tA.driver || tB.driver || '',
              fairA: fA,
              fairB: fB,
              ...ow,
            };
            truckConflicts.push(tConflict);
            sharedTrucks.push(tConflict);
            bumpFair(fA.id);
            bumpFair(fB.id);
          }
        }
      }

      concurrentFairPairs.push({
        fairA: fA,
        fairB: fB,
        ...ow,
        sharedWorkers,
        sharedTrucks,
      });
    }
  }

  const minStart = activeFairs.length ? activeFairs[0]._win.start : '';
  const maxEnd = activeFairs.reduce((m, f) => (f._win.end > m ? f._win.end : m), minStart);
  const spanDays =
    minStart && maxEnd
      ? Math.max(
          1,
          Math.round((new Date(maxEnd + 'T12:00:00') - new Date(minStart + 'T12:00:00')) / 86400000) + 1,
        )
      : 1;

  const timelineFairs = activeFairs.map((f) => {
    const offsetDays = minStart
      ? Math.max(
          0,
          Math.round((new Date(f._win.start + 'T12:00:00') - new Date(minStart + 'T12:00:00')) / 86400000),
        )
      : 0;
    const durationDays = Math.max(
      1,
      Math.round((new Date(f._win.end + 'T12:00:00') - new Date(f._win.start + 'T12:00:00')) / 86400000) + 1,
    );
    const leftPct = Math.min(95, Math.round((offsetDays / spanDays) * 100));
    const widthPct = Math.max(5, Math.min(100 - leftPct, Math.round((durationDays / spanDays) * 100)));
    const teamCount = new Set(
      team.filter((x) => !x.archived && String(x.fairId) === String(f.id)).map((x) => String(x.workerId)),
    ).size;
    const truckCount = trucks.filter((x) => !x.archived && String(x.fairId) === String(f.id)).length;
    const conflicts = fairConflictCount.get(String(f.id)) || 0;
    return {
      fair: f,
      start: f._win.start,
      end: f._win.end,
      durationDays,
      leftPct,
      widthPct,
      teamCount,
      truckCount,
      conflicts,
    };
  });

  return {
    activeFairsCount: activeFairs.length,
    concurrentFairPairs,
    workerConflicts,
    truckConflicts,
    timelineFairs,
    minStart,
    maxEnd,
  };
}

export async function openConflictRadarModal(ctx, focusFairId = '') {
  const { $, esc, modal, closeModal, records, fmtDate, openFairDetail, workerProfile } = ctx;
  const [fairs, team, workers, trucks, availability] = await Promise.all([
    records('fair', { archived: 'all' }),
    records('fair_team', { archived: 'all' }),
    records('worker', { archived: 'all' }),
    records('truck', { archived: 'all' }),
    records('availability', { archived: 'all' }),
  ]);

  let currentFocus = focusFairId || '';

  const renderModalBody = () => {
    const report = analyzeResourceOverlaps({
      fairs,
      team,
      workers,
      trucks,
      availability,
      focusFairId: currentFocus,
    });
    const fmt = (d) => (fmtDate ? fmtDate(d) : d);
    const totalConflicts = report.workerConflicts.length + report.truckConflicts.length;

    modal(`
      <div class="modal-head">
        <div>
          <h3>📅 Detetor & Mapa Visual de Sobreposições</h3>
          <small>Cruzamento em tempo real de equipas, indisponibilidades e camiões entre feiras simultâneas.</small>
        </div>
        <div class="actions">
          ${focusFairId ? `<button class="btn" id="conflictToggleScope">${currentFocus ? 'Ver Todas as Feiras' : 'Filtrar só esta Feira'}</button>` : ''}
          <button class="btn" data-close>Fechar</button>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:14px">
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px 12px">
          <small style="color:#64748b;font-size:11px;display:block">FEIRAS ATIVAS</small>
          <b style="font-size:20px;color:#0f172a">${report.activeFairsCount}</b>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px 12px">
          <small style="color:#64748b;font-size:11px;display:block">FRENTES SIMULTÂNEAS</small>
          <b style="font-size:20px;color:${report.concurrentFairPairs.length ? '#d97706' : '#0f172a'}">${report.concurrentFairPairs.length}</b>
        </div>
        <div style="background:${report.workerConflicts.length ? '#fef2f2' : '#f0fdf4'};border:1px solid ${report.workerConflicts.length ? '#fecaca' : '#bbf7d0'};border-radius:8px;padding:10px 12px">
          <small style="color:#64748b;font-size:11px;display:block">CONFLITOS DE EQUIPA</small>
          <b style="font-size:20px;color:${report.workerConflicts.length ? '#dc2626' : '#16a34a'}">${report.workerConflicts.length}</b>
        </div>
        <div style="background:${report.truckConflicts.length ? '#fef2f2' : '#f0fdf4'};border:1px solid ${report.truckConflicts.length ? '#fecaca' : '#bbf7d0'};border-radius:8px;padding:10px 12px">
          <small style="color:#64748b;font-size:11px;display:block">CONFLITOS DE CAMIÕES</small>
          <b style="font-size:20px;color:${report.truckConflicts.length ? '#dc2626' : '#16a34a'}">${report.truckConflicts.length}</b>
        </div>
      </div>

      <div style="max-height:62vh;overflow-y:auto;padding-right:4px">
        <h4 style="margin:6px 0 8px;font-size:13px;color:#334155">1. Conflitos de Recursos Detetados (${totalConflicts})</h4>
        ${
          totalConflicts === 0
            ? `<div style="background:#f0fdf4;border:1px solid #bbf7d0;color:#166534;padding:12px 14px;border-radius:8px;margin-bottom:14px;font-size:13px">
               <b>✓ Sem conflitos de recursos!</b> Nenhum trabalhador ou camião está alocado em duplicado em datas sobrepostas.
             </div>`
            : `<div style="display:grid;gap:8px;margin-bottom:16px">
               ${report.workerConflicts
                 .map(
                   (c) => `
                 <div class="mini-row action-row" style="background:#fef2f2;border:1px solid #fecaca;padding:8px 12px;border-radius:8px">
                   <div>
                     <b style="color:#991b1b">👷 ${esc(c.workerName)}</b>
                     ${c.role ? `<small style="color:#7f1d1d"> (${esc(c.role)})</small>` : ''}
                     <div style="font-size:12px;color:#7f1d1d;margin-top:2px">
                       ${
                         c.kind === 'fair_overlap'
                           ? `Alocado em simultâneo: <b>${esc(c.fairA.name)}</b> ↔ <b>${esc(c.fairB.name)}</b> (${fmt(c.overlapStart)} → ${fmt(c.overlapEnd)} · ${c.days}d)`
                           : `Indisponível (${esc(c.reason)}) durante <b>${esc(c.fairA.name)}</b> (${fmt(c.overlapStart)} → ${fmt(c.overlapEnd)})`
                       }
                     </div>
                   </div>
                   <div class="row-actions">
                     <button class="btn" data-conflict-worker="${esc(c.workerId)}">Ver Pessoa</button>
                     <button class="btn" data-conflict-fair="${esc(c.fairA.id)}">${esc(c.fairA.name)}</button>
                     ${c.fairB ? `<button class="btn" data-conflict-fair="${esc(c.fairB.id)}">${esc(c.fairB.name)}</button>` : ''}
                   </div>
                 </div>
               `,
                 )
                 .join('')}
               ${report.truckConflicts
                 .map(
                   (tc) => `
                 <div class="mini-row action-row" style="background:#fff7ed;border:1px solid #fed7aa;padding:8px 12px;border-radius:8px">
                   <div>
                     <b style="color:#9a3412">🚛 Matrícula ${esc(tc.plate)}</b> <small style="color:#7c2d12">(${esc(tc.company)}${tc.driver ? ' · ' + esc(tc.driver) : ''})</small>
                     <div style="font-size:12px;color:#7c2d12;margin-top:2px">
                       Camião atribuído a 2 feiras concorrentes: <b>${esc(tc.fairA.name)}</b> ↔ <b>${esc(tc.fairB.name)}</b> (${fmt(tc.overlapStart)} → ${fmt(tc.overlapEnd)} · ${tc.days}d)
                     </div>
                   </div>
                   <div class="row-actions">
                     <button class="btn" data-conflict-fair="${esc(tc.fairA.id)}">${esc(tc.fairA.name)}</button>
                     <button class="btn" data-conflict-fair="${esc(tc.fairB.id)}">${esc(tc.fairB.name)}</button>
                   </div>
                 </div>
               `,
                 )
                 .join('')}
             </div>`
        }

        <h4 class="conflict-section-title">2. Linha do tempo das Feiras ativas (${report.timelineFairs.length})</h4>
        ${
          report.timelineFairs.length
            ? (() => {
                const day = (v) => new Date(String(v).slice(0, 10) + 'T12:00:00');
                const t0 = day(
                  report.timelineFairs.reduce(
                    (m, x) => (x.start < m ? x.start : m),
                    report.timelineFairs[0].start,
                  ),
                );
                const t1 = day(
                  report.timelineFairs.reduce((m, x) => (x.end > m ? x.end : m), report.timelineFairs[0].end),
                );
                const span = Math.max(1, Math.round((t1 - t0) / 86400000) + 1);
                const pct = (d) => Math.max(0, Math.min(100, (Math.round((d - t0) / 86400000) / span) * 100));
                const months = [];
                for (
                  let m = new Date(t0.getFullYear(), t0.getMonth(), 1, 12);
                  m <= t1;
                  m = new Date(m.getFullYear(), m.getMonth() + 1, 1, 12)
                )
                  months.push(m);
                return `<div class="conflict-timeline">
                <div class="ct-row ct-axis"><span></span><div class="ct-track">${months
                  .map(
                    (m) => `<i
                  style="left:${pct(m < t0 ? t0 : m)}%">${m.toLocaleDateString('pt-PT', { month: 'short' })}${m.getMonth() === 0 || m === months[0] ? ' ' + String(m.getFullYear()).slice(2) : ''}</i>`,
                  )
                  .join('')}</div>
                  <span></span></div>
                ${report.timelineFairs
                  .map(
                    (tf) =>
                      `<div class="ct-row">
                  <div class="ct-label"><button class="link-btn"
                    data-conflict-fair="${esc(tf.fair.id)}"><b>${esc(tf.fair.name || 'Feira')}</b></button>` +
                      `<small>${esc(tf.fair.city || '—')} · ${fmt(tf.start)} → ${fmt(tf.end)} · ${tf.durationDays}d</small>
                    </div>
                  <div class="ct-track">${months
                    .map(
                      (m) => `<em
                    style="left:${pct(m < t0 ? t0 : m)}%"></em>`,
                    )
                    .join('')}<div
                    class="ct-bar ${tf.conflicts ? 'bad' : ''}"
                    style="left:${pct(day(tf.start))}%;width:${Math.max(1.5, (tf.durationDays / span) * 100)}%">
                    </div></div>
                  <div
                    class="ct-meta">👷 ${tf.teamCount} · ` +
                      `🚛 ${tf.truckCount} ${tf.conflicts ? `<strong>⚠ ${__pl(tf.conflicts, 'conflito', 'conflitos')}</strong>` : '<span class="ok">✓ OK</span>'}</div>
                </div>`,
                  )
                  .join('')}
              </div>`;
              })()
            : '<div class="empty">Sem feiras ativas com datas definidas.</div>'
        }
      </div>
    `);

    if ($('#conflictToggleScope')) {
      $('#conflictToggleScope').onclick = () => {
        currentFocus = currentFocus ? '' : focusFairId;
        renderModalBody();
      };
    }

    document.querySelectorAll('[data-conflict-fair]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.conflictFair;
        closeModal();
        if (openFairDetail) openFairDetail(id);
      };
    });

    document.querySelectorAll('[data-conflict-worker]').forEach((btn) => {
      btn.onclick = () => {
        const wid = btn.dataset.conflictWorker;
        closeModal();
        if (workerProfile) workerProfile(wid);
      };
    });
  };

  renderModalBody();
}
