// Auxiliares UX da Ficha da Feira: barra superior de 4 KPIs, sub-navegação e colapso em Preparar.
import { showFairTab, revealFairElement } from './shell.js';

const PREP_AREA_MAP = {
  fairSecStaffing: ['equipa'],
  fairSecTeam: ['equipa'],
  fairSecCredentials: ['credenciacao'],
  fairSecStayTravel: ['viagens', 'alojamento'],
  fairSecTransport: ['transportes'],
  fairSecDocs: ['documentos'],
  fairSecTasks: ['capa'],
};

const PREP_JUMPS = [
  ['fairSecStaffing', '👷 Equipa'],
  ['fairSecCredentials', '🪪 Passes'],
  ['fairSecStayTravel', '✈️ Viagens & Hotel'],
  ['fairSecTransport', '🚛 Transportes'],
  ['fairSecDocs', '📎 Docs & Tarefas'],
];

function countdownLabel(f, today, fmtDate) {
  if (f.isClosed) return { value: 'Encerrada', sub: fmtDate(f.eventEnd || f.buildEnd || '') || 'Arquivo' };
  const ref = String(f.buildStart || f.anticipationStart || f.eventStart || '').slice(0, 10);
  if (!ref) return { value: 'Sem datas', sub: 'Por definir' };
  const end = String(f.dismantleEnd || f.eventEnd || f.buildEnd || ref).slice(0, 10);
  if (ref <= today && end >= today) return { value: 'Em curso', sub: `desde ${fmtDate(ref)}` };
  const diff = Math.round((new Date(ref + 'T12:00:00Z') - new Date(today + 'T12:00:00Z')) / 864e5);
  if (diff === 0) return { value: 'Hoje', sub: fmtDate(ref) };
  if (diff > 0) {
    return {
      value: diff === 1 ? 'em 1 dia' : `em ${diff} dias`,
      sub: `arranca ${fmtDate(ref)}`,
    };
  }
  return { value: fmtDate(ref), sub: 'data passada' };
}

export function fairTopMetricsHtml({ d, f, fst, T, today, esc, fmtDate, euro, pl }) {
  const standsCount = (d.project || []).length;
  const cd = countdownLabel(f, today, fmtDate);
  const pctBudget = T.orcamentado > 0 ? Math.round((T.comprometido / T.orcamentado) * 100) : null;
  const budgetSub = T.orcamentado > 0 ? `${pctBudget}% de ${euro(T.orcamentado)}` : 'Sem orçamento definido';
  return (
    `<div class="fair-top-metrics" id="fairTopMetrics">` +
    `<button type="button" class="fair-top-kpi" data-top-jump="orcamentar|fairSecProjects">` +
    `<span class="ftm-lbl">Stands</span><b class="ftm-val">${standsCount}</b>` +
    `<small class="ftm-sub">${pl(standsCount, 'projeto ativo', 'projetos ativos')}</small></button>` +
    `<button type="button" class="fair-top-kpi" data-top-jump="orcamentar|fairSecTimeline">` +
    `<span class="ftm-lbl">Montagem</span><b class="ftm-val">${esc(cd.value)}</b>` +
    `<small class="ftm-sub">${esc(cd.sub)}</small></button>` +
    `<button type="button" class="fair-top-kpi" data-top-jump="preparar|fairStatusPanel">` +
    `<span class="ftm-lbl">Preparação</span>` +
    `<b class="ftm-val"><span class="ftm-dot ${esc(fst.semaforo.estado)}"></span>${fst.preparacao.pct}%</b>` +
    `<small class="ftm-sub">${fst.semaforo.ok}/${fst.semaforo.total} áreas em dia</small></button>` +
    `<button type="button" class="fair-top-kpi" data-top-jump="fechar|fairSecFinance">` +
    `<span class="ftm-lbl">Comprometido</span><b class="ftm-val">${euro(T.comprometido)}</b>` +
    `<small class="ftm-sub">${esc(budgetSub)}</small></button>` +
    `</div>`
  );
}

export function prepQuickNavHtml() {
  const links = PREP_JUMPS.map(
    ([id, label]) =>
      `<button type="button" class="btn compact prep-jump-btn" data-prep-jump="${id}">${label}</button>`,
  ).join('');
  return (
    `<div class="prep-quick-nav" id="prepQuickNav" data-phases="preparar">` +
    `<div class="prep-quick-links"><span class="prep-nav-label">Saltar para:</span>${links}</div>` +
    `<button type="button" class="btn compact" id="prepCollapseReadyBtn">⤡ Recolher em dia</button>` +
    `</div>`
  );
}

