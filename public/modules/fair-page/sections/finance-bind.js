// Apuramento de Custos na ficha: abrir/fechar as linhas de cada rubrica ("Ver todas as linhas" abre/fecha
// todas) e o fornecedor de uma linha. As rubricas abertas ficam em sessionStorage por feira, para
// sobreviverem ao redesenho da ficha depois de gravar.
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

export function bindMoneySection(fairId, { supplierProfile } = {}) {
  const sec = document.getElementById('fairSecFinance');
  if (!sec) return;
  const rubrics = [...sec.querySelectorAll('[data-money-toggle]')].map((b) => b.dataset.moneyToggle);
  let open = openRubrics(fairId);
  const set = (list) => {
    open = list;
    saveOpen(fairId, open);
    show(sec, open);
  };
  show(sec, open);
  sec.addEventListener('click', (e) => {
    const t = e.target.closest('[data-money-toggle],[data-fin-supplier],#fairFinanceDetail');
    if (!t || !sec.contains(t)) return;
    if (t.id === 'fairFinanceDetail') {
      const allOpen = rubrics.every((r) => open.includes(r));
      return set(allOpen ? [] : [...new Set([...open, ...rubrics])]);
    }
    if (t.dataset.finSupplier) return supplierProfile?.(t.dataset.finSupplier);
    const r = t.dataset.moneyToggle;
    set(open.includes(r) ? open.filter((x) => x !== r) : [...open, r]);
  });
}
