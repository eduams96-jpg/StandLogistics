import { __pl } from '../pl.js';
export function createAttendanceCloseout(ctx, h) {
  const { $, $$, records, esc, toast, api, fmtDate, modal, closeModal, selectOptions } = ctx;
  const fairData = (...args) => h.fairData(...args);
  const openFairDetail = (...args) => h.openFairDetail(...args);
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
  return { fairAttendanceWorkerDetail, tfCtx, fairQuickTransportDoc, fairCloseoutModal };
}
