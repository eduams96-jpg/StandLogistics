// Apuramento de Custos na ficha: abrir/fechar as linhas de cada rubrica ("Ver todas as linhas" abre/fecha
// todas), o fornecedor de uma linha e as faturas ("+ Fatura" / editar, em money/invoice-form.js). As rubricas
// abertas ficam em sessionStorage por feira, para sobreviverem ao redesenho da ficha depois de gravar.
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

// `ctx`: supplierProfile e o que openInvoiceForm usa (api, modal, closeModal, toast, esc, euro, selectOptions);
// `d`: os dados da ficha (custos, feira, fornecedores); `reopen(fairId)` redesenha a ficha depois de gravar.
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
  // O formulário trata os erros de ler/gravar; aqui só o que falhar antes (ex.: carregar o módulo).
  const invoice = (id, costId) =>
    openForm(id, costId).catch(() => ctx.toast?.('Não foi possível abrir a fatura.'));
  show(sec, open);
  sec.addEventListener('click', (e) => {
    const sel =
      '[data-money-toggle],[data-fin-supplier],[data-money-invoice],[data-money-invoice-new],#fairFinanceDetail';
    const t = e.target.closest(sel);
    if (!t || !sec.contains(t)) return;
    if (t.id === 'fairFinanceDetail') {
      // Saltos programáticos (jumpClick: o "→" de O que falta, o atalho da barra de fases) só abrem.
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
