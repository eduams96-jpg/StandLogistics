import { esc } from './core-ui.js';
import { asksDocKind, docKindFieldsHtml, docKindPeople } from './doc-kind-fields.js';

const CATEGORY_SELECT =
  `<label class="full">Categoria<select id="efCat">` +
  `<option value="Documento">Documento</option><option value="Planta">Planta</option>` +
  `<option value="Proposta / Orçamento">Proposta / Orçamento</option>` +
  `<option value="Credencial / Acesso">Credencial / Acesso</option>` +
  `<option value="Reserva / Viagem">Reserva / Viagem</option><option value="Alojamento">Alojamento</option>` +
  `<option value="Contrato">Contrato</option><option value="Fatura / Comprovativo">Fatura / Comprovativo</option>` +
  `<option value="Outro">Outro</option></select></label>`;

// Voo, hotel ou feira: as pessoas que se podem escolher em «Pessoa».
async function packPeople(entityType, entityId) {
  try {
    // Import dinâmico: o módulo é carregado à preguiça e não deve puxar o estado da app ao ser importado.
    const { api, records } = await import('./app/data-access.js');
    const workers = (await records('worker')) || [];
    if (entityType === 'fair')
      return docKindPeople('fair', { team: await records('fair_team', { fairId: entityId }), workers });
    const record = (await api(`/records/${entityType}/${encodeURIComponent(entityId)}`))?.item || {};
    return docKindPeople(entityType, { record, workers });
  } catch {
    return [];
  }
}

export async function uploadEntityFileImpl(ctx, entityType, entityId, extra = {}) {
  const { $, modal, closeModal, toast, uploadAttachment, getCurrent, refreshers, openFairDetail } = ctx;
  const packKind = asksDocKind(entityType);
  const fields = packKind
    ? docKindFieldsHtml(esc, {
        entityType,
        people: await packPeople(entityType, entityId),
        kindId: 'efCat',
        workerId: 'efWorker',
      })
    : CATEGORY_SELECT;
  modal(
    `<div class="modal-head"><div><h3>Adicionar ficheiro</h3><small>Guardado localmente.</small></div>` +
      `<button class="btn" data-close>Fechar</button></div>` +
      `<form id="entityUpload" class="form"><label class="full">Ficheiro` +
      `<input id="efFile" type="file" required><small>Máximo 25 MB · upload por streaming, sem Base64.</small></label>` +
      fields +
      `<div class="entity-upload-note full"><b>Como funciona</b><span>Seleciona o ficheiro e ${
        packKind ? 'o tipo' : 'a categoria'
      }.</span></div>` +
      `<div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button>` +
      `<button class="btn primary">Guardar ficheiro</button></div></form>`,
  );
  $('#entityUpload').onsubmit = async (e) => {
    e.preventDefault();
    const f = $('#efFile').files[0];
    if (!f) return;
    if (f.size > 25 * 1024 * 1024) return toast('Máximo 25 MB');
    const worker = packKind ? $('#efWorker')?.value || '' : '';
    await uploadAttachment(f, {
      entityType,
      entityId,
      category: $('#efCat').value,
      ...extra,
      ...(worker ? { workerId: worker } : {}),
    });
    closeModal();
    toast('Ficheiro guardado');
    const cur = getCurrent();
    if (refreshers[cur]) refreshers[cur]();
    else if (cur === 'fairs' && entityType === 'fair') openFairDetail(entityId);
  };
}

export async function uploadDroppedFilesImpl(ctx, files, entityType, entityId, extra = {}) {
  const { toast, uploadAttachment, pl } = ctx;
  const arr = [...files].filter(Boolean);
  let done = 0;
  for (const f of arr) {
    if (f.size > 25 * 1024 * 1024) {
      toast(`${f.name}: máximo 25 MB`);
      continue;
    }
    await uploadAttachment(f, { entityType, entityId, category: 'Documento da Feira', ...extra });
    done++;
  }
  if (done) toast(`${pl(done, 'ficheiro guardado', 'ficheiros guardados')}`);
  return done;
}

export function bindFairDropzoneImpl(ctx, fid) {
  const { $, openFairDetail } = ctx;
  const dz = $('#fairDropzone');
  if (!dz) return;
  for (const ev of ['dragenter', 'dragover'])
    dz.addEventListener(ev, (e) => {
      e.preventDefault();
      dz.classList.add('drag');
    });
  for (const ev of ['dragleave', 'drop'])
    dz.addEventListener(ev, (e) => {
      e.preventDefault();
      dz.classList.remove('drag');
    });
  dz.addEventListener('drop', async (e) => {
    const n = await uploadDroppedFilesImpl(ctx, e.dataTransfer.files, 'fair', fid, { fairId: fid });
    if (n) openFairDetail(fid);
  });
  dz.onclick = () => $('#fairAddFile')?.click();
}
