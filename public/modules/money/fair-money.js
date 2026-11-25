// Modelo único do dinheiro de uma feira: um só cálculo que a ficha, o Financeiro, o "O que falta"
// e as exportações leem. Puro (sem DOM, sem fetch): browser e servidor (Node ESM).
// Forma: spec 2026-11-17-redesign-2a-dinheiro-design.md §3, com as decisões do §10.
import { activeRubrics, OTHER, rubricOf } from './rubrics.js';
import { active, day } from '../fair-status/text.js';

const ORIGIN_BY_TYPE = {
  truck: 'camiao',
  accommodation: 'alojamento',
  travel: 'viagem',
  freight_quote: 'cotacao_frete',
  // O rent-a-car vive em fair_transport_doc (docType 'support_van'), mas o custo liga-se com o tipo 'support_van'.
  support_van: 'rent_a_car',
};

const num = (v) => Number(v) || 0;
const str = (v) => String(v ?? '').trim();
const isPaid = (status) => status === 'Paga' || status === 'Pago';

function byId(list) {
  const m = new Map();
  for (const x of active(list)) if (x.id != null) m.set(String(x.id), x);
  return m;
}

// O registo pertence à feira? Sem id de feira, ou sem fairId no registo, assume-se que sim.
const inFair = (fid) => (x) => !fid || x.fairId == null || x.fairId === '' || String(x.fairId) === fid;

const entityName = {
  truck: (x) => str(x.company),
  accommodation: (x) => str(x.hotel || x.name),
  travel: (x) => [x.origin, x.destination].map(str).filter(Boolean).join(' → ') || str(x.company),
  freight_quote: (x) => str(x.carrier || x.supplierName),
  support_van: (x) => str(x.rentalCompany || x.company || x.supplierName),
};

function toFatura(inv, today) {
  const status = inv.status || inv.state;
  const pago = isPaid(status);
  const vencimento = day(inv.dueDate);
  return {
    id: inv.id,
    costId: inv.costId ?? '',
    numero: str(inv.number),
    valor: num(inv.amount),
    estado: str(status),
    pago,
    vencimento,
    vencida: !pago && !!vencimento && !!today && vencimento < today,
  };
}

function estadoFatura(faturas, valor) {
  if (!faturas.length) return 'sem';
  const total = faturas.reduce((s, f) => s + f.valor, 0);
  return total + 0.005 < valor ? 'parcial' : 'faturado';
}

const emptyRubrica = (rubrica) => ({
  rubrica,
  orcamentado: 0,
  adjudicado: 0,
  gasto: 0,
  comprometido: 0,
  faturado: 0,
  pago: 0,
  saldo: 0,
  linhas: [],
  linhasOrcamento: [],
});

/**
 * @param {object} data objeto da ficha: fair, budget, cost, invoice, project, supplier|suppliers,
 *   truck, accommodation, travel, fair_transport_doc. Registos `archived` são ignorados.
 * @param {{ today?: string }} opts today = 'AAAA-MM-DD'
 */
