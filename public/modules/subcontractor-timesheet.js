import { __pl } from './fair-page/pl.js';
// Stand Logistics — Mapa de Conferência de Horas de Subcontratados (Validação de Faturas de Equipas Externas)
import { formatSubcontractorTimesheetSheet } from './subcontractor-timesheet-sheet.js';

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
  const teamIds = new Set();
  const excludedIds = new Set();
  for (const t of team || []) {
    if (t.archived || !t.workerId) continue;
    const wid = String(t.workerId);
    if (t.excludeFromTimesheet) excludedIds.add(wid);
    else {
      excludedIds.delete(wid);
      teamIds.add(wid);
    }
  }
  for (const a of attendances || []) {
    if (!a.archived && a.workerId) {
      const wid = String(a.workerId);
      teamIds.add(wid);
      excludedIds.delete(wid);
    }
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
      <div class="kpis sct-kpis">
        <div class="kpi"><span>Empresas Subcontratadas</span><b>${model.totalCompanies}</b></div>
        <div class="kpi"><span>Elementos Identificados</span><b>${model.totalWorkers}</b></div>
        <div class="kpi"><span>Dias Apontados na Feira</span><b>${model.totalPresentDays}d</b><small>${model.totalTravelDays}d viagem</small></div>
        <div class="kpi"><span>Horas Registadas</span><b>${model.totalNormalHours}h</b><small>+${model.totalExtraHours}h extra</small></div>
      </div>

      <div class="sct-toolbar">
        <div class="sct-toolbar-left">
          <button type="button" class="btn" id="subToggleAddBtn">➕ Adicionar Subcontratado à Folha</button>
          <label class="sct-only-label">
            <input type="checkbox" id="subOnlyToggle" ${onlySub ? 'checked' : ''}>
            <span>Apenas <b>Subcontratados</b></span>
          </label>
          <label class="sct-print-range"><span>Dias A4:</span>
            <input type="date" id="subPrintStart" value="${esc(defaultStart)}" aria-label="1.º dia da folha A4">
            <span>→</span>
            <input type="date" id="subPrintEnd" value="${esc(defaultEnd)}" aria-label="Último dia da folha A4">
          </label>
        </div>
        <div class="sct-toolbar-actions">
          <button type="button" class="btn" id="subCopyTextBtn">📋 Copiar Resumo</button>
          <button type="button" class="btn" id="subExportXlsBtn">📊 Excel (.xls)</button>
          <button type="button" class="btn primary" id="subPrintA4Btn">🖨️ Folha A4 de Horas & Assinaturas</button>
        </div>
      </div>

      ${
        showAddPanel
          ? `
        <div class="sct-add">
          <b class="sct-add-title">👷 Identificar Subcontratado e Apontar Dias em que Estará na Feira</b>
          <div class="form sct-add-form">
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
          <div class="sct-add-actions">
            <button type="button" class="btn" id="subCancelAddBtn">Cancelar</button>
            <button type="button" class="btn primary" id="subConfirmAddBtn">✓ Guardar Subcontratado e Apontar Dias</button>
          </div>
        </div>
      `
          : ''
      }

      <div class="sct-list">
        ${
          model.companies.length
            ? model.companies
                .map(
                  (c) => `
          <div class="sct-company">
            <div class="sct-company-head">
              <div>
                <b class="sct-company-name">🏢 ${esc(c.company)}</b>
                <span class="tag sct-count-tag">${__pl(c.workersCount, 'pessoa', 'pessoas')}</span>
              </div>
              <div class="sct-company-totals">
                <b>${c.presentDays}</b> dia(s) apontados · <b>${c.normalHours}h</b> + <b>${c.extraHours}h</b> extra = <b>${c.totalHours}h</b>
              </div>
            </div>
            <table class="table sct-table">
              <thead>
                <tr>
                  <th>Trabalhador</th>
                  <th>Função</th>
                  <th>Dias Apontados na Feira</th>
                  <th class="sct-center">Total Dias</th>
                  <th class="sct-right">Total Horas</th>
                  <th class="sct-act-col" aria-label="Ações"></th>
                </tr>
              </thead>
              <tbody>
                ${c.workers
                  .map(
                    (w) => `
                  <tr>
                    <td><b>${esc(w.name)}</b></td>
                    <td>${esc(w.role)}</td>
                    <td><small class="sct-days">${
                      w.entries.length
                        ? w.entries
                            .map(
                              (e) => `<span
                      class="tag sct-day-tag">${fmtDate(e.date)}</span>`,
                            )
                            .join(' ')
                        : 'Sem dias apontados'
                    }</small>
                      </td>
                    <td class="sct-center"><b>${w.presentDays}d</b></td>
                    <td class="sct-right"><b>${w.totalHours}h</b></td>
                    <td class="sct-act-col">
                      <button type="button" class="icon-btn danger" data-sub-remove="${esc(w.workerId)}"
                        data-sub-name="${esc(w.name)}" title="Remover da folha de horas"
                        aria-label="Remover ${esc(w.name)} da folha">×</button>
                    </td>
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
        <h3>⏱️ Folha de Horas de Subcontratados · ${esc(d.fair?.name || 'Feira')}</h3>
        <small>Todos os subcontratados atribuídos à Equipa aparecem automaticamente. Imprime a folha A4 para apontarem as horas e assinarem na feira.</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>
    <div id="subTimesheetHost">${renderContent()}</div>
  `);

  const clearModalDirty = () => {
    const box = $('#modalContainer');
    if (box) delete box.dataset.dirty;
  };

  const bindEvents = () => {
    const toggleAdd = $('#subToggleAddBtn');
    if (toggleAdd) {
      toggleAdd.onclick = () => {
        showAddPanel = !showAddPanel;
        $('#subTimesheetHost').innerHTML = renderContent();
        bindEvents();
        clearModalDirty();
      };
    }
    const cancelAdd = $('#subCancelAddBtn');
    if (cancelAdd) {
      cancelAdd.onclick = () => {
        showAddPanel = false;
        $('#subTimesheetHost').innerHTML = renderContent();
        bindEvents();
        clearModalDirty();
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
        try {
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
          const existingTeam = (d.fair_team || []).find(
            (t) => !t.archived && String(t.workerId) === String(wid),
          );
          if (!existingTeam) {
            await api('/records/fair_team', { method: 'POST', json: { fairId: fid, workerId: wid, role } });
          } else if (existingTeam.excludeFromTimesheet) {
            await api('/records/fair_team/' + encodeURIComponent(existingTeam.id), {
              method: 'PATCH',
              json: { ...existingTeam, excludeFromTimesheet: false, role: existingTeam.role || role },
            });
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
          clearModalDirty();
          if (openFairDetail) openFairDetail(fid);
        } catch (err) {
          toast(err?.message || 'Erro ao guardar subcontratado.');
        } finally {
          if (confirmAdd.isConnected) confirmAdd.disabled = false;
        }
      };
    }
    $$('[data-sub-remove]').forEach((btn) => {
      btn.onclick = async () => {
        const wid = btn.dataset.subRemove;
        const wName = btn.dataset.subName || 'esta pessoa';
        if (!confirm(`Remover "${wName}" da folha de horas desta feira?`)) return;
        btn.disabled = true;
        try {
          const attRows = (d.fair_attendance || []).filter(
            (a) => !a.archived && String(a.workerId) === String(wid),
          );
          for (const row of attRows) {
            await api('/records/fair_attendance/' + encodeURIComponent(row.id), { method: 'DELETE' });
          }
          const teamRec = (d.fair_team || []).find((t) => !t.archived && String(t.workerId) === String(wid));
          if (teamRec) {
            await api('/records/fair_team/' + encodeURIComponent(teamRec.id), {
              method: 'PATCH',
              json: { ...teamRec, excludeFromTimesheet: true },
            });
          }
          d = await fairDataFn(fid);
          $('#subTimesheetHost').innerHTML = renderContent();
          bindEvents();
          clearModalDirty();
          toast('Pessoa removida da folha de horas');
          if (openFairDetail) openFairDetail(fid);
        } catch (err) {
          toast(err?.message || 'Erro ao remover da folha.');
          if (btn.isConnected) btn.disabled = false;
        }
      };
    });
    const chk = $('#subOnlyToggle');
    if (chk) {
      chk.onchange = () => {
        onlySub = chk.checked;
        $('#subTimesheetHost').innerHTML = renderContent();
        bindEvents();
        clearModalDirty();
      };
    }
    [$('#subPrintStart'), $('#subPrintEnd')].forEach((inp) => {
      if (inp) inp.onchange = () => clearModalDirty();
    });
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
        const s = $('#subPrintStart')?.value || defaultStart;
        const e = $('#subPrintEnd')?.value || defaultEnd;
        const fallbackDays = getFairDatesList(s, e).slice(0, 14);
        const html = formatSubcontractorTimesheetSheet({
          model,
          venue: d.fair?.venue,
          fallbackDays,
          esc,
          fmtDate,
        });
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
