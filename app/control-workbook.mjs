import { createHash } from 'node:crypto';
import { atomicMutation, deleteRecord, getRecord, listRecords, upsertRecord } from './db.mjs';
import { buildFreightQuotesModel } from '../public/modules/transport/quotes.js';
import { readControlWorkbook } from './control-xlsx.mjs';

const norm = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
const cell = (r, c) => r.cells[c]?.value?.trim() || '';
const day = (s, date1904) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (!/^\d{1,6}(?:\.\d+)?$/.test(s) || Number(s) > 100000) return '';
  const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  return new Date(epoch + Math.floor(Number(s)) * 86400000).toISOString().slice(0, 10);
};
const time = (value) => {
  if (!/^0(?:\.\d+)?$/.test(value)) return value;
  const minutes = Math.round(Number(value) * 1440) % 1440;
  return [Math.floor(minutes / 60), minutes % 60].map((n) => String(n).padStart(2, '0')).join(':');
};
const amount = (value) => (value && Number.isFinite(Number(value)) ? Number(value) : null);
const fingerprint = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 24);

export const CONTROL_TYPES = {
  agenda: 'control_agenda',
  payments: 'control_payment',
  quotes: 'control_quote',
};
const PAYMENT_STATUSES = new Set(['Por confirmar', 'Pendente', 'Pago', 'Cancelado']);

function agendaRows(rows, date1904) {
  const blocks = [
    ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
    ['L', 'M', 'N', 'O', 'P', null, null, 'Q', 'R'],
  ];
  return blocks.flatMap(([name, date, route, schedule, luggage, checkIn, agency, fair, notes]) =>
    rows
      .filter((r) => r.number > 2 && cell(r, name) && cell(r, fair))
      .map((r) => {
        const subject = cell(r, name);
        const kind = /^camiao\b/.test(norm(subject))
          ? 'Camião'
          : /\bcarrinha\b/.test(norm(subject))
            ? 'Carrinha'
            : 'Passageiro';
        const eventDate = day(cell(r, date), date1904);
        return {
          group: 'agenda',
          sheet: 'Controlo',
          sourceCell: name + r.number,
          fairName: cell(r, fair),
          subject,
          kind,
          eventDate,
          route: cell(r, route),
          time: time(cell(r, schedule)),
          luggage: cell(r, luggage),
          checkInDate: day(cell(r, checkIn), date1904),
          agency: cell(r, agency),
          notes: cell(r, notes),
          hidden: r.hidden,
          style: r.cells[name]?.style,
          visualMark: r.cells[name]?.crossed ? 'Riscado' : '',
          issue: eventDate ? '' : 'Data por confirmar',
        };
      }),
  );
}

function paymentRows(rows, date1904) {
  return rows
    .filter((r) => r.number > 2 && cell(r, 'B') && cell(r, 'C'))
    .map((r) => {
      const value = amount(cell(r, 'D'));
      const dueDate = day(cell(r, 'E'), date1904);
      return {
        group: 'payments',
        sheet: 'Pagamentos Pendentes',
        sourceCell: 'B' + r.number,
        fairName: cell(r, 'B'),
        service: cell(r, 'C'),
        amount: value,
        dueDate,
        paymentDetails: cell(r, 'F'),
        notes: cell(r, 'G'),
        formula: r.cells.D?.formula || '',
        hidden: r.hidden,
        issue: value === null || !dueDate ? 'Valor ou vencimento por confirmar' : '',
      };
    });
}

function quoteRows(rows) {
  const columns = Object.keys(rows.find((r) => r.number === 3)?.cells || {}).filter((col) =>
    /^[C-I]$/.test(col),
  );
  const headings = rows.find((r) => r.number === 3);
  const year = cell(rows.find((r) => r.number === 2) || { cells: {} }, 'B');
  return rows
    .filter((r) => r.number > 3 && cell(r, 'B'))
    .flatMap((r) =>
      columns
        .filter((col) => cell(headings, col) && (cell(r, col) || r.cells[col]?.formula))
        .map((col) => {
          const raw = cell(r, col);
          const value = amount(raw);
          return {
            group: 'quotes',
            sheet: 'Transportes',
            sourceCell: col + r.number,
            fairName: cell(r, 'B'),
            supplier: cell(headings, col),
            year,
            amount: value,
            marker: value === null ? raw : '',
            formula: r.cells[col]?.formula || '',
            style: r.cells[col]?.style,
            visualMark: r.cells[col]?.green ? 'Verde no Excel' : '',
            hidden: r.hidden,
            issue: value === null && r.cells[col]?.formula ? 'Fórmula sem resultado guardado' : '',
          };
        }),
    );
}

