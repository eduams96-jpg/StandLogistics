import { normalizeSearch } from './search-index.js';
export function debounce(fn, delay = 140) {
  let timer = 0,
    lastArgs,
    lastThis;
  function wrapped(...args) {
    lastArgs = args;
    lastThis = this;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = 0;
      const a = lastArgs,
        t = lastThis;
      lastArgs = lastThis = null;
      fn.apply(t, a);
    }, delay);
  }
  wrapped.cancel = () => {
    clearTimeout(timer);
    timer = 0;
    lastArgs = lastThis = null;
  };
  wrapped.flush = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
    const a = lastArgs,
      t = lastThis;
    lastArgs = lastThis = null;
    fn.apply(t, a);
  };
  return wrapped;
}

export function searchResultPresentation(
  type,
  item,
  { fmtDate = (v) => v || '—', euro = (n) => String(n ?? 0) } = {},
) {
  const x = item || {};
  const title =
    {
      fair: x.name,
      project: x.projectName || x.name,
      worker: x.name,
      supplier: x.name,
      travel: `${x.type || 'Viagem'} · ${fmtDate(x.date)}`,
      cost: `${x.category || x.description || 'Custo'} · ${euro(x.amount)}`,
      invoice: `${x.number || 'Fatura'} · ${euro(x.amount)}`,
      rfq: x.service || 'Pedido',
      document: x.type || 'Documento',
      fair_transport_doc: `${{ cargo_damage_claim: 'Dano de Carga', freight_quote: 'Cotação de Frete' }[x.docType] || x.docType || 'Doc Transporte'} · ${x.ref || x.carrier || x.plate || '—'}`,
      fair_checklist: `Checklist: ${x.title || 'Item'}`,
      truck: `Camião: ${x.company || 'Viatura'}${x.plate ? ` (${x.plate})` : ''}`,
      accommodation: `Hotel: ${x.hotel || 'Alojamento'}`,
      note: `Nota: ${x.title || 'Sem título'}`,
    }[type] ||
    x.id ||
    'Resultado';
  const meta =
    {
      fair: [x.city, x.country, x.state].filter(Boolean).join(' · '),
      project: [x.client, x.hall, x.stand].filter(Boolean).join(' · '),
      worker: [x.role, x.company].filter(Boolean).join(' · '),
      supplier: (x.categories || []).join(' · '),
      travel: [x.company, x.ref].filter(Boolean).join(' · '),
      cost: [x.vendor, x.costStage].filter(Boolean).join(' · '),
      invoice: [x.status, fmtDate(x.date)].filter(Boolean).join(' · '),
      rfq: [x.status, fmtDate(x.dueDate)].filter(Boolean).join(' · '),
      document: [x.state, fmtDate(x.expiry)].filter(Boolean).join(' · '),
      fair_transport_doc: [x.plate, x.driver, x.validUntil ? fmtDate(x.validUntil) : '']
        .filter(Boolean)
        .join(' · '),
      fair_checklist: [x.stage, x.category, x.quantity].filter(Boolean).join(' · '),
      truck: [fmtDate(x.date), x.time, x.driver].filter(Boolean).join(' · '),
      accommodation: [[x.checkin, x.checkout].filter(Boolean).map(fmtDate).join(' → ')]
        .filter(Boolean)
        .join(' · '),
      note: String(x.content || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 90),
    }[type] || '';
  return { title, meta };
}

export function commandMatches(command, query = '') {
  const q = normalizeSearch(query);
  return (
    !q ||
    normalizeSearch(command?.terms || '').includes(q) ||
    normalizeSearch(command?.label || '').includes(q)
  );
}
