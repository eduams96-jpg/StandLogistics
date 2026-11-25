import { atomicMutation, getRecord, listRecords, upsertRecord } from './db.mjs';
import { fairWorkspace, sharedWorkspaceLists } from './fair-workspace.mjs';
import { fairMoney } from '../public/modules/money/fair-money.js';
import { buildFreightQuotesModel } from '../public/modules/transport/quotes.js';
import { money } from './operations-helpers.mjs';

const active = (rows = []) => rows.filter((row) => !row.archived);
const fields = ['budget', 'awarded', 'spent', 'invoiced', 'paid', 'projects', 'workers', 'occurrences'];

function editionRoot(fair, map) {
  const seen = new Set();
  let cur = fair;
  while (cur) {
    if (seen.has(cur.id)) throw new Error('edition_cycle');
    seen.add(cur.id);
    const parent = map.get(cur.copiedFromFairId) || map.get(cur.editionRootFairId);
    if (!parent || parent.id === cur.id) return cur.id;
    cur = parent;
  }
}

export function linkEdition(fairId, previousId, userId) {
  return atomicMutation(() => {
    const map = new Map(listRecords('fair', { archived: 'all' }).map((fair) => [fair.id, fair]));
    const fair = map.get(fairId);
    const previous = map.get(previousId);
    if (!fair || !previous) throw new Error('fair_not_found');
    const next = { ...fair, copiedFromFairId: previousId, editionRootFairId: '' };
    const currentDate = fair.eventStart || fair.buildStart;
    const previousDate = previous.eventStart || previous.buildStart;
    if (fairId === previousId || (currentDate && previousDate && previousDate >= currentDate))
      throw new Error('A edição anterior deve preceder a edição atual.');
    map.set(fairId, next);
    const root = editionRoot(next, map);
    return upsertRecord('fair', { ...next, editionRootFairId: root }, userId, 'link_fair_edition');
  }, 'link_fair_edition');
}

export function unlinkEdition(fairId, referenceId = '', userId = null) {
  return atomicMutation(() => {
    const map = new Map(listRecords('fair', { archived: 'all' }).map((fair) => [fair.id, fair]));
    const fair = map.get(fairId);
    if (!fair) throw new Error('fair_not_found');
    const ref = referenceId ? map.get(referenceId) : null;
    if (
      fair.copiedFromFairId &&
      (!ref ||
        String(fair.copiedFromFairId) === String(ref.id) ||
        String(fair.editionRootFairId) === String(ref.id))
    ) {
      upsertRecord(
        'fair',
        { ...fair, copiedFromFairId: '', editionRootFairId: '' },
        userId,
        'unlink_fair_edition',
      );
    } else if (
      ref &&
      (String(ref.copiedFromFairId) === String(fairId) || String(ref.editionRootFairId) === String(fairId))
    ) {
      upsertRecord(
        'fair',
        { ...ref, copiedFromFairId: '', editionRootFairId: '' },
        userId,
        'unlink_fair_edition',
      );
    } else if (fair.copiedFromFairId || fair.editionRootFairId) {
      upsertRecord(
        'fair',
        { ...fair, copiedFromFairId: '', editionRootFairId: '' },
        userId,
        'unlink_fair_edition',
      );
    }
    return true;
  }, 'unlink_fair_edition');
}

export function unlinkEditionAndCompare(fairId, referenceId = '', userId = null) {
  unlinkEdition(fairId, referenceId, userId);
  return editionComparison(fairId);
}

function projectData(data, suppliers) {
  return {
    ...data,
    project: data.projects,
    fair_team: data.team,
    budget: data.budgets,
    cost: data.costs,
    invoice: data.invoices,
    rfq: data.rfqs,
    occurrence: data.occurrences,
    fair_transport_doc: data.transportDocs,
    suppliers,
  };
}

function inclusiveDays(start, end) {
  const s = String(start || '').slice(0, 10);
  const e = String(end || s || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !/^\d{4}-\d{2}-\d{2}$/.test(e)) return 0;
  const ds = new Date(`${s}T12:00:00Z`).getTime();
  const de = new Date(`${e}T12:00:00Z`).getTime();
  if (Number.isNaN(ds) || Number.isNaN(de) || de < ds) return 0;
  return Math.round((de - ds) / 86400000) + 1;
}

