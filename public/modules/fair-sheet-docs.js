// Ficha da Feira (Montar): quadro de instruções à mão + documentos anexados por trabalhador para WhatsApp.
import { uploadBinaryAttachment } from './attachment-upload.js';
import { openAttachment } from './form-ux.js';
import { buildWorkerItineraryText } from './travel-comms-text.js';
import { __pl } from './fair-page/pl.js';

export function workerAttachmentsList(files = [], workerId = '') {
  const wid = String(workerId || '');
  if (!wid) return [];
  return (files || []).filter(
    (a) =>
      String(a.worker_id || '') === wid || (a.entity_type === 'worker' && String(a.entity_id || '') === wid),
  );
}

function shortDocName(name = '') {
  const s = String(name || 'Documento');
  return s.length > 26 ? `${s.slice(0, 23)}…` : s;
}

export function missionInstructionsAndDocsTabHtml(d = {}, { esc = (v) => String(v ?? '') } = {}) {
  const f = d.fair || {};
  const wm = new Map((d.workers || []).map((w) => [String(w.id), w]));
  const team = (d.fair_team || []).map((t) => ({ ...t, worker: wm.get(String(t.workerId)) || {} }));
  const files = d.files || [];

  const workerRows = team.length
    ? team
        .map((t) => {
          const w = t.worker;
          const wid = String(t.workerId);
          const docs = workerAttachmentsList(files, wid);
          const chips = docs
            .map(
              (a) =>
                `<span class="adj-file-chip">` +
                `<button type="button" class="link-btn adj-file-open" data-mb-doc-open="${esc(a.id)}" ` +
                `title="Abrir ${esc(a.file_name)}">📄 ${esc(shortDocName(a.file_name))}</button>` +
                `<button type="button" class="adj-file-del" data-mb-doc-del="${esc(a.id)}" ` +
                `aria-label="Remover ${esc(a.file_name)}" title="Arquivar">×</button></span>`,
            )
            .join('');
          return (
            `<tr><td><b>${esc(w.name || 'Trabalhador')}</b><small>${esc(t.role || w.role || 'Montador')}${
              w.phone ? ` · ${esc(w.phone)}` : ''
            }</small></td>` +
            `<td><div class="adj-files">${chips}<button type="button" class="btn compact adj-attach-btn" ` +
            `data-mb-attach-worker="${esc(wid)}">📎 Anexar doc.</button></div></td>` +
            `<td><div class="row-actions">` +
            `<button type="button" class="btn compact fob-wa-btn" data-mb-wa-worker="${esc(wid)}" ` +
            `title="Enviar resumo + lista de documentos por WhatsApp">📲 WhatsApp</button>` +
            (docs.length
              ? `<button type="button" class="btn compact" data-mb-dl-worker="${esc(wid)}" ` +
                `title="Descarregar ${__pl(docs.length, 'documento', 'documentos')} para anexar no WhatsApp">` +
                `⬇️ Docs (${docs.length})</button>`
              : '') +
            `</div></td></tr>`
          );
        })
        .join('')
    : '<tr><td colspan="3">Sem equipa atribuída a esta feira.</td></tr>';

  const workerIds = new Set(team.map((t) => String(t.workerId)));
  const generalDocs = files.filter((a) => !workerIds.has(String(a.worker_id || '')));

  return (
    `<div class="fsd-instr-box">` +
    `<div class="fsd-instr-head"><b>📝 Instruções específicas da Feira (opcionais)</b>` +
    `<button type="button" class="btn primary compact" id="mbSaveInstructionsBtn">💾 Guardar instruções</button></div>` +
    `<textarea id="mbCustomInstructions" rows="4" ` +
    `placeholder="Escreve instruções à mão para a equipa (ex.: chave da carrinha, portão de acesso, contacto local, horários especiais)…">${esc(
      f.missionInstructions || '',
    )}</textarea></div>` +
    `<h4 class="fsd-h">📎 Documentação por Trabalhador (WhatsApp · sincronizada com Documentos)</h4>` +
    `<table><thead><tr><th>Trabalhador</th><th>Documentos anexados</th><th>Enviar</th></tr></thead>` +
    `<tbody>${workerRows}</tbody></table>` +
    `<input type="file" id="mbWorkerFileInput" class="hidden" multiple>` +
    (generalDocs.length
      ? `<h4 class="fsd-h">📁 Documentos gerais da Feira (${generalDocs.length})</h4>` +
        `<div class="adj-files">${generalDocs
          .map(
            (a) =>
              `<span class="adj-file-chip"><button type="button" class="link-btn adj-file-open" ` +
              `data-mb-doc-open="${esc(a.id)}">📄 ${esc(a.file_name)}</button></span>`,
          )
          .join('')}</div>`
      : '')
  );
}

