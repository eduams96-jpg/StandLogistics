import { uploadBinaryAttachment } from './attachment-upload.js';
import { openAttachment } from './form-ux.js';

const enc = encodeURIComponent;

function matchDocFiles(files, matcher) {
  return files.filter((a) => !a._matched && matcher(a)).map((a) => ((a._matched = true), a));
}

function attChipsHtml(list, esc) {
  if (!list.length) return '';
  return `<div class="wp-doc-files">${list
    .map(
      (a) =>
        `<span class="wp-doc-chip">📄 <span class="wp-doc-chip-name">${esc(a.file_name)}</span>` +
        `<button type="button" class="btn compact primary" data-wp-att-open="${esc(a.id)}">Abrir</button>` +
        `<button type="button" class="btn compact" data-wp-att-dl="${esc(a.id)}">Download</button>` +
        `<button type="button" class="btn compact danger" data-wp-att-del="${esc(a.id)}" title="Remover ficheiro">×</button></span>`,
    )
    .join('')}</div>`;
}

export function renderWorkerDocsSection({ w, docs = [], files = [], canEdit, esc, fmtDate, statusExpiry }) {
  const clonedFiles = files.map((f) => ({ ...f, _matched: false }));
  const cc = statusExpiry(w.ccExpiry, !!w.ccNumber);
  const pp =
    w.passportNumber || w.passportExpiry
      ? statusExpiry(w.passportExpiry, !!w.passportNumber)
      : { key: 'muted', label: 'Não registado' };

  const ccFiles = matchDocFiles(clonedFiles, (a) =>
    /cart[aã]o de cidad[aã]o|^cc$/i.test(String(a.category || '').trim()),
  );
  const ppFiles = matchDocFiles(clonedFiles, (a) =>
    /passaporte|passport/i.test(String(a.category || '').trim()),
  );
  const activeDocs = docs.filter((d) => !d.archived);
  const docRows = activeDocs.map((d) => {
    const matched = matchDocFiles(
      clonedFiles,
      (a) =>
        (a.entity_type === 'document' && String(a.entity_id) === String(d.id)) ||
        (d.type && String(a.category || '').toLowerCase() === String(d.type).toLowerCase()),
    );
    const st = d.expiry
      ? statusExpiry(d.expiry, true)
      : matched.length || d.file
        ? { key: 'ok', label: d.state || 'Completo' }
        : { key: 'soon', label: 'Sem ficheiro' };
    return { d, matched, st };
  });

  const otherFiles = clonedFiles.filter((a) => !a._matched);
  const hasExpired =
    cc.key === 'expired' || pp.key === 'expired' || docRows.some((r) => r.st.key === 'expired');
  const hasSoon = cc.key === 'soon' || pp.key === 'soon' || docRows.some((r) => r.st.key === 'soon');
  const hasOk = cc.key === 'ok' || pp.key === 'ok';
  const summaryTone = hasExpired || !hasOk ? 'bad' : hasSoon ? 'warn' : 'good';
  const summaryLabel = hasExpired
    ? 'Documento caducado'
    : !hasOk
      ? 'Identificação em falta'
      : hasSoon
        ? 'Validade a expirar'
        : 'Documentação em dia';

  const fixedRow = (title, numLabel, expiry, st, list, uploadKey) =>
    `<div class="wp-doc-row">
      <div class="wp-doc-main">
        <div class="wp-doc-title"><b>${esc(title)}</b><span class="wp-doc-num">${esc(numLabel || 'Sem n.º')}</span></div>
        <small>${expiry ? `Validade: ${fmtDate(expiry)}` : 'Sem data de validade'}${
          list.length ? '' : ' · Sem digitalização anexada'
        }</small>
        ${attChipsHtml(list, esc)}
      </div>
      <div class="wp-doc-side">
        <span class="wp-doc-badge ${esc(st.key)}">${esc(st.label)}</span>
        ${
          canEdit
            ? `<button type="button" class="btn compact" data-wp-doc-upload="${esc(uploadKey)}">📎 Anexar</button>` +
              `<button type="button" class="icon-btn" title="Editar identificação" data-wp-edit-id="1">✎</button>`
            : ''
        }
      </div>
    </div>`;

  const customRowsHtml = docRows
    .map(
      ({ d, matched, st }) => `<div class="wp-doc-row">
      <div class="wp-doc-main">
        <div class="wp-doc-title"><b>${esc(d.type || 'Documento')}</b>${
          d.file ? `<span class="wp-doc-num">${esc(d.file)}</span>` : ''
        }</div>
        <small>${d.expiry ? `Validade: ${fmtDate(d.expiry)}` : 'Sem validade aplicável'} · ${esc(d.state || 'Ativo')}</small>
        ${attChipsHtml(matched, esc)}
      </div>
      <div class="wp-doc-side">
        <span class="wp-doc-badge ${esc(st.key)}">${esc(st.label)}</span>
        ${
          canEdit
            ? `<button type="button" class="btn compact" data-wp-doc-upload="doc:${esc(d.id)}">📎 Anexar</button>` +
              `<button type="button" class="icon-btn" title="Editar documento" data-wp-doc-edit="${esc(d.id)}">✎</button>` +
              `<button type="button" class="icon-btn danger" title="Eliminar documento" data-wp-doc-del="${esc(d.id)}">×</button>`
            : ''
        }
      </div>
    </div>`,
    )
    .join('');

  const otherFilesHtml = otherFiles.length
    ? `<div class="wp-other-files"><div class="wp-other-head">📁 Outros ficheiros anexados (${otherFiles.length})</div>${otherFiles
        .map(
          (a) =>
            `<div class="file-item"><div><b>${esc(a.file_name)}</b><small>${esc(
              a.category || 'Geral',
            )} · ${(a.size / 1024).toFixed(1)} KB</small></div><div class="row-actions">` +
            `<button type="button" class="btn compact primary" data-wp-att-open="${esc(a.id)}">Abrir</button>` +
            `<button type="button" class="btn compact" data-profile-download="${esc(a.id)}">Download</button>` +
            (canEdit
              ? `<button type="button" class="btn compact danger" data-profile-del="${esc(a.id)}">Remover</button>`
              : '') +
            `</div></div>`,
        )
        .join('')}</div>`
    : '';

  return `<div class="card ux-stack-gap wp-docs-card" id="workerProfileDocsCard">
    <div class="card-head">
      <div>
        <h4>🪪 Identificação & Documentação</h4>
        <small>CC, Passaporte, certificados (A1, Cartão Europeu, Seguro, Carta) e comprovativos num só sítio.</small>
      </div>
      <div class="actions">
        <span class="tag ${summaryTone}">${summaryLabel}</span>
        ${
          canEdit
            ? `<button type="button" class="btn" id="workerAddFile">+ Ficheiro Geral</button>` +
              `<button type="button" class="btn primary" id="workerAddDocBtn">+ Documento</button>`
            : ''
        }
      </div>
    </div>
    <div class="wp-doc-list">
      ${fixedRow('Cartão de Cidadão (CC)', w.ccNumber, w.ccExpiry, cc, ccFiles, 'cc')}
      ${fixedRow('Passaporte', w.passportNumber, w.passportExpiry, pp, ppFiles, 'passport')}
      ${customRowsHtml}
    </div>
    ${otherFilesHtml}
  </div>`;
}

