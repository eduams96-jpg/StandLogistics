// Modelo único "O que falta": recebe o objeto de /api/fairs/:id/workspace e devolve
// fase, pendências, estado por área, semáforo, preparação e prazos. Sem DOM nem fetch.
import { AREAS, rulesFor } from './areas/index.js';
import { currentPhase } from './phase.js';
import { active, localDay } from './text.js';
import { derive } from './derive.js';
import { preparation } from './preparation.js';
import { deadlines } from './deadlines.js';

export { currentPhase } from './phase.js';
export { AREAS, AREA_LABELS } from './areas/index.js';

const RANK = { info: 0, atencao: 1, critico: 2 };
const STATE = ['ok', 'warn', 'bad'];
const LABEL = { ok: 'Em dia', warn: 'Atenção', bad: 'Crítico' };

function sortPendencias(list, { today, fase }) {
  const bucket = (p) => (p.prazo && p.prazo < today ? 0 : p.fase === fase ? 1 : 2);
  const byDate = (a, b) => (a.prazo || '9999').localeCompare(b.prazo || '9999');
  return list
    .map((p, i) => ({ p, i }))
    .sort((a, b) => {
      const ba = bucket(a.p);
      const bb = bucket(b.p);
      if (ba !== bb) return ba - bb;
      if (ba === 2) return AREAS.indexOf(a.p.area) - AREAS.indexOf(b.p.area) || a.i - b.i;
      return byDate(a.p, b.p) || a.i - b.i;
    })
    .map((x) => x.p);
}

export function fairStatus(data = {}, { today = localDay(), people = null } = {}) {
  const fair = data.fair || {};
  const hasAwardedCost = active(data.cost).some((c) => c.costStage === 'Adjudicado');
  const fase = currentPhase(fair, today, { hasAwardedCost });
  const d = derive(data, { today, people });
  const ctx = { today, fase, d };

  const raw = [];
  for (const area of AREAS) for (const rule of rulesFor(area)) raw.push(...(rule(data, ctx) || []));
  const pendencias = sortPendencias(raw, { today, fase });

  const areas = {};
  for (const area of AREAS) {
    const own = pendencias.filter((p) => p.area === area);
    const worst = own.reduce((m, p) => Math.max(m, RANK[p.gravidade] ?? 0), 0);
    areas[area] = { estado: STATE[worst], pendencias: own.filter((p) => p.gravidade !== 'info').length };
  }
  const worstArea = Math.max(...AREAS.map((a) => STATE.indexOf(areas[a].estado)));
  const estado = STATE[worstArea];
  const semaforo = {
    estado,
    label: LABEL[estado],
    ok: AREAS.filter((a) => areas[a].estado === 'ok').length,
    total: AREAS.length,
  };

  return {
    fase,
    pendencias,
    areas,
    semaforo,
    preparacao: preparation(data, d),
    prazos: deadlines(data, d, { today }),
  };
}