export function bindFairDetailUx(root, fid, fst) {
  if (!root) return;
  const page = root.querySelector('.fair-page');
  const storageKey = `slFairCollapsed:${fid}`;
  const readCollapsed = () => {
    try {
      const raw = JSON.parse(sessionStorage.getItem(storageKey) || '[]');
      return new Set(Array.isArray(raw) ? raw : []);
    } catch {
      return new Set();
    }
  };
  const writeCollapsed = (set) => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify([...set]));
    } catch {}
  };
  const collapsed = readCollapsed();

  const applySectionUi = () => {
    for (const [id, areas] of Object.entries(PREP_AREA_MAP)) {
      const sec = document.getElementById(id);
      if (!sec) continue;
      const ready = areas.every((a) => fst?.areas?.[a]?.estado === 'ok');
      sec.dataset.prepReady = ready ? '1' : '0';
      const head =
        sec.querySelector(':scope > .card-head') || sec.querySelector(':scope > .stv-unified-head');
      if (head && !head.querySelector(`[data-sec-toggle="${id}"]`)) {
        const titleTarget = head.querySelector('div') || head;
        if (ready && !head.querySelector('.prep-ready-pill')) {
          const pill = document.createElement('span');
          pill.className = 'prep-ready-pill';
          pill.textContent = '✓ Em dia';
          titleTarget.appendChild(pill);
        }
        const actionsHost = head.querySelector(':scope > .actions') || head;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'icon-btn prep-sec-toggle';
        btn.dataset.secToggle = id;
        btn.setAttribute('aria-label', 'Recolher ou expandir secção');
        btn.title = 'Recolher / expandir secção';
        actionsHost.appendChild(btn);
      }
      const isCol = collapsed.has(id);
      sec.classList.toggle('sec-collapsed', isCol);
      const tgl = sec.querySelector(`[data-sec-toggle="${id}"]`);
      if (tgl) {
        tgl.textContent = isCol ? '▸' : '▾';
        tgl.setAttribute('aria-expanded', String(!isCol));
      }
    }
    const collapseBtn = root.querySelector('#prepCollapseReadyBtn');
    if (collapseBtn) {
      const anyReadyCol = [...document.querySelectorAll('[data-prep-ready="1"].sec-collapsed')].length > 0;
      collapseBtn.textContent = anyReadyCol ? '⤢ Expandir tudo' : '⤡ Recolher em dia';
    }
  };
  applySectionUi();

  root.querySelectorAll('[data-top-jump]').forEach((btn) => {
    btn.onclick = () => {
      const [tab, secId] = String(btn.dataset.topJump || '').split('|');
      const sec = secId ? document.getElementById(secId) : null;
      if (sec) {
        collapsed.delete(secId);
        writeCollapsed(collapsed);
        applySectionUi();
        revealFairElement(sec, tab);
        sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (tab && page) {
        showFairTab(page, tab, fid);
      }
    };
  });

  root.querySelectorAll('[data-prep-jump]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.prepJump;
      const sec = document.getElementById(id);
      if (!sec) return;
      collapsed.delete(id);
      writeCollapsed(collapsed);
      applySectionUi();
      revealFairElement(sec, 'preparar');
      sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });

  root.querySelector('#prepCollapseReadyBtn')?.addEventListener('click', () => {
    const readyIds = [...document.querySelectorAll('[data-prep-ready="1"]')].map((e) => e.id).filter(Boolean);
    const anyReadyCol = readyIds.some((id) => collapsed.has(id));
    if (anyReadyCol) {
      for (const id of Object.keys(PREP_AREA_MAP)) collapsed.delete(id);
    } else {
      for (const id of readyIds) collapsed.add(id);
    }
    writeCollapsed(collapsed);
    applySectionUi();
  });

  page?.addEventListener('click', (e) => {
    const tgl = e.target.closest('[data-sec-toggle]');
    if (!tgl) return;
    const id = tgl.dataset.secToggle;
    if (collapsed.has(id)) collapsed.delete(id);
    else collapsed.add(id);
    writeCollapsed(collapsed);
    applySectionUi();
  });
}