export function bindWorkerDocsActions({ w, docs = [], ctx, editWorker, refreshProfile }) {
  const { $, $$, api, modal, closeModal, toast, esc, downloadAuth, uploadEntityFile } = ctx;
  const wid = String(w.id);

  const uploadDirect = async (file, meta) => {
    if (ctx.uploadAttachment) return ctx.uploadAttachment(file, meta);
    const token = ctx.getToken?.() || localStorage.getItem('slLiteToken') || '';
    return uploadBinaryAttachment(file, meta, token ? { token } : {});
  };

  const openDocModal = (docId = '') => {
    const old = docId ? docs.find((x) => String(x.id) === String(docId)) || {} : {};
    modal(
      `<div class="modal-head"><div><h3>${docId ? 'Editar documento' : 'Novo documento'}</h3>` +
        `<small>${esc(w.name || 'Trabalhador')}</small></div>` +
        `<button type="button" class="btn" id="wpDocBackBtn">Voltar ao perfil</button></div>` +
        `<form id="wpDocForm" class="form">` +
        `<label class="full">Tipo de documento<input id="wpDocType" value="${esc(old.type || '')}" required ` +
        `placeholder="ex.: A1, Cartão Europeu, Seguro, Empilhador..."></label>` +
        `<label>Validade<input id="wpDocExpiry" type="date" value="${esc(old.expiry || '')}"></label>` +
        `<label>Estado<input id="wpDocState" value="${esc(old.state || 'Completo')}"></label>` +
        `<label class="full">Referência / N.º (opcional)<input id="wpDocRef" value="${esc(old.file || '')}"></label>` +
        `<label class="full">📎 Anexar Comprovativo (PDF, Imagem)<input id="wpDocFile" type="file" ` +
        `accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"></label>` +
        `<div class="modal-actions full"><button type="button" class="btn" id="wpDocCancelBtn">Cancelar</button>` +
        `<button class="btn primary">Guardar documento</button></div></form>`,
    );
    const back = () => {
      closeModal();
      refreshProfile();
    };
    $('#wpDocBackBtn').onclick = back;
    $('#wpDocCancelBtn').onclick = back;
    $('#wpDocForm').onsubmit = async (e) => {
      e.preventDefault();
      const upFile = $('#wpDocFile')?.files?.[0];
      if (upFile && upFile.size > 25 * 1024 * 1024) return toast('Máximo 25 MB');
      const data = {
        ...old,
        workerId: wid,
        type: $('#wpDocType').value.trim(),
        expiry: $('#wpDocExpiry').value,
        state: $('#wpDocState').value.trim() || 'Completo',
        file: $('#wpDocRef').value.trim() || (upFile ? upFile.name : old.file || ''),
      };
      const res = docId
        ? await api('/records/document/' + enc(docId), { method: 'PATCH', json: data })
        : await api('/records/document', { method: 'POST', json: data });
      const saved = res?.item || data;
      if (upFile) {
        await uploadDirect(upFile, {
          entityType: 'document',
          entityId: saved.id || docId,
          workerId: wid,
          category: data.type || 'Documento',
        });
      }
      closeModal();
      toast(upFile ? 'Documento e comprovativo guardados' : 'Documento guardado');
      refreshProfile();
    };
  };

  if ($('#workerAddDocBtn')) $('#workerAddDocBtn').onclick = () => openDocModal('');
  if ($('#workerAddFile')) {
    $('#workerAddFile').onclick = () => {
      closeModal();
      uploadEntityFile('worker', wid, { workerId: wid });
    };
  }
  $$('[data-wp-edit-id]').forEach((b) => {
    b.onclick = () => {
      closeModal();
      editWorker(wid);
    };
  });
  $$('[data-wp-doc-edit]').forEach((b) => {
    b.onclick = () => openDocModal(b.dataset.wpDocEdit);
  });
  $$('[data-wp-doc-del]').forEach((b) => {
    b.onclick = async () => {
      if (!confirm('Eliminar este documento do perfil?')) return;
      await api('/records/document/' + enc(b.dataset.wpDocDel), { method: 'DELETE' });
      toast('Documento eliminado');
      refreshProfile();
    };
  });
  $$('[data-wp-doc-upload]').forEach((b) => {
    b.onclick = () => {
      const target = b.dataset.wpDocUpload || '';
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx';
      inp.onchange = async () => {
        const file = inp.files?.[0];
        if (!file) return;
        if (file.size > 25 * 1024 * 1024) return toast('Máximo 25 MB');
        try {
          if (target.startsWith('doc:')) {
            const docId = target.slice(4);
            const cur = docs.find((x) => String(x.id) === String(docId));
            await uploadDirect(file, {
              entityType: 'document',
              entityId: docId,
              workerId: wid,
              category: cur?.type || 'Documento',
            });
            if (cur && !cur.file) {
              await api('/records/document/' + enc(docId), {
                method: 'PATCH',
                json: { ...cur, file: file.name },
              });
            }
          } else {
            const category = target === 'cc' ? 'Cartão de Cidadão' : 'Passaporte';
            await uploadDirect(file, {
              entityType: 'worker',
              entityId: wid,
              workerId: wid,
              category,
            });
          }
          toast('Comprovativo anexado');
          refreshProfile();
        } catch {
          toast('Não foi possível anexar o ficheiro');
        }
      };
      inp.click();
    };
  });
  $$('[data-wp-att-open]').forEach((b) => {
    b.onclick = () => {
      const path = `/attachments/${enc(b.dataset.wpAttOpen)}/download`;
      return ctx.openAuth ? ctx.openAuth(path) : openAttachment(path, { api, toast });
    };
  });
  $$('[data-wp-att-dl]').forEach((b) => {
    b.onclick = () => downloadAuth(`/attachments/${enc(b.dataset.wpAttDl)}/download`);
  });
  $$('[data-wp-att-del]').forEach((b) => {
    b.onclick = async () => {
      if (!confirm('Remover este ficheiro anexado?')) return;
      await api('/attachments/' + enc(b.dataset.wpAttDel), { method: 'DELETE' });
      toast('Ficheiro removido');
      refreshProfile();
    };
  });
}
