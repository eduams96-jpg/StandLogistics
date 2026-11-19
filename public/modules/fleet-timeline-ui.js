const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
// Stand Logistics — Cronograma Global de Frotas & Trânsitos Multi-Feira (Timeline de Camiões)

export function buildFleetTimelineModel({ fairs = [], trucks = [], supportVans = [], baseDate = '' } = {}) {
  const fMap = new Map((fairs || []).map((f) => [String(f.id), f]));
  const today = baseDate || new Date().toISOString().slice(0, 10);

  // Normalizar camiões e carrinhas numa lista única de viagens/operações de frota
  const fleetOperations = [];

  (trucks || [])
    .filter((t) => !t.archived)
    .forEach((t) => {
      const fair = fMap.get(String(t.fairId)) || {};
      const plate = (t.plate || 'Sem matrícula').toUpperCase().trim();
      const loadDate = t.date || fair.anticipationStart || fair.buildStart || today;
      const unloadDate = fair.buildStart || loadDate;
      const dismantleDate = fair.dismantleStart || fair.eventEnd || loadDate;
      const returnDate = fair.dismantleEnd || dismantleDate;

      fleetOperations.push({
        id: `trk_${t.id}`,
        vehicleType: 'Camião TIR',
        company: t.company || 'Transporte',
        plate,
        driver: t.driver || '',
        fairId: t.fairId,
        fairName: fair.name || 'Feira',
        fairCity: fair.city || '',
        loadDate: String(loadDate).slice(0, 10),
        unloadDate: String(unloadDate).slice(0, 10),
        dismantleDate: String(dismantleDate).slice(0, 10),
        returnDate: String(returnDate).slice(0, 10),
        notes: t.notes || '',
      });
    });

  (supportVans || [])
    .filter((v) => !v.archived && v.docType === 'support_van')
    .forEach((v) => {
      const fair = fMap.get(String(v.fairId)) || {};
      const plate = (v.plate || 'Sem matrícula').toUpperCase().trim();
      const loadDate = v.pickupDate || fair.anticipationStart || fair.buildStart || today;
      const returnDate = v.returnDate || fair.dismantleEnd || loadDate;

      fleetOperations.push({
        id: `van_${v.id}`,
        vehicleType: v.vanType || 'Carrinha 3.5t',
        company: v.ownership || 'Carrinha de Apoio',
        plate,
        driver: v.driverName || '',
        fairId: v.fairId,
        fairName: fair.name || 'Feira',
        fairCity: fair.city || '',
        loadDate: String(loadDate).slice(0, 10),
        unloadDate: String(loadDate).slice(0, 10),
        dismantleDate: String(returnDate).slice(0, 10),
        returnDate: String(returnDate).slice(0, 10),
        notes: v.notes || '',
      });
    });

  // Detetar Sobreposições / Conflitos de Matrícula (mesmo veículo em feiras diferentes em datas sobrepostas)
  const byPlate = new Map();
  fleetOperations.forEach((op) => {
    if (op.plate && op.plate !== 'SEM MATRÍCULA') {
      if (!byPlate.has(op.plate)) byPlate.set(op.plate, []);
      byPlate.get(op.plate).push(op);
    }
  });

  const conflicts = [];
  byPlate.forEach((ops, plate) => {
    if (ops.length > 1) {
      for (let i = 0; i < ops.length; i++) {
        for (let j = i + 1; j < ops.length; j++) {
          const a = ops[i];
          const b = ops[j];
          if (a.fairId !== b.fairId) {
            // Verificar sobreposição entre [a.loadDate, a.returnDate] e [b.loadDate, b.returnDate]
            if (a.loadDate <= b.returnDate && a.returnDate >= b.loadDate) {
              conflicts.push({
                plate,
                opA: a,
                opB: b,
                description: `A viatura ${plate} está planeada em simultâneo para ${a.fairName} e ${b.fairName}.`,
              });
            }
          }
        }
      }
    }
  });

  // Ordenar por data de carga
  fleetOperations.sort((a, b) => (a.loadDate || '').localeCompare(b.loadDate || ''));

  return {
    today,
    fleetOperations,
    totalVehicles: fleetOperations.length,
    conflicts,
    hasConflicts: conflicts.length > 0,
  };
}

