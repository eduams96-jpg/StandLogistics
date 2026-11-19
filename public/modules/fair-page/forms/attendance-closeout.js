import { __pl } from '../pl.js';
export function createAttendanceCloseout(ctx, h) {
  const { $, $$, records, esc, toast, api, fmtDate, modal, closeModal, selectOptions } = ctx;
  const fairData = (...args) => h.fairData(...args);
  const openFairDetail = (...args) => h.openFairDetail(...args);
  async function fairAttendanceGrid(fid, fairTeam, workers) {
    const wm = new Map((workers || []).map((x) => [String(x.id), x]));
    const teamList = (fairTeam || [])
      .map((t) => ({ workerId: t.workerId, role: t.role, worker: wm.get(String(t.workerId)) }))
      .filter((x) => x.worker);
    const allAtt = (await api('/records/fair_attendance?fairId=' + encodeURIComponent(fid))).items || [];
    const today = new Date().toISOString().slice(0, 10);
    let selectedDate = today;

    function renderGridContent(curDate) {
      const dayRecords = allAtt.filter((x) => x.date === curDate);
      const recMap = new Map(dayRecords.map((x) => [String(x.workerId), x]));

      const rows = teamList
        .map((t) => {
          const wid = String(t.workerId);
          const rec = recMap.get(wid) || {};
          const status = rec.status || 'Presente';
          const hours = rec.hours != null ? rec.hours : 8;
          const extraHours = rec.extraHours != null ? rec.extraHours : 0;
          const notes = rec.notes || '';
          return `<tr data-wid="${esc(wid)}" data-att-id="${esc(rec.id || '')}">
        <td><b>${esc(t.worker.name)}</b><br><small class="muted">${esc(t.role || t.worker.role || '—')}</small></td>
        <td>
          <select class="att-status" style="padding:4px;border:1px solid #cbd5e1;border-radius:4px">
            ${['Presente', 'Viagem', 'Folga', 'Falta'].map((s) => `<option value="${s}" ${s === status ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </td>
        <td><input type="number" step="0.5" min="0" max="24" class="att-hours" value="${hours}" style="width:60px;padding:4px;border:1px solid #cbd5e1;border-radius:4px;text-align:right"></td>
        <td><input type="number" step="0.5" min="0" max="24" class="att-extra" value="${extraHours}" style="width:60px;padding:4px;border:1px solid #cbd5e1;border-radius:4px;text-align:right"></td>
        <td><input type="text" class="att-notes" placeholder="Obs..." value="${esc(notes)}" style="width:100%;padding:4px;border:1px solid #cbd5e1;border-radius:4px"></td>
      </tr>`;
        })
        .join('');

      return `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
        <label style="display:flex;align-items:center;gap:8px;margin:0;font-weight:600">
          Data: <input type="date" id="attDateInput" value="${curDate}" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:4px">
        </label>
        <div style="font-size:12px;color:#64748b">
          Total equipa no dia: <b>${teamList.length}</b> pessoa(s)
        </div>
      </div>
      <div style="max-height:360px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:6px">
        <table class="table" style="margin:0;font-size:13px;width:100%">
          <thead>
            <tr style="background:#f8fafc;position:sticky;top:0;z-index:1">
              <th>Trabalhador</th>
              <th style="width:120px">Presença</th>
              <th style="width:80px;text-align:right">Horas</th>
              <th style="width:80px;text-align:right">H. Extra</th>
              <th>Notas</th>
            </tr>
          </thead>
          <tbody id="attTableBody">
            ${rows || '<tr><td colspan="5" class="empty">Sem equipa atribuída a esta feira.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
    }

    modal(`<div class="modal-head"><div><h3>Registo de Presenças & Horas no Terreno</h3><small>Marcação diária por trabalhador.</small></div><button class="btn" data-close>Fechar</button></div>
    <div id="attModalBody" style="padding:16px 0">${renderGridContent(selectedDate)}</div>
    <div class="modal-actions full" style="margin-top:16px">
      <button type="button" class="btn" data-close>Fechar</button>
      <button type="button" class="btn primary" id="attSaveDayBtn">Guardar Dia</button>
    </div>`);

    const attachEvents = (curDate) => {
      const dateInput = $('#attDateInput');
      if (dateInput) {
        dateInput.onchange = (e) => {
          selectedDate = e.target.value;
          $('#attModalBody').innerHTML = renderGridContent(selectedDate);
          attachEvents(selectedDate);
        };
      }
      const saveBtn = $('#attSaveDayBtn');
      if (saveBtn) {
        saveBtn.onclick = async () => {
          const rows = $$('#attTableBody tr[data-wid]');
          let saved = 0;
          for (const row of rows) {
            const wid = row.dataset.wid;
            const existingId = row.dataset.attId;
            const status = row.querySelector('.att-status')?.value || 'Presente';
            const hours = Number(row.querySelector('.att-hours')?.value || 0);
            const extraHours = Number(row.querySelector('.att-extra')?.value || 0);
            const notes = row.querySelector('.att-notes')?.value?.trim() || '';

            const payload = {
              fairId: fid,
              workerId: wid,
              date: selectedDate,
              status,
              hours,
              extraHours,
              notes,
            };
            if (existingId) {
              await api('/records/fair_attendance/' + encodeURIComponent(existingId), {
                method: 'PATCH',
                json: payload,
              });
            } else {
              const res = await api('/records/fair_attendance', { method: 'POST', json: payload });
              if (res?.item?.id) row.dataset.attId = res.item.id;
            }
            saved++;
          }
          toast(`Presenças de ${selectedDate} guardadas (${saved} pessoas)`);
          closeModal();
          openFairDetail(fid);
        };
      }
    };

    attachEvents(selectedDate);
  }
  async function fairAttendanceWorkerDetail(fid, wid, attendances, workers) {
    const w = (workers || []).find((x) => String(x.id) === String(wid)),
      list = (attendances || [])
        .filter((x) => String(x.workerId) === String(wid))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const totH = list.reduce((n, x) => n + Number(x.hours || 0), 0),
      totEx = list.reduce((n, x) => n + Number(x.extraHours || 0), 0);
    modal(
      `<div class="modal-head"><div><h3>Presenças de ${esc(w?.name || 'Trabalhador')}</h3>
        <small>Total: <b>${totH}h normais</b> + <b>${totEx}h extra</b> em ${__pl(list.length, 'dia', 'dias')}</small></div><button class="btn" data-close>Fechar</button></div>
        <div style="max-height:360px;overflow-y:auto;margin:12px 0"><table class="table" style="font-size:13px;width:100%"><thead><tr><th>Data</th><th>Estado</th>
        <th style="text-align:right">Horas</th><th style="text-align:right">Extra</th><th>Notas</th><th></th></tr></thead>
        <tbody>${
          list
            .map(
              (r) =>
                `<tr><td><b>${fmtDate(r.date)}</b></td><td><span ` +
                `class="tag ${r.status === 'Presente' ? 'ok' : r.status === 'Viagem' ? 'warn' : ''}">${esc(r.status || 'Presente')}</span></td><td style="text-align:right">${r.hours || 0}h</td>` +
                `<td style="text-align:right">${r.extraHours ? `+${r.extraHours}h` : '—'}</td><td>${esc(r.notes || '—')}</td><td><button class="icon-btn danger" data-del-att="${esc(r.id)}" ` +
                `title="Eliminar">×</button></td></tr>`,
            )
            .join('') ||
          '<tr><td colspan="6" class="empty">Sem registos de presença para este trabalhador.</td></tr>'
        }</tbody>
        </table></div><div class="modal-actions full"><button type="button" class="btn primary" data-close>Fechar</button></div>`,
    );
    $$('[data-del-att]').forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm('Eliminar este registo de presença?')) return;
        await api('/records/fair_attendance/' + encodeURIComponent(btn.dataset.delAtt), { method: 'DELETE' });
        closeModal();
        toast('Registo eliminado');
        openFairDetail(fid);
      };
    });
  }
  const tfCtx = () => ({
    $,
    esc,
    api,
    records,
    modal,
    closeModal,
    toast,
    selectOptions,
    openFairDetail,
    fairData,
  });
  async function fairQuickTransportDoc(fid, truckId = '', id = '') {
    const m = await import('../../transport/truck-form.js');
    return m.openTransportDocForm(fid, tfCtx(), { truckId, id });
  }
  async function fairCloseoutModal(fid, closeout, suppliers, trucks) {
    const supList = suppliers || [],
      existingRatings = closeout?.supplierRatings || {};
    modal(
      `<div class="modal-head"><div><h3>Relatório de Encerramento & Pós-Feira</h3><small>Avaliação da operação, materiais e fornecedores.</small></div><button class="btn"
        data-close>Fechar</button></div><form id="closeoutForm" class="form"><label class="full">Retorno de Material & Desmontagem<textarea id="coMaterial" rows="3"
        placeholder="Estado do material recolhido, sobras, devoluções, danos a reportar...">${esc(closeout?.materialReturn || '')}</textarea></label><label class="full">Lições Aprendidas & O ` +
        `que Correu Bem / Mal<textarea id="coLessons"
        rows="3"
        placeholder="Aspetos a manter e pontos críticos a corrigir na próxima edição da feira...">${esc(closeout?.lessonsLearned || '')}</textarea></label><label class="full">Feedback da ` +
        `Equipa & Clientes<textarea id="coTeam"
        rows="2" placeholder="Comentários dos montadores, recetividade dos clientes, clima de trabalho...">${esc(closeout?.teamFeedback || '')}</textarea></label>${
          supList.length
            ? `<div class="full" style="margin-top:10px"><b>Avaliação de Fornecedores / Parceiros:</b>
            <div style="margin-top:8px;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px">${supList
              .slice(0, 8)
              .map((s) => {
                const sid = String(s.id),
                  curVal = existingRatings[sid] || '5';
                return `<div style="background:#f8fafc;border:1px solid #e2e8f0;padding:8px;border-radius:6px">
                  <b>${esc(s.name || 'Fornecedor')}</b><br><small class="muted">${esc(s.category || 'Parceiro')}</small><div style="margin-top:6px"><select class="co-sup-rating"
                  data-sid="${esc(sid)}"
                  style="width:100%;padding:4px;border:1px solid #cbd5e1;border-radius:4px">${[5, 4, 3, 2, 1]
                    .map(
                      (num) =>
                        `<option ` +
                        `value="${num}" ${String(num) === String(curVal) ? 'selected' : ''}>${num} ★ - ${num >= 4 ? 'Bom' : num === 3 ? 'Satisfatório' : 'Mau'}</option>`,
                    )
                    .join('')}</select>
                  </div></div>`;
              })
              .join('')}</div></div>`
            : ''
        }<div class="modal-actions full" style="margin-top:16px"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar Encerramento</button></div></form>`,
    );
    $('#closeoutForm').onsubmit = async (e) => {
      e.preventDefault();
      const supplierRatings = {};
      $$('.co-sup-rating').forEach((sel) => {
        supplierRatings[sel.dataset.sid] = sel.value;
      });
      const payload = {
        fairId: fid,
        materialReturn: $('#coMaterial').value.trim(),
        lessonsLearned: $('#coLessons').value.trim(),
        teamFeedback: $('#coTeam').value.trim(),
        supplierRatings,
        closedAt: closeout?.closedAt || new Date().toISOString(),
      };
      if (closeout?.id)
        await api('/records/fair_closeout/' + encodeURIComponent(closeout.id), {
          method: 'PATCH',
          json: payload,
        });
      else await api('/records/fair_closeout', { method: 'POST', json: payload });
      closeModal();
      toast('Relatório de encerramento guardado');
      openFairDetail(fid);
    };
  }
  return { fairAttendanceGrid, fairAttendanceWorkerDetail, tfCtx, fairQuickTransportDoc, fairCloseoutModal };
}
