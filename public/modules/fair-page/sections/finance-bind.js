// Apuramento de Custos na ficha: abrir/fechar as linhas de cada rubrica ("Ver todas as linhas" abre/fecha
// todas), o fornecedor de uma linha e as faturas ("+ Fatura" / editar), mais gestão global de rubricas.
import { activeRubrics, saveCustomRubrics, resetCustomRubrics, OTHER } from '../../money/rubrics.js';

const key = (fairId) => `slMoneyOpen:${fairId}`;

export function openRubrics(fairId) {
  try {
    const list = JSON.parse(sessionStorage.getItem(key(fairId)) || '[]');
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
}

function saveOpen(fairId, list) {
  try {
    sessionStorage.setItem(key(fairId), JSON.stringify(list));
  } catch {}
}

function show(sec, open) {
  for (const b of sec.querySelectorAll('[data-money-toggle]')) {
    const on = open.includes(b.dataset.moneyToggle);
    b.setAttribute('aria-expanded', String(on));
    b.closest('.money-rubric')?.classList.toggle('open', on);
  }
  for (const box of sec.querySelectorAll('[data-money-lines]'))
    box.hidden = !open.includes(box.dataset.moneyLines);
}

function openRubricsManagerModal(ctx, onSaved) {
  const { $, $$, esc, modal, closeModal, toast } = ctx;
  let list = activeRubrics().map((r) => ({ ...r }));

  const render = () => {
    modal(
      `<div class="modal-head"><div><h3>⚙ Gerir Rubricas de Orçamento</h3>` +
        `<small>Configuração global para todas as feiras</small></div>` +
        `<button class="btn" data-close>Fechar</button></div>` +
        `<div class="rubrics-mgr-note">As rubricas definidas aqui aplicam-se a todas as feiras. ` +
        `Custos já lançados numa rubrica removida passam automaticamente para "${esc(OTHER)}".</div>` +
        `<div class="rubrics-mgr-list" id="rmList">${list
          .map(
            (r, idx) =>
              `<div class="rubrics-mgr-row" data-rm-idx="${idx}">` +
              `<input type="text" class="rm-label" value="${esc(r.label)}" placeholder="Nome da rubrica...">` +
              `<button type="button" class="icon-btn danger rm-del" data-rm-del="${idx}" title="Remover rubrica">×</button>` +
              `</div>`,
          )
          .join('')}</div>` +
        `<div class="rubrics-mgr-foot">` +
        `<div class="rubrics-mgr-foot-left">` +
        `<button type="button" class="btn" id="rmAddBtn">+ Adicionar rubrica</button>` +
        `<button type="button" class="btn" id="rmResetBtn">Repor padrão (8)</button></div>` +
        `<div class="ux-btn-row">` +
        `<button type="button" class="btn" data-close>Cancelar</button>` +
        `<button type="button" class="btn primary" id="rmSaveBtn">Guardar rubricas</button></div></div>`,
    );

    const readInputs = () =>
      [...$$('#rmList .rubrics-mgr-row')].map((row, i) => ({
        id: list[i]?.id || `custom_${i + 1}`,
        label: row.querySelector('.rm-label')?.value?.trim() || '',
        short: list[i]?.short,
        hint: list[i]?.hint,
      }));

    if ($('#rmAddBtn')) {
      $('#rmAddBtn').onclick = () => {
        list = [...readInputs(), { id: `custom_${Date.now()}`, label: '' }];
        render();
        const inputs = [...$$('#rmList .rm-label')];
        inputs[inputs.length - 1]?.focus();
      };
    }
    $$('[data-rm-del]').forEach((btn) => {
      btn.onclick = () => {
        const cur = readInputs();
        if (cur.length <= 1) return toast('Mantém pelo menos 1 rubrica ativa.');
        cur.splice(Number(btn.dataset.rmDel), 1);
        list = cur;
        render();
      };
    });
    if ($('#rmResetBtn')) {
      $('#rmResetBtn').onclick = () => {
        if (!confirm('Repor as 8 rubricas padrão?')) return;
        list = resetCustomRubrics().map((r) => ({ ...r }));
        const box = $('#modalContainer');
        if (box) delete box.dataset.dirty;
        toast('Rubricas padrão repostas em todas as feiras');
        closeModal();
        onSaved?.();
      };
    }
    if ($('#rmSaveBtn')) {
      $('#rmSaveBtn').onclick = () => {
        const clean = readInputs().filter((r) => r.label);
        if (!clean.length) return toast('Indica pelo menos 1 rubrica.');
        saveCustomRubrics(clean);
        const box = $('#modalContainer');
        if (box) delete box.dataset.dirty;
        toast('Rubricas atualizadas para todas as feiras');
        closeModal();
        onSaved?.();
      };
    }
  };

  render();
}

export function bindMoneySection(fairId, ctx = {}, d = {}, reopen) {
  const sec = document.getElementById('fairSecFinance');
  if (!sec) return;
  const rubrics = [...sec.querySelectorAll('[data-money-toggle]')].map((b) => b.dataset.moneyToggle);
  let open = openRubrics(fairId);
  const set = (list) => {
    open = list;
    saveOpen(fairId, open);
    show(sec, open);
  };
  const openForm = async (id, costId) => {
    const { openInvoiceForm } = await import('../../money/invoice-form.js');
    const cost = (d.cost || []).find((c) => String(c.id) === String(costId));
    const prefill = cost
      ? { costId: cost.id, fairId, supplierId: cost.supplierId || '', amount: cost.amount }
      : { fairId };
    await openInvoiceForm({
      id,
      prefill,
      costs: d.cost || [],
      fairs: d.fair ? [d.fair] : [],
      suppliers: d.suppliers || [],
      ctx,
      onSaved: () => reopen?.(fairId),
    });
  };
  const invoice = (id, costId) =>
    openForm(id, costId).catch(() => ctx.toast?.('Não foi possível abrir a fatura.'));
  show(sec, open);
  sec.addEventListener('click', (e) => {
    const sel =
      '[data-money-toggle],[data-fin-supplier],[data-money-invoice],[data-money-invoice-new],#fairFinanceDetail,#fairManageRubricsBtn';
    const t = e.target.closest(sel);
    if (!t || !sec.contains(t)) return;
    if (t.id === 'fairManageRubricsBtn') {
      return openRubricsManagerModal(ctx, () => reopen?.(fairId));
    }
    if (t.id === 'fairFinanceDetail') {
      const allOpen = !t.dataset.jump && rubrics.every((r) => open.includes(r));
      return set(allOpen ? [] : [...new Set([...open, ...rubrics])]);
    }
    if (t.dataset.finSupplier) return ctx.supplierProfile?.(t.dataset.finSupplier);
    if (t.dataset.moneyInvoice) return invoice(t.dataset.moneyInvoice, '');
    if (t.dataset.moneyInvoiceNew) return invoice('', t.dataset.moneyInvoiceNew);
    const r = t.dataset.moneyToggle;
    set(open.includes(r) ? open.filter((x) => x !== r) : [...open, r]);
  });
}
