// Controlador multi-viaturas para Rent-a-car dentro do Quadro Único de Deslocações
// Mantém IDs #rtCarCo..#rtCarCost na 1.ª viatura para compatibilidade e permite adicionar N carros com adjudicação individual.

export function buildCarDraftController({ host, esc }) {
  let cars = [];
  const nextKey = () => `car_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const emptyCar = () => ({
    key: nextKey(),
    id: '',
    company: '',
    vanType: '',
    pickupDate: '',
    pickupTime: '',
    pickupLocation: '',
    returnDate: '',
    returnTime: '',
    returnLocation: '',
    ref: '',
    cost: '',
    adjudicated: false,
    locAuto: true,
    touchedDates: new Set(),
  });

  if (!cars.length) cars.push(emptyCar());

  const idAttr = (idx, idName) => (idx === 0 ? ` id="${idName}"` : '');

  const render = () => {
    if (!host) return;
    host.innerHTML = cars
      .map((c, idx) => {
        const rmBtn =
          cars.length > 1
            ? `<button type="button" class="icon-btn danger" data-rtc-del="${esc(c.key)}" ` +
              `title="Remover viatura">×</button>`
            : '';
        return (
          `<div class="rtc-card ${c.adjudicated ? 'is-adj' : ''}" data-rtc-key="${esc(c.key)}">` +
          `<div class="rtc-head"><b>Viatura ${idx + 1}</b>` +
          `<div class="rtc-head-actions"><label class="rtc-adj-lbl">` +
          `<input type="checkbox" data-rtc-adj ${c.adjudicated ? 'checked' : ''}> ✓ Adjudicado</label>` +
          `${rmBtn}</div></div>` +
          `<div class="rtc-grid">` +
          `<label>Empresa<input${idAttr(idx, 'rtCarCo')} data-rtc-field="company" ` +
          `value="${esc(c.company)}" placeholder="Europcar, Sixt…"></label>` +
          `<label>Viatura / categoria<input${idAttr(idx, 'rtCarType')} data-rtc-field="vanType" ` +
          `value="${esc(c.vanType)}" placeholder="Carrinha 9 lugares"></label>` +
          `<label>Data Levantamento<input${idAttr(idx, 'rtCarPickDate')} type="date" ` +
          `data-rtc-field="pickupDate" value="${esc(c.pickupDate)}"></label>` +
          `<label>Hora Levantamento<input${idAttr(idx, 'rtCarPickTime')} type="time" ` +
          `data-rtc-field="pickupTime" value="${esc(c.pickupTime)}"></label>` +
          `<label>Local Levantamento<input${idAttr(idx, 'rtCarPickLoc')} data-rtc-field="pickupLocation" ` +
          `data-auto="${c.locAuto ? '1' : '0'}" value="${esc(c.pickupLocation)}" placeholder="Aeroporto CDG"></label>` +
          `<label>Data Entrega<input${idAttr(idx, 'rtCarRetDate')} type="date" ` +
          `data-rtc-field="returnDate" value="${esc(c.returnDate)}"></label>` +
          `<label>Hora Entrega<input${idAttr(idx, 'rtCarRetTime')} type="time" ` +
          `data-rtc-field="returnTime" value="${esc(c.returnTime)}"></label>` +
          `<label>Local Entrega<input${idAttr(idx, 'rtCarRetLoc')} data-rtc-field="returnLocation" ` +
          `data-auto="${c.locAuto ? '1' : '0'}" value="${esc(c.returnLocation)}" placeholder="Aeroporto CDG"></label>` +
          `<label>Referência<input${idAttr(idx, 'rtCarRef')} data-rtc-field="ref" value="${esc(c.ref)}"></label>` +
          `<label>Valor (€)<input${idAttr(idx, 'rtCarCost')} type="number" step="0.01" min="0" ` +
          `data-rtc-field="cost" value="${esc(c.cost)}" placeholder="0.00"></label>` +
          `</div></div>`
        );
      })
      .join('');
  };

  host?.addEventListener('input', (e) => {
    const el = e.target;
    const card = el.closest('[data-rtc-key]');
    if (!card) return;
    const car = cars.find((x) => x.key === card.dataset.rtcKey);
    if (!car) return;
    const f = el.dataset.rtcField;
    if (!f) return;
    car[f] = el.value;
    if (['pickupDate', 'returnDate', 'pickupTime', 'returnTime'].includes(f)) car.touchedDates.add(f);
    if (f === 'pickupLocation' || f === 'returnLocation') {
      car.locAuto = false;
      el.dataset.auto = '0';
    }
  });

  host?.addEventListener('change', (e) => {
    const el = e.target;
    const card = el.closest('[data-rtc-key]');
    if (!card) return;
    const car = cars.find((x) => x.key === card.dataset.rtcKey);
    if (!car) return;
    if (el.matches('[data-rtc-adj]')) {
      car.adjudicated = el.checked;
      card.classList.toggle('is-adj', car.adjudicated);
    }
  });

  host?.addEventListener('click', (e) => {
    const del = e.target.closest('[data-rtc-del]');
    if (!del) return;
    if (cars.length <= 1) return;
    cars = cars.filter((x) => x.key !== del.dataset.rtcDel);
    render();
  });

  const addCar = (defaults = {}) => {
    const c = emptyCar();
    c.pickupDate = defaults.checkin || '';
    c.returnDate = defaults.checkout || '';
    c.pickupTime = defaults.outTime || '';
    c.returnTime = defaults.retTime || '';
    c.pickupLocation = defaults.dest || '';
    c.returnLocation = defaults.dest || '';
    cars.push(c);
    render();
  };

  const loadFromCars = (activeCars = []) => {
    const list = (activeCars || [])
      .filter((x) => !x.archived)
      .sort(
        (a, b) =>
          Number(a.sortOrder ?? 1e9) - Number(b.sortOrder ?? 1e9) ||
          String(a.createdAt || '').localeCompare(String(b.createdAt || '')),
      );
    if (!list.length) {
      cars = [emptyCar()];
      render();
      return false;
    }
    cars = list.map((v) => ({
      key: nextKey(),
      id: v.id || '',
      company: v.rentalCompany || '',
      vanType: v.vanType || '',
      pickupDate: v.pickupDate || '',
      pickupTime: v.pickupTime || '',
      pickupLocation: v.pickupLocation || '',
      returnDate: v.returnDate || '',
      returnTime: v.returnTime || '',
      returnLocation: v.returnLocation || '',
      ref: v.rentalRef || '',
      cost: Number(v.rentalCost) > 0 ? Number(v.rentalCost).toFixed(2) : '',
      adjudicated: v.status === 'Adjudicado',
      locAuto: !v.pickupLocation && !v.returnLocation,
      touchedDates: new Set(
        ['pickupDate', 'pickupTime', 'returnDate', 'returnTime'].filter((k) => Boolean(v[k])),
      ),
    }));
    render();
    return true;
  };

  const syncDatesFromFlights = ({ checkin = '', checkout = '', outTime = '', retTime = '', dest = '' }) => {
    cars.forEach((c, idx) => {
      const card = host?.querySelector(`[data-rtc-key="${CSS.escape(c.key)}"]`);
      const map = [
        ['pickupDate', checkin],
        ['returnDate', checkout],
        ['pickupTime', outTime],
        ['returnTime', retTime],
      ];
      for (const [f, val] of map) {
        if (!c.touchedDates.has(f) && val !== undefined) {
          c[f] = val;
          const inp = card?.querySelector(`[data-rtc-field="${f}"]`);
          if (inp) inp.value = val;
        }
      }
      if (dest && (c.locAuto || idx === 0)) {
        for (const f of ['pickupLocation', 'returnLocation']) {
          const inp = card?.querySelector(`[data-rtc-field="${f}"]`);
          if (!c[f] || c.locAuto || inp?.dataset.auto === '1') {
            c[f] = dest;
            c.locAuto = true;
            if (inp) {
              inp.value = dest;
              inp.dataset.auto = '1';
            }
          }
        }
      }
    });
  };

  const readCars = () =>
    cars
      .map((c) => ({
        id: c.id || '',
        company: String(c.company || '').trim(),
        vanType: String(c.vanType || '').trim(),
        pickupDate: c.pickupDate || '',
        pickupTime: c.pickupTime || '',
        pickupLocation: String(c.pickupLocation || '').trim(),
        returnDate: c.returnDate || '',
        returnTime: c.returnTime || '',
        returnLocation: String(c.returnLocation || '').trim(),
        ref: String(c.ref || '').trim(),
        cost: Number(c.cost || 0),
        adjudicated: Boolean(c.adjudicated),
      }))
      .filter((c) => c.id || c.company || c.vanType || c.cost > 0);

  render();
  return { addCar, loadFromCars, syncDatesFromFlights, readCars };
}
