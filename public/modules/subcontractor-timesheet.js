const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
// Stand Logistics — Mapa de Conferência de Horas de Subcontratados (Validação de Faturas de Equipas Externas)

export function isSubcontractorWorker(w = {}, defaultInternalCompany = '') {
  if (!w) return false;
  const wt = String(w.workerType || w.bond || w.type || '')
    .trim()
    .toLowerCase();
  const comp = String(w.company || '')
    .trim()
    .toLowerCase();
  const internal = String(defaultInternalCompany || '')
    .trim()
    .toLowerCase();
  if (wt.includes('interno') || wt.includes('interna') || wt.includes('quadro') || wt.includes('efetivo')) {
    return false;
  }
  // O vínculo marcado na ficha (Externo, Subcontratado…) manda; a empresa só decide quando o vínculo não está preenchido.
  if (w.isSubcontractor || w.external || w.subcontractor) return true;
  if (
    wt.includes('subcontrat') ||
    wt.includes('extern') ||
    wt.includes('prestador') ||
    wt.includes('freelanc') ||
    wt.includes('outsource') ||
    wt.includes('tempor')
  ) {
    return true;
  }
  if (
    comp &&
    (['interno', 'interna', 'quadro', 'próprio', 'proprio', 'stand logistics', 'quality impact'].includes(
      comp,
    ) ||
      (internal && comp === internal))
  ) {
    return false;
  }
  if (comp && internal && comp !== internal) {
    return true;
  }
  return false;
}

export function buildSubcontractorTimesheetModel({
  fair = {},
  attendances = [],
  workers = [],
  team = [],
  defaultInternalCompany = '',
  onlySubcontractors = true,
} = {}) {
  const wm = new Map((workers || []).map((w) => [String(w.id), w]));
  const roleByWorker = new Map((team || []).map((t) => [String(t.workerId), t.role || '']));
  const teamIds = new Set((team || []).filter((t) => !t.archived).map((t) => String(t.workerId)));
  for (const a of attendances || []) {
    if (!a.archived && a.workerId) teamIds.add(String(a.workerId));
  }

  const workerRows = [];
  for (const wid of teamIds) {
    const w = wm.get(wid);
    if (!w || w.archived) continue;
    const isSub = isSubcontractorWorker(w, defaultInternalCompany);
    if (onlySubcontractors && !isSub) continue;

    const entries = (attendances || [])
      .filter((a) => !a.archived && String(a.workerId) === wid)
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));

    const presentDays = entries.filter((e) => !e.status || e.status === 'Presente').length;
    const travelDays = entries.filter((e) => e.status === 'Viagem').length;
    const offDays = entries.filter((e) => e.status === 'Folga' || e.status === 'Falta').length;
    const normalHours = entries.reduce((n, e) => n + Number(e.hours || 0), 0);
    const extraHours = entries.reduce((n, e) => n + Number(e.extraHours || 0), 0);

    workerRows.push({
      workerId: wid,
      name: w.name || 'Trabalhador',
      role: roleByWorker.get(wid) || w.role || 'Montador',
      company: String(w.company || '').trim() || (isSub ? 'Subcontratado Independente' : 'Equipa Interna'),
      workerType: w.workerType || (isSub ? 'Subcontratado' : 'Interno'),
      isSubcontractor: isSub,
      presentDays,
      travelDays,
      offDays,
      normalHours,
      extraHours,
      totalHours: normalHours + extraHours,
      entries,
    });
  }

  workerRows.sort((a, b) => a.company.localeCompare(b.company, 'pt') || a.name.localeCompare(b.name, 'pt'));

  const companyMap = new Map();
  for (const row of workerRows) {
    if (!companyMap.has(row.company)) {
      companyMap.set(row.company, {
        company: row.company,
        workersCount: 0,
        presentDays: 0,
        travelDays: 0,
        normalHours: 0,
        extraHours: 0,
        totalHours: 0,
        workers: [],
      });
    }
    const g = companyMap.get(row.company);
    g.workersCount++;
    g.presentDays += row.presentDays;
    g.travelDays += row.travelDays;
    g.normalHours += row.normalHours;
    g.extraHours += row.extraHours;
    g.totalHours += row.totalHours;
    g.workers.push(row);
  }

  const companies = [...companyMap.values()];

  return {
    fairName: fair.name || 'Feira',
    city: fair.city || '',
    country: fair.country || '',
    companies,
    workers: workerRows,
    totalCompanies: companies.length,
    totalWorkers: workerRows.length,
    totalPresentDays: workerRows.reduce((n, r) => n + r.presentDays, 0),
    totalTravelDays: workerRows.reduce((n, r) => n + r.travelDays, 0),
    totalNormalHours: workerRows.reduce((n, r) => n + r.normalHours, 0),
    totalExtraHours: workerRows.reduce((n, r) => n + r.extraHours, 0),
    totalCombinedHours: workerRows.reduce((n, r) => n + r.totalHours, 0),
  };
}