function fairScheduleMetrics(fair = {}, team = []) {
  const buildDays = inclusiveDays(fair.buildStart, fair.buildEnd);
  const eventDays = inclusiveDays(fair.eventStart || fair.start, fair.eventEnd || fair.end);
  const dismantleDays = inclusiveDays(fair.dismantleStart, fair.dismantleEnd);
  const starts = [fair.anticipationStart, fair.buildStart, fair.eventStart, fair.start, fair.dismantleStart]
    .map((d) => String(d || '').slice(0, 10))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const ends = [fair.dismantleEnd, fair.eventEnd, fair.end, fair.buildEnd, fair.anticipationEnd]
    .map((d) => String(d || '').slice(0, 10))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const totalDays = starts.length && ends.length ? inclusiveDays(starts[0], ends[ends.length - 1]) : 0;
  const activeTeam = active(team).filter((row) => row.workerId);
  const uniqueWorkers = new Set(activeTeam.map((row) => String(row.workerId)));
  let personDays = 0;
  for (const wid of uniqueWorkers) {
    const rows = activeTeam.filter((row) => String(row.workerId) === wid);
    let days = 0;
    for (const r of rows) {
      days = Math.max(days, inclusiveDays(r.start || r.arrivalDate, r.end || r.departureDate));
    }
    personDays += days || totalDays || buildDays + eventDays + dismantleDays;
  }
  return {
    buildDays,
    eventDays,
    dismantleDays,
    totalDays,
    workers: uniqueWorkers.size,
    personDays,
  };
}

function editionDetail(fair, archive, shared) {
  const live = fairWorkspace(fair.id, { shared });
  const closed = !!(fair.isClosed || fair.state === 'Concluída');
  const useSnapshot = closed && archive?.snapshot;
  const ws = useSnapshot ? projectData(archive.snapshot, shared.suppliers) : live;
  const { totais, rubricas, faturasSemCusto } = fairMoney({ ...ws, fair });
  const schedule = fairScheduleMetrics(fair, ws.fair_team);
  return {
    fairId: fair.id,
    name: fair.name || 'Feira',
    date: fair.eventStart || fair.buildStart || '',
    state: fair.state || '',
    closed,
    snapshotId: useSnapshot ? archive.id : '',
    source: useSnapshot ? 'fecho' : 'atual',
    closedAt: useSnapshot ? archive.closedAt : '',
    projects: active(ws.project).length,
    workers: schedule.workers,
    occurrences: active(ws.occurrence).length,
    rfqs: active(ws.rfq).length,
    budget: money(totais.orcamentado),
    awarded: money(totais.adjudicado),
    spent: money(totais.gasto),
    invoiced: money(totais.faturado),
    paid: money(totais.pago),
    schedule,
    rubrics: rubricas.map(({ linhas, linhasOrcamento, ...totals }) => totals),
    unallocatedInvoices: faturasSemCusto.reduce((sum, item) => sum + item.valor, 0),
  };
}

export function editionComparison(fairId) {
  const shared = sharedWorkspaceLists();
  const map = new Map(shared.allFairs.map((fair) => [fair.id, fair]));
  const selected = map.get(fairId);
  if (!selected) throw new Error('fair_not_found');
  const root = editionRoot(selected, map);
  const archives = new Map();
  for (const archive of listRecords('fair_archive')) {
    const current = archives.get(archive.fairId);
    if (!current || archive.closedAt > current.closedAt) archives.set(archive.fairId, archive);
  }
  const group = shared.allFairs
    .filter((fair) => {
      try {
        return editionRoot(fair, map) === root;
      } catch {
        return false;
      }
    })
    .map((fair) => editionDetail(fair, archives.get(fair.id), shared))
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.fairId.localeCompare(b.fairId));
  const selectedIndex = group.findIndex((edition) => edition.fairId === fairId);
  const direct = group.find((edition) => edition.fairId === selected.copiedFromFairId);
  const previous = direct || (group[selectedIndex]?.date ? group[selectedIndex - 1] : undefined);
  return {
    rootFairId: root,
    selectedFairId: fairId,
    previousFairId: previous?.fairId || '',
    hasHistory: group.length > 1,
    editions: group.map((edition, index) => ({
      ...edition,
      delta: index
        ? Object.fromEntries(fields.map((key) => [key, money(edition[key] - group[index - 1][key])]))
        : null,
    })),
  };
}