function sourceRows(dataBase64) {
  const { sheets, date1904 } = readControlWorkbook(dataBase64);
  for (const name of ['Controlo', 'Pagamentos Pendentes', 'Transportes']) {
    if (!sheets.has(name)) throw new Error('Falta a folha ' + name + '.');
  }
  return [
    ...agendaRows(sheets.get('Controlo'), date1904),
    ...paymentRows(sheets.get('Pagamentos Pendentes'), date1904),
    ...quoteRows(sheets.get('Transportes')),
  ];
}

export function previewControl({ dataBase64, matches = {} }) {
  const fairs = listRecords('fair', { archived: 'all' });
  const occurrence = new Map();
  const imported = new Set(
    Object.values(CONTROL_TYPES).flatMap((type) =>
      listRecords(type, { archived: 'all' }).map((row) => row.id),
    ),
  );
  const rows = sourceRows(dataBase64).map((row) => {
    const year = row.year || (row.eventDate || row.dueDate || '').slice(0, 4);
    const matchKey = row.fairName + ' / ' + year;
    const exact = fairs.filter(
      (fair) =>
        norm(fair.name) === norm(row.fairName) &&
        (!year || String(fair.eventStart || fair.buildStart || '').startsWith(year)),
    );
    const custom =
      Object.hasOwn(matches, matchKey) && Array.isArray(matches[matchKey]) ? matches[matchKey] : null;
    const fairIds = custom
      ? [...new Set(custom.filter((id) => fairs.some((fair) => fair.id === id)))]
      : exact.length === 1
        ? [exact[0].id]
        : [];
    const { sheet, sourceCell, hidden, style, visualMark, issue, ...business } = row;
    const key = fingerprint(business);
    const index = (occurrence.get(key) || 0) + 1;
    occurrence.set(key, index);
    const id = 'controle_' + key + '_' + index;
    return { ...row, id, matchKey, fairIds, imported: imported.has(id) };
  });
  return { fairs: fairs.map(({ id, name, eventStart }) => ({ id, name, eventStart })), rows };
}

export function importControl(input, userId) {
  if (!Array.isArray(input.selectedIds)) throw new Error('Seleciona os registos a importar.');
  const selected = new Set(input.selectedIds);
  if (!selected.size) throw new Error('Seleciona os registos a importar.');
  return atomicMutation(() => {
    const { rows } = previewControl(input);
    let created = 0;
    let skipped = 0;
    const chosen = rows.filter((row) => selected.has(row.id));
    if (chosen.length !== selected.size) throw new Error('Volta a abrir a pré-visualização.');
    for (const row of chosen) {
      if (row.imported) {
        skipped++;
        continue;
      }
      if (row.issue || !row.fairIds.length)
        throw new Error(row.sheet + ' ' + row.sourceCell + ': valida a data, valor e feira.');
      const { matchKey, issue, imported, ...record } = row;
      upsertRecord(
        CONTROL_TYPES[row.group],
        {
          ...record,
          fairId: row.fairIds.length === 1 ? row.fairIds[0] : '',
          status: 'Por confirmar',
        },
        userId,
        'import_control_workbook',
      );
      created++;
    }
    return { created, skipped };
  }, 'import_control_workbook');
}

