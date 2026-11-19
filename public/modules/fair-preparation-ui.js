import { guardFormSave } from './form-save.js';
import { PREPARATION_CRITERIA } from './fair-preparation.js';
export function createPreparationEditor({ $, $$, api, modal, esc, closeModal, toast, openFairDetail }) {
  async function editPreparationCriteria(fid) {
    const fair = (await api('/records/fair/' + encodeURIComponent(fid))).item;
    modal(
      `<div class="modal-head"><h3>Critérios de preparação</h3><button class="btn" data-close>Fechar</button>
        </div><form id="preparationCriteriaForm" class="form"><p
        class="full">Marca apenas o que esta operação não exige. Critérios com registos associados continuam a contar.</p>${PREPARATION_CRITERIA.map(
          (c) => `<label>${esc(c.label)}<select
        data-preparation-key="${c.key}"><option value="yes"
        ${fair.preparationApplicability?.[c.key] !== false ? 'selected' : ''}>Aplicável</option><option
        value="no"
        ${fair.preparationApplicability?.[c.key] === false ? 'selected' : ''}>Não aplicável</option></select>
        </label>`,
        ).join('')}<div class="modal-actions full"><button type="button" class="btn"
        data-close>Cancelar</button><button class="btn primary">Guardar critérios</button></div></form>`,
    );
    $('#preparationCriteriaForm').onsubmit = async (e) => {
      e.preventDefault();
      const preparationApplicability = { ...fair.preparationApplicability };
      $$('[data-preparation-key]').forEach(
        (el) => (preparationApplicability[el.dataset.preparationKey] = el.value === 'yes'),
      );
      await api('/records/fair/' + encodeURIComponent(fid), {
        method: 'PATCH',
        json: { preparationApplicability },
      });
      closeModal();
      toast('Critérios de preparação guardados');
      openFairDetail(fid);
    };
    guardFormSave($('#preparationCriteriaForm'), toast);
  }

  return { editPreparationCriteria };
}