export function editionBudget(fairId, referenceId) {
  const report = editionComparison(fairId);
  const reference = report.editions.find(
    (edition) => edition.fairId === (referenceId || report.previousFairId),
  );
  if (!reference || reference.fairId === fairId) throw new Error('edition_reference_required');
  const live = fairWorkspace(reference.fairId);
  const archive = reference.snapshotId && getRecord('fair_archive', reference.snapshotId);
  const ws = archive?.snapshot ? projectData(archive.snapshot, live.suppliers) : live;
  const suppliers = new Map(live.suppliers.map((supplier) => [supplier.id, supplier.name]));
  const costs = new Map(active(ws.cost).map((cost) => [cost.id, cost]));
  const { rubricas } = fairMoney({ ...ws, fair: live.fair });
  const quotes = buildFreightQuotesModel({ transportDocs: active(ws.fair_transport_doc) }).quotes;
  const rows = rubricas.flatMap((rubric) => [
    ...rubric.linhasOrcamento.map((line) => [
      rubric.rubrica,
      line.descricao,
      '',
      null,
      '',
      null,
      'Orçamento',
      line.valor,
      '',
    ]),
    ...rubric.linhas.map((line) => {
      const cost = costs.get(line.id);
      const quantity = Number(cost.quantity);
      const unitPrice = quantity > 0 ? money(line.valor / quantity) : null;
      return [
        rubric.rubrica,
        line.descricao,
        line.fornecedor,
        quantity > 0 ? quantity : null,
        cost.unit || '',
        unitPrice,
        line.estado,
        line.valor,
        cost.notes || '',
      ];
    }),
  ]);
  const freight = quotes.map((quote) => [
    quote.carrier || suppliers.get(quote.supplierId) || '',
    quote.vehicleType || '',
    quote.ldm ?? null,
    quote.priceExport ?? quote.exportPrice ?? null,
    quote.priceImport ?? quote.importPrice ?? null,
    quote.priceTotal,
    quote.status || '',
  ]);
  const importedFreight = listRecords('control_quote')
    .filter((quote) => quote.fairIds?.includes(reference.fairId) && quote.amount !== null)
    .map((quote) => [
      quote.supplier,
      '',
      null,
      null,
      null,
      quote.amount,
      'Histórico Excel · ' + quote.sourceCell,
    ]);
  return { reference, rows, freight: [...freight, ...importedFreight] };
}

export function setEditionClosed(fairId, closed, userId) {
  if (typeof closed !== 'boolean') throw new Error('invalid_closed_state');
  return atomicMutation(() => {
    const ws = fairWorkspace(fairId);
    if (!ws) throw new Error('fair_not_found');
    const existing = listRecords('fair_archive', { fairId });
    const alreadyClosed = ws.fair.isClosed || ws.fair.state === 'Concluída';
    const stamp = new Date().toISOString();
    if (closed && (!alreadyClosed || !existing.length)) {
      const { totais } = fairMoney(ws);
      upsertRecord(
        'fair_archive',
        {
          fairId,
          closedAt: stamp,
          finalSummary: {
            projects: active(ws.project).length,
            workers: new Set(
              active(ws.fair_team)
                .map((row) => row.workerId)
                .filter(Boolean),
            ).size,
            budget: totais.orcamentado,
            spent: totais.gasto,
            committed: totais.comprometido,
          },
          snapshot: {
            fair: ws.fair,
            projects: ws.project,
            team: ws.fair_team,
            travel: ws.travel,
            accommodation: ws.accommodation,
            trucks: ws.truck,
            requirements: ws.requirement,
            tasks: ws.task,
            budgets: ws.budget,
            costs: ws.cost,
            contacts: ws.contact,
            occurrences: ws.occurrence,
            rfqs: ws.rfq,
            invoices: ws.invoice,
            transportDocs: ws.fair_transport_doc,
            files: ws.files,
            closedAt: stamp,
          },
        },
        userId,
        'snapshot_fair_edition',
      );
    }
    return upsertRecord(
      'fair',
      {
        ...ws.fair,
        isClosed: closed,
        state: closed ? 'Concluída' : 'Em preparação',
        ...(closed
          ? { closedAt: ws.fair.closedAt && alreadyClosed ? ws.fair.closedAt : stamp }
          : { reopenedAt: stamp }),
      },
      userId,
      closed ? 'close_fair_edition' : 'reopen_fair_edition',
    );
  }, 'set_edition_closed');
}