export function setControlStatus(id, status, userId) {
  if (!PAYMENT_STATUSES.has(status)) throw new Error('Estado de pagamento inválido.');
  const rawId = String(id || '');
  if (rawId.startsWith('inv:')) {
    const invId = rawId.slice(4);
    const inv = getRecord('invoice', invId);
    if (!inv) throw new Error('Registo de pagamento inexistente.');
    const nextInvStatus =
      status === 'Pago'
        ? 'Paga'
        : status === 'Cancelado'
          ? 'Cancelada'
          : inv.status === 'Paga' || inv.status === 'Cancelada'
            ? 'Validada'
            : inv.status || 'Recebida';
    return upsertRecord(
      'invoice',
      { ...inv, status: nextInvStatus, controlStatus: status },
      userId,
      'set_payment_status',
    );
  }
  if (rawId.startsWith('cost:')) {
    const costId = rawId.slice(5);
    const cost = getRecord('cost', costId);
    if (!cost) throw new Error('Registo de pagamento inexistente.');
    return upsertRecord('cost', { ...cost, controlStatus: status }, userId, 'set_payment_status');
  }
  const row = getRecord(CONTROL_TYPES.payments, rawId);
  if (!row) throw new Error('Registo de pagamento inexistente.');
  return upsertRecord(CONTROL_TYPES.payments, { ...row, status }, userId, 'set_payment_status');
}

// Pagamento pendente inserido à mão no Controlo: Feira · Serviço · Valor · Data limite · Dados pagamento · Observações.
export function saveManualPayment(id, body = {}, userId = null) {
  const text = (v, max = 2000) =>
    String(v ?? '')
      .trim()
      .slice(0, max);
  const fairId = text(body.fairId, 80);
  const fair = fairId ? getRecord('fair', fairId) : null;
  if (fairId && !fair) throw new Error('Feira inexistente.');
  const fairName = fair?.name || text(body.fairName, 200);
  const service = text(body.service, 300);
  if (!fairName) throw new Error('Indica a Feira.');
  if (!service) throw new Error('Indica o Serviço.');
  const rawAmount = String(body.amount ?? '')
    .replace(/\s/g, '')
    .replace(',', '.');
  const value = rawAmount === '' ? null : Number(rawAmount);
  if (value !== null && !Number.isFinite(value)) throw new Error('Valor inválido.');
  const dueDate = text(body.dueDate, 10);
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) throw new Error('Data limite inválida.');
  const status = text(body.status, 30) || 'Pendente';
  if (!PAYMENT_STATUSES.has(status)) throw new Error('Estado de pagamento inválido.');
  let base = { group: 'payments', sheet: 'Manual', manual: true };
  if (id) {
    const row = getRecord(CONTROL_TYPES.payments, String(id));
    if (!row) throw new Error('Registo de pagamento inexistente.');
    base = row;
  }
  return upsertRecord(
    CONTROL_TYPES.payments,
    {
      ...base,
      fairId: fair?.id || '',
      fairName,
      service,
      amount: value,
      dueDate,
      paymentDetails: text(body.paymentDetails),
      notes: text(body.notes),
      status,
      issue: '',
    },
    userId,
    id ? 'update_manual_payment' : 'create_manual_payment',
  );
}

export function deleteManualPayment(id, userId = null) {
  const row = getRecord(CONTROL_TYPES.payments, String(id || ''));
  if (!row) throw new Error('Registo de pagamento inexistente.');
  return deleteRecord(CONTROL_TYPES.payments, row.id, userId);
}