export function fairMoney(data = {}, { today = '' } = {}) {
  const d = data || {};
  const now = day(today);
  const fid = d.fair?.id != null ? String(d.fair.id) : '';
  const belongs = inFair(fid);

  const projects = byId(d.project);
  const suppliers = byId(d.supplier?.length ? d.supplier : d.suppliers);
  const entities = {
    truck: byId(d.truck),
    accommodation: byId(d.accommodation),
    travel: byId(d.travel),
    freight_quote: byId(active(d.fair_transport_doc).filter((x) => x.docType === 'freight_quote')),
    support_van: byId(active(d.fair_transport_doc).filter((x) => x.docType === 'support_van')),
  };
  const projectName = (id) => {
    const p = id != null && id !== '' ? projects.get(String(id)) : null;
    return p ? str(p.projectName || p.name) : '';
  };

  const costs = active(d.cost).filter(belongs);
  const costIds = new Set(costs.map((c) => String(c.id)));

  // Faturas: contam na feira do seu fairId; sem fairId, só se o costId for um custo desta feira (§10.3).
  const invoices = active(d.invoice).filter((i) =>
    fid && (i.fairId == null || i.fairId === '') ? costIds.has(String(i.costId ?? '')) : belongs(i),
  );
  const faturasByCost = new Map();
  const faturasSemCusto = [];
  for (const inv of invoices) {
    const f = toFatura(inv, now);
    const key = str(inv.costId);
    if (key && costIds.has(key)) {
      if (!faturasByCost.has(key)) faturasByCost.set(key, []);
      faturasByCost.get(key).push(f);
    } else faturasSemCusto.push(f);
  }

  const rubricas = new Map(activeRubrics().map((r) => [r.label, emptyRubrica(r.label)]));
  const rubricaOf = (label) => {
    if (!rubricas.has(label)) rubricas.set(label, emptyRubrica(label));
    return rubricas.get(label);
  };

  for (const b of active(d.budget).filter(belongs)) {
    const r = rubricaOf(rubricOf(b));
    const valor = num(b.amount);
    r.orcamentado += valor;
    r.linhasOrcamento.push({
      id: b.id,
      descricao: str(b.description),
      projeto: projectName(b.projectId),
      valor,
      direto: !!b.isDirectRubricEntry,
    });
  }

  for (const c of costs) {
    const r = rubricaOf(rubricOf(c));
    const valor = num(c.amount);
    const estado = c.costStage === 'Adjudicado' ? 'Adjudicado' : 'Gasto';
    const type = str(c.linkedEntityType);
    const origem = ORIGIN_BY_TYPE[type] || (c.isDirectRubricEntry ? 'direto' : 'manual');
    const entity = entities[type]?.get(str(c.linkedEntityId));
    const sup = c.supplierId != null && c.supplierId !== '' ? suppliers.get(String(c.supplierId)) : null;
    const faturas = faturasByCost.get(String(c.id)) || [];
    r[estado === 'Adjudicado' ? 'adjudicado' : 'gasto'] += valor;
    for (const f of faturas) {
      r.faturado += f.valor;
      if (f.pago) r.pago += f.valor;
    }
    r.linhas.push({
      id: c.id,
      rubrica: r.rubrica,
      descricao: str(c.description),
      origem,
      origemNome:
        (entity && entityName[type](entity)) || str(c.supplierName || c.vendor) || str(c.description),
      fornecedor: str(sup?.name) || str(c.supplierName || c.vendor),
      fornecedorId: str(c.supplierId),
      estado,
      valor,
      faturas,
      estadoFatura: estadoFatura(faturas, valor),
      projeto: projectName(c.projectId),
    });
  }

  const list = [...rubricas.values()].filter(
    (r) => r.rubrica !== OTHER || r.linhas.length || r.linhasOrcamento.length,
  );
  const totais = {
    orcamentado: 0,
    adjudicado: 0,
    gasto: 0,
    comprometido: 0,
    faturado: 0,
    pago: 0,
    porPagar: 0,
    saldo: 0,
  };
  for (const r of list) {
    r.comprometido = r.adjudicado + r.gasto;
    r.saldo = r.orcamentado - r.comprometido;
    for (const k of ['orcamentado', 'adjudicado', 'gasto', 'faturado', 'pago']) totais[k] += r[k];
  }
  for (const f of faturasSemCusto) {
    totais.faturado += f.valor;
    if (f.pago) totais.pago += f.valor;
  }
  totais.comprometido = totais.adjudicado + totais.gasto;
  totais.porPagar = totais.faturado - totais.pago;
  totais.saldo = totais.orcamentado - totais.comprometido;

  const linhas = list.flatMap((r) => r.linhas);
  return {
    rubricas: list,
    totais,
    faturasSemCusto,
    vencidas: [...linhas.flatMap((l) => l.faturas), ...faturasSemCusto].filter((f) => f.vencida),
    semFatura: linhas.filter((l) => l.valor > 0 && !l.faturas.length),
  };
}
