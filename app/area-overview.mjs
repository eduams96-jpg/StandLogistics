// Resumo por feira de pessoas e transporte, no servidor: o mesmo modelo da ficha (fairPeople, fairTransport)
// para cada feira ativa. Usado por GET /api/areas/overview (páginas Pessoas e Transporte).
import { sharedWorkspaceLists, fairWorkspace } from './fair-workspace.mjs';
import { fairPeople } from '../public/modules/people/fair-people.js';
import { fairTransport } from '../public/modules/transport/fair-transport.js';
import { legSummaryText } from '../public/modules/transport/leg-text.js';
import { currentPhase } from '../public/modules/fair-status/phase.js';
import { localDay, addDays, day, active } from '../public/modules/fair-status/text.js';

const euro = (n) => Number(n || 0).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' });
const DONE_STATES = ['Concluída', 'Concluído', 'Fechada', 'Cancelada'];
// Mesma regra de "feira ativa" que app/operations.mjs.
const isActive = (f) => !f.archived && !f.isClosed && !DONE_STATES.includes(f.state);
const startOf = (f) => day(f.buildStart) || day(f.eventStart);
const endOf = (f) => day(f.dismantleEnd) || day(f.eventEnd) || day(f.eventStart);

function legResumo(perna) {
  const a = perna.adjudicacao;
  return {
    aplicavel: perna.aplicavel,
    estado: perna.estado,
    data: perna.data || '',
    transportadora: a ? a.transportadora || '' : '',
    valor: a ? a.valor : 0,
    via: a ? a.via : '',
    cotacoes: perna.cotacoes,
    texto: legSummaryText(perna, { euro }),
  };
}

function fairResumo(f, ws, today) {
  const p = fairPeople(ws, { today });
  const t = fairTransport(ws, { today });
  const hasAwardedCost = active(ws.cost).some((c) => c.costStage === 'Adjudicado');
  const tt = p.totais;
  return {
    id: String(f.id),
    name: f.name || 'Feira',
    start: startOf(f),
    end: endOf(f),
    fase: currentPhase(f, today, { hasAwardedCost }),
    people: {
      pessoas: tt.equipa,
      semIda: tt.semIda,
      // Só há "sem volta" quando alguém já tem ida (mesma condição da ficha).
      semVolta: p.pessoas.some((x) => x.ida) ? tt.semVolta : 0,
      semAlojamento: tt.semAlojamento,
      semQuarto: tt.semQuarto,
      passesPorEmitir: tt.passesPorEmitir,
      documentosEmFalta: tt.pessoasComDocumentosEmFalta,
      foraDaEquipa: p.foraDaEquipa.length,
    },
    transport: {
      ida: legResumo(t.pernas.ida),
      volta: legResumo(t.pernas.volta),
      semMatricula: t.totais.semMatricula,
      semDocumento: t.totais.semDocumento,
      custoADobrar: t.custoADobrar,
      danosAbertos: t.danos.abertos,
    },
  };
}

export function areaOverview({ today = localDay() } = {}) {
  const shared = sharedWorkspaceLists();
  const limit = addDays(today, -7);
  const fairs = shared.allFairs
    .filter((f) => isActive(f) && startOf(f) && endOf(f) >= limit)
    .sort(
      (a, b) =>
        startOf(a).localeCompare(startOf(b)) ||
        String(a.name || '').localeCompare(String(b.name || ''), 'pt'),
    )
    .map((f) => fairResumo(f, fairWorkspace(f.id, { shared }), today));
  return { today, fairs };
}