export function formatSubcontractorTimesheetText(model) {
  const lines = [];
  lines.push(`⏱️ MAPA DE CONFERÊNCIA DE SUBCONTRATADOS — ${model.fairName}`);
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  lines.push(`• Empresas / Equipas: ${model.totalCompanies} | Elementos: ${model.totalWorkers}`);
  lines.push(
    `• Total Turnos (Dias Presentes): ${model.totalPresentDays}d (+ ${model.totalTravelDays}d viagem)`,
  );
  lines.push(
    `• Total Horas Registadas: ${model.totalNormalHours}h normais + ${model.totalExtraHours}h extra = ${model.totalCombinedHours}h\n`,
  );

  for (const c of model.companies) {
    lines.push(
      `🏢 ${c.company} (${__pl(c.workersCount, 'pessoa', 'pessoas')} · ${c.presentDays}d trab. · ${c.normalHours}h + ${c.extraHours}h extra = ${c.totalHours}h):`,
    );
    for (const w of c.workers) {
      lines.push(
        `   • ${w.name} (${w.role}): ${w.presentDays}d pres.${w.travelDays ? ` + ${w.travelDays}d viagem` : ''} | ${w.normalHours}h normais + ${w.extraHours}h extra = ${w.totalHours}h`,
      );
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

export async function openSubcontractorTimesheetModal(fid, fairDataFn, ctx) {
  const { $, $$, api, esc, fmtDate, modal, toast, downloadText, getAppConfig, openFairDetail } = ctx;
  let [d, cfg] = await Promise.all([
    fairDataFn(fid),
    getAppConfig ? getAppConfig().catch(() => null) : Promise.resolve(null),
  ]);

  let onlySub = true;
  let showAddPanel = false;

  const computeModel = () => {
    return buildSubcontractorTimesheetModel({
      fair: d.fair,
      attendances: d.fair_attendance || [],
      workers: d.workers || [],
      team: d.fair_team || [],
      defaultInternalCompany: cfg?.defaultInternalCompany || cfg?.companyName || '',
      onlySubcontractors: onlySub,
    });
  };

  const getFairDatesList = (startStr, endStr) => {
    const out = [];
    const s = String(startStr || '').slice(0, 10);
    const e = String(endStr || s).slice(0, 10);
    if (!s) return out;
    const cur = new Date(s + 'T12:00:00Z');
    const last = new Date((e >= s ? e : s) + 'T12:00:00Z');
    let guard = 0;
    while (cur <= last && guard < 45) {
      out.push(cur.toISOString().slice(0, 10));
      cur.setUTCDate(cur.getUTCDate() + 1);
      guard++;
    }
    return out;
  };

  const defaultStart = (
    d.fair?.buildStart ||
    d.fair?.anticipationStart ||
    d.fair?.eventStart ||
    new Date().toISOString()
  ).slice(0, 10);
  const defaultEnd = (d.fair?.dismantleEnd || d.fair?.buildEnd || d.fair?.eventEnd || defaultStart).slice(
    0,
    10,
  );

  const renderContent = () => {
    const model = computeModel();
    const allSubWorkers = (d.workers || []).filter(
      (w) => !w.archived && isSubcontractorWorker(w, cfg?.defaultInternalCompany || cfg?.companyName || ''),
    );

    return `
      <div class="kpis" style="margin-bottom:12px">
        <div class="kpi"><span>Empresas Subcontratadas</span><b>${model.totalCompanies}</b></div>
        <div class="kpi"><span>Elementos Identificados</span><b>${model.totalWorkers}</b></div>
        <div class="kpi"><span>Dias Apontados na Feira</span><b>${model.totalPresentDays}d</b><small>${model.totalTravelDays}d viagem</small></div>
        <div class="kpi"><span>Horas Registadas</span><b>${model.totalNormalHours}h</b><small>+${model.totalExtraHours}h extra</small></div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <button type="button" class="btn ${showAddPanel ? '' : 'primary'}" id="subToggleAddBtn">➕ Identificar Subcontratado & Apontar Dias</button>
          <label style="margin:0;display:flex;align-items:center;gap:6px;font-size:12px;cursor:pointer">
            <input type="checkbox" id="subOnlyToggle" ${onlySub ? 'checked' : ''}>
            <span>Apenas <b>Subcontratados</b></span>
          </label>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn" id="subCopyTextBtn">📋 Copiar Resumo</button>
          <button type="button" class="btn" id="subExportXlsBtn">📊 Excel (.xls)</button>
          <button type="button" class="btn primary" id="subPrintA4Btn">🖨️ Folha A4 de Horas & Assinaturas</button>
        </div>
      </div>

      ${
        showAddPanel
          ? `
        <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:14px;margin-bottom:14px">
          <b style="display:block;font-size:13px;color:#1e3a8a;margin-bottom:8px">👷 Identificar Subcontratado e Apontar Dias em que Estará na Feira</b>
          <div class="form" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px">
            <label>
              <span>Subcontratado Existente (opcional)</span>
              <select id="subPickWorker">
                <option value="">— Novo subcontratado ou escolher externo da lista —</option>
                ${allSubWorkers
                  .map(
                    (w) => `<option value="${esc(w.id)}" data-name="${esc(w.name)}"
                  data-comp="${esc(w.company || '')}"
                  data-role="${esc(w.role || 'Montador')}">${esc(w.name)} (${esc(w.company || w.workerType || 'Subcontratado')})</option>`,
                  )
                  .join('')}
              </select>
            </label>
            <label>
              <span>Nome do Subcontratado</span>
              <input id="subNewName" placeholder="Ex: João Silva">
            </label>
            <label>
              <span>Empresa Subcontratada</span>
              <input id="subNewCompany" placeholder="Ex: Equipa Externa Lda">
            </label>
            <label>
              <span>Função</span>
              <input id="subNewRole" value="Montador" placeholder="Ex: Carpinteiro">
            </label>
            <label>
              <span>1.º Dia na Feira</span>
              <input type="date" id="subStartDate" value="${esc(defaultStart)}">
            </label>
            <label>
              <span>Último Dia na Feira</span>
              <input type="date" id="subEndDate" value="${esc(defaultEnd)}">
            </label>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px">
            <button type="button" class="btn" id="subCancelAddBtn">Cancelar</button>
            <button type="button" class="btn primary" id="subConfirmAddBtn">✓ Guardar Subcontratado e Apontar Dias</button>
          </div>
        </div>
      `
          : ''
      }

      <div style="max-height:380px;overflow-y:auto;display:grid;gap:12px">
        ${
          model.companies.length
            ? model.companies
                .map(
                  (c) => `
          <div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px;background:#f8fafc">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px">
              <div>
                <b style="font-size:14px">🏢 ${esc(c.company)}</b>
                <span class="tag" style="margin-left:6px">${__pl(c.workersCount, 'pessoa', 'pessoas')}</span>
              </div>
              <div style="font-size:12px;color:#0f172a">
                <b>${c.presentDays}</b> dia(s) apontados · <b>${c.normalHours}h</b> + <b>${c.extraHours}h</b> extra = <b>${c.totalHours}h</b>
              </div>
            </div>
            <table class="table" style="margin:0;background:#fff;width:100%;font-size:12px">
              <thead>
                <tr>
                  <th>Trabalhador</th>
                  <th>Função</th>
                  <th>Dias Apontados na Feira</th>
                  <th style="text-align:center">Total Dias</th>
                  <th style="text-align:right">Total Horas</th>
                </tr>
              </thead>
              <tbody>
                ${c.workers
                  .map(
                    (w) => `
                  <tr>
                    <td><b>${esc(w.name)}</b></td>
                    <td>${esc(w.role)}</td>
                    <td><small style="color:#334155">${
                      w.entries.length
                        ? w.entries
                            .map(
                              (e) => `<span
                      class="tag"
                      style="margin:1px">${fmtDate(e.date)}</span>`,
                            )
                            .join(' ')
                        : 'Sem dias apontados'
                    }</small>
                      </td>
                    <td style="text-align:center"><b>${w.presentDays}d</b></td>
                    <td style="text-align:right"><b>${w.totalHours}h</b></td>
                  </tr>
                `,
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `,
                )
                .join('')
            : `<div
              class="empty">Sem subcontratados apontados nesta feira. Clica em <b>"➕ Identificar Subcontratado & Apontar ` +
              `Dias"</b> para indicar quem vai estar na feira e gerar a folha de assinaturas para o responsável no local.</div>`
        }
      </div>
    `;
  };

  modal(`
    <div class="modal-head">
      <div>
        <h3>⏱️ Mapa de Horas de Subcontratados · ${esc(d.fair?.name || 'Feira')}</h3>
        <small>Identifica os subcontratados e os dias em que vão estar na feira e imprime a folha para o responsável no local marcar as horas e recolher assinaturas.</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>
    <div id="subTimesheetHost">${renderContent()}</div>
  `);

  const bindEvents = () => {
    const toggleAdd = $('#subToggleAddBtn');
    if (toggleAdd) {
      toggleAdd.onclick = () => {
        showAddPanel = !showAddPanel;
        $('#subTimesheetHost').innerHTML = renderContent();
        bindEvents();
      };
    }
    const cancelAdd = $('#subCancelAddBtn');
    if (cancelAdd) {
      cancelAdd.onclick = () => {
        showAddPanel = false;
        $('#subTimesheetHost').innerHTML = renderContent();
        bindEvents();
      };
    }
    const pickSel = $('#subPickWorker');
    if (pickSel) {
      pickSel.onchange = () => {
        const opt = pickSel.selectedOptions?.[0];
        if (opt && opt.value) {
          if ($('#subNewName')) $('#subNewName').value = opt.dataset.name || '';
          if ($('#subNewCompany')) $('#subNewCompany').value = opt.dataset.comp || '';
          if ($('#subNewRole')) $('#subNewRole').value = opt.dataset.role || 'Montador';
        }
      };
    }
    const confirmAdd = $('#subConfirmAddBtn');
    if (confirmAdd) {
      confirmAdd.onclick = async () => {
        let wid = $('#subPickWorker')?.value || '';
        const name = ($('#subNewName')?.value || '').trim();
        const company = ($('#subNewCompany')?.value || '').trim() || 'Subcontratado';
        const role = ($('#subNewRole')?.value || '').trim() || 'Montador';
        const sDate = $('#subStartDate')?.value || defaultStart;
        const eDate = $('#subEndDate')?.value || sDate;
        if (!wid && !name) return toast('Indica o nome do subcontratado ou escolhe um da lista.');
        confirmAdd.disabled = true;
        if (!wid) {
          const created = (
            await api('/records/worker', {
              method: 'POST',
              json: {
                name,
                company,
                role,
                workerType: 'Subcontratado',
                isSubcontractor: true,
                status: 'Ativo',
              },
            })
          ).item;
          wid = created.id;
        }
        const inTeam = (d.fair_team || []).some((t) => !t.archived && String(t.workerId) === String(wid));
        if (!inTeam) {
          await api('/records/fair_team', { method: 'POST', json: { fairId: fid, workerId: wid, role } });
        }
        const days = getFairDatesList(sDate, eDate);
        const existingDates = new Set(
          (d.fair_attendance || [])
            .filter((a) => !a.archived && String(a.workerId) === String(wid))
            .map((a) => a.date),
        );
        for (const day of days) {
          if (!existingDates.has(day)) {
            await api('/records/fair_attendance', {
              method: 'POST',
              json: { fairId: fid, workerId: wid, date: day, status: 'Presente', hours: 8, extraHours: 0 },
            });
          }
        }
        toast(`Subcontratado apontado (${__pl(days.length, 'dia', 'dias')} na feira)!`);
        showAddPanel = false;
        d = await fairDataFn(fid);
        $('#subTimesheetHost').innerHTML = renderContent();
        bindEvents();
        if (openFairDetail) openFairDetail(fid);
      };
    }
    const chk = $('#subOnlyToggle');
    if (chk) {
      chk.onchange = () => {
        onlySub = chk.checked;
        $('#subTimesheetHost').innerHTML = renderContent();
        bindEvents();
      };
    }
    const copyBtn = $('#subCopyTextBtn');
    if (copyBtn) {
      copyBtn.onclick = async () => {
        const text = formatSubcontractorTimesheetText(computeModel());
        try {
          await navigator.clipboard.writeText(text);
          toast('Mapa de horas copiado!');
        } catch {
          toast('Copiado!');
        }
      };
    }
    const xlsBtn = $('#subExportXlsBtn');
    if (xlsBtn) {
      xlsBtn.onclick = () => {
        const model = computeModel();
        const headers = [
          'Empresa',
          'Trabalhador',
          'Função',
          'Dias Presente',
          'Dias Viagem',
          'Horas Normais',
          'Horas Extra',
          'Total Horas',
        ];
        const rows = model.workers.map((w) => [
          w.company,
          w.name,
          w.role,
          w.presentDays,
          w.travelDays,
          w.normalHours,
          w.extraHours,
          w.totalHours,
        ]);
        const html = `<html><head><meta charset="utf-8"></head><body><table border="1"><thead>
          <tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
          <tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${esc(String(v ?? ''))}</td>`).join('')}</tr>`).join('')}</tbody>
          </table></body></html>`;
        if (downloadText) {
          downloadText(
            `mapa-horas-subcontratados-${new Date().toISOString().slice(0, 10)}.xls`,
            html,
            'application/vnd.ms-excel;charset=utf-8',
          );
          toast('Ficheiro Excel exportado!');
        }
      };
    }
    const printBtn = $('#subPrintA4Btn');
    if (printBtn) {
      printBtn.onclick = () => {
        const model = computeModel();
        const w = window.open('about:blank', '_blank');
        if (!w) return toast('Permite a abertura de janelas para imprimir.');
        const fallbackDays = getFairDatesList(defaultStart, defaultEnd).slice(0, 8);
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>Mapa de Horas de Subcontratados - ${esc(model.fairName)}</title><style>
          body{font:12.5px "Segoe UI",Arial,sans-serif;color:#0f172a;margin:0;padding:20px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
          .head{border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:flex-end}
          h1{font-size:20px;margin:4px 0}
          .comp-box{border:1px solid #94a3b8;border-radius:6px;padding:12px;margin-bottom:16px;break-inside:avoid}
          table{width:100%;border-collapse:collapse;font-size:12px;margin-top:8px}
          th,td{border:1px solid #1e293b;padding:8px;text-align:left}
          th{background:#e2e8f0;text-transform:uppercase;font-size:10.5px}
          .sign-cell{height:30px;min-width:140px}
          .sig-footer{display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:18px;padding-top:10px}
          .sig-line{border-top:1px solid #0f172a;padding-top:6px;margin-top:28px;font-size:11px;text-align:center}
          .no-print{margin-bottom:14px;text-align:right}
          .btn{background:#2563eb;color:#fff;border:none;padding:8px 16px;border-radius:6px;cursor:pointer;font-weight:600}
          @media print{.no-print{display:none}@page{size:A4;margin:10mm}}
        </style></head><body>
          <div class="no-print"><button class="btn" onclick="window.print()">🖨️ Imprimir Folha de Horas & Assinaturas / Guardar PDF</button></div>
          <div class="head">
            <div><small
              style="font-weight:700;color:#334155;letter-spacing:.04em">MAPA DE HORAS DE SUBCONTRATADOS · FOLHA DE OBRA E ASSINATURAS</small>
              <h1>${esc(model.fairName)}</h1>
              <div>${esc([d.fair?.venue, model.city, model.country].filter(Boolean).join(' · '))}</div></div>
            <div style="text-align:right"><b>Folha de Controlo do Responsável no Local</b><br><small>Emitido em ${new Date().toLocaleDateString('pt-PT')}</small></div>
          </div>
          ${model.companies
            .flatMap((c) =>
              c.workers.map((wk) => {
                const daysList = wk.entries.length
                  ? wk.entries.map((e) => ({ date: e.date, hours: e.hours, extra: e.extraHours }))
                  : fallbackDays.map((dt) => ({ date: dt, hours: '', extra: '' }));
                return `
              <div class="comp-box">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <div><b style="font-size:13.5px">Subcontratado: ${esc(wk.name)}</b> · <span style="color:#334155">Função: ${esc(wk.role)}</span></div>
                  <div><b>Empresa: ${esc(c.company)}</b></div>
                </div>
                <table>
                  <thead>
                    <tr>
                      <th style="width:95px">Data / Dia</th>
                      <th style="width:75px">Hora Entrada</th>
                      <th style="width:75px">Hora Saída</th>
                      <th style="width:65px">Almoço</th>
                      <th style="width:75px">Total Horas</th>
                      <th style="width:75px">Horas Extra</th>
                      <th>Assinatura do Trabalhador (Subcontratado)</th>
                      <th style="width:95px">Rubrica Resp.</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${daysList
                      .map(
                        (dy) => `
                      <tr>
                        <td><b>${fmtDate(dy.date)}</b></td>
                        <td></td>
                        <td></td>
                        <td></td>
                        <td></td>
                        <td></td>
                        <td class="sign-cell"></td>
                        <td></td>
                      </tr>
                    `,
                      )
                      .join('')}
                  </tbody>
                </table>
                <div class="sig-footer">
                  <div class="sig-line"><b>Assinatura do Trabalhador Subcontratado</b><br><small>${esc(wk.name)} (${esc(c.company)})</small></div>
                  <div class="sig-line"><b>Assinatura do Responsável no Local</b><br><small>Conferência de Horas em Obra</small></div>
                </div>
              </div>
            `;
              }),
            )
            .join('')}
        </body></html>`;
        w.document.open();
        w.document.write(html);
        w.document.close();
        const pb = w.document.querySelector('.no-print button');
        if (pb) pb.onclick = () => w.print();
      };
    }
  };

  bindEvents();
}
