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

  modal(`<div class="modal-head" style="background:#0f172a;color:#fff;border-bottom:none">
    <div>
      <h3 style="color:#fff">📅 Cronograma Global de Frotas & Trânsitos Multi-Feira</h3>
      <small style="color:#94a3b8">Visão panorâmica de camiões TIR e carrinhas em todas as feiras ativas</small>
    </div>
    <button class="btn" data-close style="color:#fff;border-color:#475569">Fechar</button>
  </div>
  <div style="padding:16px;max-height:80vh;overflow-y:auto">
    ${
      model.hasConflicts
        ? `
      <div style="background:#fef2f2;border:1px solid #fecaca;padding:12px;border-radius:6px;margin-bottom:16px">
        <b style="color:#991b1b;font-size:13px">⚠️ Atenção: ${__pl(model.conflicts.length, 'Conflito', 'Conflitos')} de Sobreposição de Viatura Detetado(s):</b>
        <ul style="margin:6px 0 0;padding-left:20px;font-size:12px;color:#7f1d1d">
          ${model.conflicts.map((c) => `<li><b>${esc(c.plate)}:</b> ${esc(c.description)}</li>`).join('')}
        </ul>
      </div>
    `
        : ''
    }

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:16px">
      <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:10px;border-radius:6px">
        <small style="color:#64748b;text-transform:uppercase;font-size:10px;font-weight:700">Viaturas Registadas</small>
        <b style="font-size:20px;display:block">${model.totalVehicles}</b>
      </div>
      <div style="background:#eff6ff;border:1px solid #bfdbfe;padding:10px;border-radius:6px">
        <small style="color:#1e40af;text-transform:uppercase;font-size:10px;font-weight:700">Feiras com Transporte</small>
        <b style="font-size:20px;display:block;color:#1d4ed8">${new Set(model.fleetOperations.map((o) => o.fairId)).size}</b>
      </div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:10px;border-radius:6px">
        <small style="color:#64748b;text-transform:uppercase;font-size:10px;font-weight:700">Estado de Conflitos</small>
        <b style="font-size:18px;display:block;color:${model.hasConflicts ? '#b91c1c' : '#16a34a'}">
          ${model.hasConflicts ? `${model.conflicts.length} sobreposições` : '✓ Sem conflitos de frota'}
        </b>
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
      <h4 style="margin:0;font-size:14px;text-transform:uppercase;letter-spacing:.05em">Cronograma de Operações Rodoviárias</h4>
      <div style="display:flex;gap:6px">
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
          : '<div class="empty" style="padding:24px;text-align:center">Nenhuma viatura ou transporte registado no sistema.</div>'
      }
    </div>
  </div>`);

  $('#fleetPrintBtn').onclick = () => window.print();
}