export async function openFleetTimelineModal(currentFairId = '', ctx) {
  const { $, $$, esc, fmtDate, api, modal, closeModal, toast, goScoped } = ctx;
  const [fairs, allTrucks, allDocs] = await Promise.all([
    api('/records/fair?archived=0').then((r) => r.items || []),
    api('/records/truck?archived=0').then((r) => r.items || []),
    api('/records/fair_transport_doc?archived=0').then((r) => r.items || []),
  ]);

  const supportVans = allDocs.filter((d) => d.docType === 'support_van');
  const model = buildFleetTimelineModel({
    fairs,
    trucks: allTrucks,
    supportVans,
  });

  modal(`<div class="modal-head ux-modal-head-dark">
    <div>
      <h3 class="ux-modal-title-dark">📅 Cronograma Global de Frotas & Trânsitos Multi-Feira</h3>
      <small class="flt-c2">Visão panorâmica de camiões TIR e carrinhas em todas as feiras ativas</small>
    </div>
    <button class="btn" data-close>Fechar</button>
  </div>
  <div class="flt-p16-maxh-scroll">
    ${
      model.hasConflicts
        ? `
      <div class="flt-bg-bd-p12-r">
        <b class="flt-c-fs13">⚠️ Atenção: ${__pl(model.conflicts.length, 'Conflito', 'Conflitos')} de Sobreposição de Viatura Detetado(s):</b>
        <ul class="flt-m6-0-0-pl-fs12-c">
          ${model.conflicts.map((c) => `<li><b>${esc(c.plate)}:</b> ${esc(c.description)}</li>`).join('')}
        </ul>
      </div>
    `
        : ''
    }

    <div class="flt-grid-gtc-gap10-mb16">
      <div class="flt-bg-bd-p10-r">
        <small class="flt-c-tt-fs10-b700">Viaturas Registadas</small>
        <b class="flt-fs20-blk">${model.totalVehicles}</b>
      </div>
      <div class="flt-bg-bd-p10-r2">
        <small class="flt-c-tt-fs10-b7002">Feiras com Transporte</small>
        <b class="flt-fs20-blk-c">${new Set(model.fleetOperations.map((o) => o.fairId)).size}</b>
      </div>
      <div class="flt-bg-bd-p10-r">
        <small class="flt-c-tt-fs10-b700">Estado de Conflitos</small>
        <b style="font-size:18px;display:block;color:${model.hasConflicts ? '#b91c1c' : '#16a34a'}">
          ${model.hasConflicts ? `${model.conflicts.length} sobreposições` : '✓ Sem conflitos de frota'}
        </b>
      </div>
    </div>

    <div class="flt-flex-between-aicenter-mb12">
      <h4 class="flt-m0-fs14-tt-ls">Cronograma de Operações Rodoviárias</h4>
      <div class="ux-btn-row">
        <button class="btn compact" id="fleetPrintBtn">🖨️ Imprimir Cronograma</button>
      </div>
    </div>

    <div class="fleet-table-wrap">
      ${
        model.fleetOperations.length
          ? `<table class="table fleet-table">
        <thead><tr><th>Viatura</th><th>Feira</th><th>Transportadora · Condutor</th><th>📦 Carga Armazém</th>
          <th>🏗️ Descarga Pavilhão</th><th>🔄 Carga Desmontagem</th><th>🏁 Retorno Armazém</th>
          <th>Estado</th></tr></thead>
        <tbody>${model.fleetOperations
          .map((op) => {
            const isCurrent = String(op.fairId) === String(currentFairId);
            const hasConflict = model.conflicts.some((c) => c.plate === op.plate);
            return `<tr class="${hasConflict ? 'fleet-conflict' : isCurrent ? 'fleet-current' : ''}">
            <td><b>${esc(op.plate)}</b><small>${esc(op.vehicleType)}</small></td>
            <td><b>${esc(op.fairName)}</b><small>${esc(op.fairCity)}${isCurrent ? ' · esta Feira' : ''}</small></td>
            <td>${esc(op.company)}${op.driver ? `<small>${esc(op.driver)}</small>` : ''}</td>
            <td>${fmtDate(op.loadDate)}</td>
            <td class="fleet-unload">${fmtDate(op.unloadDate)}</td>
            <td>${fmtDate(op.dismantleDate)}</td>
            <td class="fleet-return">${fmtDate(op.returnDate)}</td>
            <td>${hasConflict ? '<span class="tag danger">⚠ Conflito</span>' : '<span class="tag good">OK</span>'}</td>
          </tr>${op.notes ? `<tr class="fleet-notes"><td colspan="8">📝 ${esc(op.notes)}</td></tr>` : ''}`;
          })
          .join('')}</tbody>
      </table>`
          : '<div class="empty flt-p24-center">Nenhuma viatura ou transporte registado no sistema.</div>'
      }
    </div>
  </div>`);

  $('#fleetPrintBtn').onclick = () => window.print();
}