export function controlWorkspace(canSeePaymentDetails) {
  const { agenda, payments, quotes } = CONTROL_TYPES;
  const fairs = new Map(listRecords('fair', { archived: 'all' }).map((fair) => [fair.id, fair]));
  const workers = new Map(
    listRecords('worker', { archived: 'all' }).map((worker) => [worker.id, worker.name]),
  );
  const suppliers = new Map(listRecords('supplier', { archived: 'all' }).map((s) => [String(s.id), s.name]));
  const stays = listRecords('accommodation');
  const matched = (row) => fairs.get(row.fairId)?.name || '';
  const findStay = (fairId, workerId) =>
    stays.find((a) => {
      if (String(a.fairId) !== String(fairId)) return false;
      if (!workerId) return true;
      const ids = [
        ...(a.workerIds || []),
        ...((a.rooms || a.roomRows || []).flatMap((r) => r.workerIds || [r.workerId]) || []),
      ]
        .filter(Boolean)
        .map(String);
      return !ids.length || ids.includes(String(workerId));
    });

  const flights = listRecords('travel')
    .filter((row) => matched(row))
    .flatMap((row) => {
      const depT = row.departureTime || row.time || '';
      const arrT = row.arrivalTime || '';
      const sd = row.stopoverDetails || {};
      const sdTime = [sd.time, sd.arrivalTime].filter(Boolean).join('→');
      const timeLabel = [[depT, arrT].filter(Boolean).join(' → '), sdTime ? `(+ ${sdTime})` : '']
        .filter(Boolean)
        .join(' ');
      const orig = row.origin || row.from || '';
      const dest = row.destination || row.to || '';
      const routeLabel = [orig, row.stopover ? `via ${row.stopover}` : '', dest].filter(Boolean).join(' → ');
      return (row.workerIds?.length ? row.workerIds : [row.workerId || '']).map((workerId) => {
        const stay = findStay(row.fairId, workerId);
        const paxBag = (row.passengerBaggage || {})[String(workerId)] || row.baggage || row.luggage || '';
        const paxSt = (row.passengerStatus || {})[String(workerId)] || '';
        return {
          id: row.id + ':' + workerId,
          subject: workers.get(workerId) || row.workerName || row.type || 'Viagem',
          subType: row.type || 'Viagem',
          flightNumber: row.flightNumber || '',
          company: row.company || '',
          passengerStatus: paxSt,
          group: 'agenda',
          fairName: matched(row),
          kind: 'Passageiro',
          eventDate: row.departureDate || row.date || '',
          departureTime: depT,
          arrivalTime: arrT,
          time: timeLabel,
          route: routeLabel,
          luggage: paxBag,
          agency: row.agency || row.company || '',
          hotel: stay?.hotel || '',
          checkInDate: row.checkInDate || stay?.checkin || '',
          notes: row.notes || '',
          sheet: 'Stand Logistics',
        };
      });
    });

  const trucks = listRecords('truck')
    .filter((row) => matched(row))
    .flatMap((row) => {
      const fx = fairs.get(row.fairId) || {};
      const fairLoc = [fx.venue, fx.city].filter(Boolean).join(' · ');
      const carrier = row.carrier || row.company || 'Camião';
      const loadLoc = row.loadPlace || '';
      const unloadLoc = row.unloadPlace || row.destination || fairLoc || '';
      const builtRoute = [loadLoc, unloadLoc].filter(Boolean).join(' → ') || row.route || '';
      return [
        [
          row.loadingDate || row.date,
          'Carga',
          row.loadTime || row.time,
          loadLoc || 'Armazém / Origem',
          unloadLoc,
        ],
        [row.arrivalDate, 'Descarga', row.arrivalTime, loadLoc, unloadLoc || 'Recinto da Feira'],
      ]
        .filter(([date]) => date)
        .map(([date, operation, opTime, fromLoc, toLoc]) => ({
          id: row.id + ':' + operation,
          subject: operation + ' · ' + carrier,
          operation,
          leg: row.leg || 'ida',
          plate: row.plate || '',
          driver: row.driver || '',
          carrier,
          loadPlace: fromLoc || '',
          unloadPlace: toLoc || '',
          group: 'agenda',
          fairName: matched(row),
          kind: 'Camião',
          eventDate: date,
          time: opTime || '',
          route: builtRoute,
          notes: [row.ref, row.notes].filter(Boolean).join(' · '),
          sheet: 'Stand Logistics',
        }));
    });

  const vans = listRecords('support_van')
    .filter((row) => matched(row) && (row.departureDate || row.date))
    .map((row) => ({
      id: 'van:' + row.id,
      subject: [row.vehicle || row.name || 'Carrinha de Apoio', row.driver].filter(Boolean).join(' · '),
      plate: row.plate || '',
      driver: row.driver || '',
      group: 'agenda',
      fairName: matched(row),
      kind: 'Carrinha',
      eventDate: row.departureDate || row.date || '',
      time: [row.departureTime || row.time, row.arrivalTime].filter(Boolean).join(' → '),
      route: [row.origin || row.from, row.destination || row.to].filter(Boolean).join(' → '),
      notes: row.notes || '',
      sheet: 'Stand Logistics',
    }));

  const liveQuotes = listRecords('fair_transport_doc').filter(
    (row) => row.docType === 'freight_quote' && matched(row),
  );
  const byId = new Map(liveQuotes.map((row) => [row.id, row]));
  const freight = buildFreightQuotesModel({ transportDocs: liveQuotes }).quotes.map((quote) => {
    const fair = fairs.get(byId.get(quote.id).fairId);
    const legTxt =
      quote.pernas?.ida && quote.pernas?.volta ? 'Ida + Volta' : quote.pernas?.volta ? 'Volta' : 'Ida';
    return {
      id: quote.id,
      group: 'quotes',
      supplier: quote.carrier,
      fairName: fair.name,
      year: (fair.eventStart || fair.buildStart || '').slice(0, 4),
      amount: quote.priceTotal,
      status: quote.status,
      legsLabel: legTxt,
      vehicleType: quote.vehicleType || '',
      ldm: quote.ldm || 0,
      route: [quote.origin, quote.destination].filter(Boolean).join(' → '),
      sheet: 'Stand Logistics',
    };
  });

  const directAdjudicatedTrucks = listRecords('truck')
    .filter((t) => matched(t) && t.status === 'Adjudicado' && !t.quoteId && Number(t.costAmount) > 0)
    .map((t) => {
      const fair = fairs.get(t.fairId);
      return {
        id: 'trkquote:' + t.id,
        group: 'quotes',
        supplier: t.company || t.carrier || 'Transportadora',
        fairName: fair.name,
        year: (fair.eventStart || fair.buildStart || '').slice(0, 4),
        amount: Number(t.costAmount) || 0,
        status: 'Adjudicada',
        legsLabel: t.leg === 'volta' ? 'Volta' : 'Ida',
        plate: t.plate || '',
        sheet: 'Stand Logistics',
      };
    });

  const importedPayments = listRecords(payments).map(({ paymentDetails, ...row }) =>
    canSeePaymentDetails ? { ...row, paymentDetails } : row,
  );
  const invoicesList = listRecords('invoice').filter((inv) => matched(inv));
  const invoicedCostIds = new Set(invoicesList.map((inv) => String(inv.costId || '')).filter(Boolean));
  const nativeInvoicePayments = invoicesList.map((inv) => {
    const supName = suppliers.get(String(inv.supplierId || '')) || inv.vendor || 'Fornecedor';
    const derivedStatus =
      inv.controlStatus ||
      (inv.status === 'Paga' ? 'Pago' : inv.status === 'Cancelada' ? 'Cancelado' : 'Pendente');
    const base = {
      id: 'inv:' + inv.id,
      group: 'payments',
      fairId: inv.fairId,
      fairName: matched(inv),
      service: [supName, inv.number ? `Fat. ${inv.number}` : '', inv.description || '']
        .filter(Boolean)
        .join(' · '),
      amount: Number(inv.amount) || 0,
      dueDate: inv.dueDate || inv.date || '',
      status: derivedStatus,
      notes: inv.notes || '',
      sheet: 'Stand Logistics',
    };
    const details = [inv.iban, inv.paymentRef].filter(Boolean).join(' · ');
    return canSeePaymentDetails && details ? { ...base, paymentDetails: details } : base;
  });

  const nativeAdjudicatedCosts = listRecords('cost')
    .filter(
      (c) =>
        matched(c) &&
        c.costStage === 'Adjudicado' &&
        Number(c.amount) > 0 &&
        !invoicedCostIds.has(String(c.id)),
    )
    .map((c) => {
      const supName = suppliers.get(String(c.supplierId || '')) || c.vendor || c.category || 'Serviço';
      return {
        id: 'cost:' + c.id,
        group: 'payments',
        fairId: c.fairId,
        fairName: matched(c),
        service: [supName, c.description || c.category || 'Adjudicação'].filter(Boolean).join(' · '),
        amount: Number(c.amount) || 0,
        dueDate: c.dueDate || c.date || fairs.get(c.fairId)?.eventStart || '',
        status: c.controlStatus || 'Por confirmar',
        notes: c.notes || 'Adjudicado (sem fatura associada)',
        sheet: 'Stand Logistics',
      };
    });

  return {
    agenda: [...listRecords(agenda), ...flights, ...trucks, ...vans],
    payments: [...importedPayments, ...nativeInvoicePayments, ...nativeAdjudicatedCosts],
    quotes: [...listRecords(quotes), ...freight, ...directAdjudicatedTrucks],
  };
}