export function bindInstructionsAndDocsTab(host, { fid, d, ctx, onDraftChange, reloadModal }) {
  if (!host) return;
  const { api, toast, fmtDate, openFairDetail, getToken } = ctx;
  const f = d.fair || {};
  const clearDirty = () => {
    const box = document.getElementById('modalContainer');
    if (box) delete box.dataset.dirty;
  };

  const instrTa = host.querySelector('#mbCustomInstructions');
  if (instrTa && onDraftChange) {
    instrTa.addEventListener('input', () => onDraftChange(instrTa.value));
  }

  const saveBtn = host.querySelector('#mbSaveInstructionsBtn');
  if (saveBtn) {
    saveBtn.onclick = async () => {
      const txt = host.querySelector('#mbCustomInstructions')?.value?.trim() || '';
      onDraftChange?.(txt);
      await api('/records/fair/' + encodeURIComponent(fid), {
        method: 'PATCH',
        json: { ...f, missionInstructions: txt },
      });
      clearDirty();
      toast('Instruções guardadas na Ficha de Feira');
      await openFairDetail?.(fid);
      await reloadModal();
    };
  }

  let pendingWorkerId = '';
  const fileIn = host.querySelector('#mbWorkerFileInput');
  if (fileIn) {
    fileIn.onchange = async () => {
      const files = [...(fileIn.files || [])];
      if (!files.length || !pendingWorkerId) return;
      let done = 0;
      for (const file of files) {
        if (file.size > 25 * 1024 * 1024) {
          toast(`${file.name}: máximo 25 MB`);
          continue;
        }
        await uploadBinaryAttachment(
          file,
          {
            entityType: 'worker',
            entityId: pendingWorkerId,
            workerId: pendingWorkerId,
            fairId: fid,
            category: 'Documento do Trabalhador',
          },
          { token: getToken?.() },
        );
        done++;
      }
      fileIn.value = '';
      if (done) {
        clearDirty();
        toast(`${__pl(done, 'documento anexado', 'documentos anexados')}`);
        await openFairDetail?.(fid);
        await reloadModal();
      }
    };
  }

  host.addEventListener('click', async (e) => {
    const attBtn = e.target.closest('[data-mb-attach-worker]');
    if (attBtn) {
      pendingWorkerId = attBtn.dataset.mbAttachWorker;
      fileIn?.click();
      return;
    }
    const openBtn = e.target.closest('[data-mb-doc-open]');
    if (openBtn) {
      openAttachment('/attachments/' + encodeURIComponent(openBtn.dataset.mbDocOpen) + '/download', {
        api,
        toast,
      });
      return;
    }
    const delBtn = e.target.closest('[data-mb-doc-del]');
    if (delBtn) {
      if (!confirm('Arquivar este documento?')) return;
      await api('/attachments/' + encodeURIComponent(delBtn.dataset.mbDocDel), { method: 'DELETE' });
      clearDirty();
      toast('Documento arquivado');
      await openFairDetail?.(fid);
      await reloadModal();
      return;
    }
    const dlBtn = e.target.closest('[data-mb-dl-worker]');
    if (dlBtn) {
      const wid = dlBtn.dataset.mbDlWorker;
      const w = (d.workers || []).find((x) => String(x.id) === String(wid));
      const docs = workerAttachmentsList(d.files || [], wid);
      if (!docs.length) return toast('Este trabalhador ainda não tem documentos anexados.');
      if (docs.length === 1) {
        return openAttachment('/attachments/' + encodeURIComponent(docs[0].id) + '/download', { api, toast });
      }
      const slug =
        String(w?.name || 'trabalhador')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'trabalhador';
      const b = await api('/attachments/bundle-ticket', {
        method: 'POST',
        json: { ids: docs.map((a) => a.id), name: `docs-${slug}` },
      });
      if (b?.ticket) {
        const a = document.createElement('a');
        a.href = `/api/attachments/bundle-download?ticket=${encodeURIComponent(b.ticket)}`;
        a.download = '';
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast(`A descarregar ${__pl(docs.length, 'documento', 'documentos')} em ZIP`);
      }
      return;
    }
    const waBtn = e.target.closest('[data-mb-wa-worker]');
    if (waBtn) {
      const wid = waBtn.dataset.mbWaWorker;
      const w = (d.workers || []).find((x) => String(x.id) === String(wid));
      const ft = (d.fair_team || []).find((x) => String(x.workerId) === String(wid)) || {};
      if (!w) return;
      const instrText =
        host.querySelector('#mbCustomInstructions')?.value?.trim() ?? f.missionInstructions ?? '';
      const msgParts = [
        buildWorkerItineraryText(
          {
            fair: f,
            worker: w,
            role: ft.role,
            badgeStatus: ft.badgeStatus,
            badgeRef: ft.badgeRef,
            exhibitorBadgeStatus: ft.exhibitorBadgeStatus,
            exhibitorBadgeRef: ft.exhibitorBadgeRef,
            travels: d.travel || [],
            stays: d.accommodation || [],
            vans: d.fair_transport_doc || [],
            workers: d.workers || [],
          },
          fmtDate,
        ),
      ];
      if (instrText) {
        msgParts.push(`\n📝 *INSTRUÇÕES:*\n${instrText}`);
      }
      const docs = workerAttachmentsList(d.files || [], wid);
      if (docs.length) {
        msgParts.push(`\n📎 *DOCUMENTOS ANEXOS (${docs.length}):*`);
        docs.forEach((a) => msgParts.push(`  • ${a.file_name}`));
      }
      const phoneDigits = String(w.phone || '').replace(/[^\d]/g, '');
      const base = phoneDigits
        ? `https://api.whatsapp.com/send?phone=${phoneDigits}&text=`
        : 'https://api.whatsapp.com/send?text=';
      window.open(base + encodeURIComponent(msgParts.join('\n')), '_blank');
    }
  });
}
