// Catálogo persistente País → Cidade → Recinto + Morada (sincronizado com Editar Feira e Definições).
import { DEFAULT_VENUES, DEFAULTS } from './fair-form-helpers.js';

const norm = (s = '') =>
  String(s || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export const venueKey = (venue = '') => norm(venue);

export async function loadVenueCatalog(api, fairs = [], preloadedSaved = undefined) {
  let saved = [];
  if (Array.isArray(preloadedSaved)) {
    saved = preloadedSaved.filter((x) => !x.archived);
  } else {
    try {
      saved = ((await api('/records/venue_catalog?archived=all'))?.items || []).filter((x) => !x.archived);
    } catch {
      saved = [];
    }
  }
  const byKey = new Map();
  for (const v of DEFAULT_VENUES) {
    const k = venueKey(v.venue);
    if (!k) continue;
    byKey.set(k, {
      id: '',
      venue: v.venue,
      city: v.city || '',
      country: v.country || '',
      address: v.address || '',
      source: 'default',
      hidden: false,
    });
  }
  for (const f of fairs || []) {
    if (f.archived || !String(f.venue || '').trim()) continue;
    const k = venueKey(f.venue);
    if (!byKey.has(k)) {
      byKey.set(k, {
        id: '',
        venue: String(f.venue).trim(),
        city: String(f.city || '').trim(),
        country: String(f.country || '').trim(),
        address: String(f.address || '').trim(),
        source: 'fair',
        hidden: false,
      });
    } else {
      const cur = byKey.get(k);
      if (!cur.address && f.address) cur.address = String(f.address).trim();
      if (!cur.city && f.city) cur.city = String(f.city).trim();
      if (!cur.country && f.country) cur.country = String(f.country).trim();
    }
  }
  for (const s of saved) {
    const k = venueKey(s.venueKey || s.venue);
    if (!k) continue;
    if (s.hidden) {
      byKey.delete(k);
      continue;
    }
    byKey.set(k, {
      id: s.id,
      venue: String(s.venue || '').trim(),
      city: String(s.city || '').trim(),
      country: String(s.country || '').trim(),
      address: String(s.address || '').trim(),
      source: 'custom',
      hidden: false,
    });
  }

  const entries = [...byKey.values()]
    .filter((x) => !x.hidden && x.venue)
    .sort((a, b) => a.venue.localeCompare(b.venue, 'pt'));

  const sortUniq = (list) => {
    const seen = new Map();
    for (const v of list) {
      const clean = String(v || '').trim();
      if (!clean) continue;
      const k = norm(clean);
      if (!seen.has(k)) seen.set(k, clean);
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b, 'pt'));
  };

  const countries = () => sortUniq([...DEFAULTS.countries, ...entries.map((e) => e.country)]);

  const citiesFor = (country = '') => {
    const nc = norm(country);
    if (!nc) return sortUniq([...DEFAULTS.cities, ...entries.map((e) => e.city)]);
    const fromEntries = entries.filter((e) => norm(e.country) === nc).map((e) => e.city);
    return sortUniq(fromEntries);
  };

  const venuesFor = (country = '', city = '') => {
    const nc = norm(country);
    const nci = norm(city);
    let list = entries;
    if (nc) list = list.filter((e) => !e.country || norm(e.country) === nc);
    if (nci) list = list.filter((e) => !e.city || norm(e.city) === nci);
    return sortUniq(list.map((e) => e.venue));
  };

  const findVenue = (venue = '', city = '', country = '') => {
    const nv = norm(venue);
    if (!nv) return null;
    const nc = norm(country);
    const nci = norm(city);
    return (
      entries.find(
        (e) =>
          norm(e.venue) === nv &&
          (!nc || !e.country || norm(e.country) === nc) &&
          (!nci || !e.city || norm(e.city) === nci),
      ) ||
      entries.find((e) => norm(e.venue) === nv) ||
      null
    );
  };

  return { entries, countries, citiesFor, venuesFor, findVenue };
}

export async function upsertVenueCatalogEntry(
  api,
  { country = '', city = '', venue = '', address = '' },
  existing = [],
) {
  const v = String(venue || '').trim();
  const c = String(city || '').trim();
  const co = String(country || '').trim();
  const addr = String(address || '').trim();
  if (!v) return null;
  const k = venueKey(v);
  const cur = (existing || []).find((x) => venueKey(x.venue) === k);
  if (cur && cur.venue === v && cur.city === c && cur.country === co && cur.address === addr && cur.id) {
    return cur;
  }
  const payload = { venueKey: k, venue: v, city: c, country: co, address: addr, hidden: false };
  if (cur?.id) {
    return (
      await api('/records/venue_catalog/' + encodeURIComponent(cur.id), { method: 'PATCH', json: payload })
    )?.item;
  }
  return (await api('/records/venue_catalog', { method: 'POST', json: payload }))?.item;
}

export function renderVenueCatalogCardHtml(entries = [], { esc, canEdit = true } = {}) {
  const addBtn = canEdit
    ? `<button type="button" class="btn primary compact" id="venueAddBtn">+ Novo recinto</button>`
    : '';
  // Agrupado por país (país → cidade → recinto), com o número de recintos de cada país.
  const sorted = [...entries].sort(
    (a, b) =>
      String(a.country || '').localeCompare(String(b.country || ''), 'pt') ||
      String(a.city || '').localeCompare(String(b.city || ''), 'pt') ||
      String(a.venue || '').localeCompare(String(b.venue || ''), 'pt'),
  );
  const cols = canEdit ? 4 : 3;
  let lastCountry = null;
  const rows = sorted.length
    ? sorted
        .map((v) => {
          const country = v.country || 'Sem país';
          let head = '';
          if (country !== lastCountry) {
            lastCountry = country;
            const n = sorted.filter((x) => (x.country || 'Sem país') === country).length;
            head =
              `<tr class="venue-country-row" data-venue-country="${esc(country)}"><td colspan="${cols}">` +
              `🌍 <b>${esc(country)}</b> <small>${n} ${n === 1 ? 'recinto' : 'recintos'}</small></td></tr>`;
          }
          return (
            head +
            `<tr data-venue-row="${esc(venueKey(v.venue))}" data-venue-of="${esc(country)}">` +
            `<td class="venue-city-cell">${esc(v.city || '—')}</td>` +
            `<td><b>${esc(v.venue)}</b></td>` +
            `<td class="venue-addr-cell">${esc(v.address || '—')}</td>` +
            (canEdit
              ? `<td><div class="row-actions">` +
                `<button type="button" class="icon-btn" data-venue-edit="${esc(venueKey(v.venue))}" title="Editar recinto" aria-label="Editar ${esc(v.venue)}">✎</button>` +
                `<button type="button" class="icon-btn danger" data-venue-del="${esc(venueKey(v.venue))}" title="Remover recinto" aria-label="Remover ${esc(v.venue)}">×</button>` +
                `</div></td>`
              : '') +
            `</tr>`
          );
        })
        .join('')
    : `<tr><td colspan="${cols}" class="empty">Sem recintos registados.</td></tr>`;

  return (
    `<section class="card settings-span2" id="settingsVenuesCard">` +
    `<div class="card-head"><div><h4>📍 Catálogo de Países, Cidades &amp; Recintos</h4>` +
    `<small>Usado nos filtros em cascata (País → Cidade → Recinto) e autopreenchimento de morada ao criar ou editar Feiras.</small></div>` +
    `<div class="actions"><input id="venueCatalogQ" type="search" placeholder="Filtrar país, cidade ou recinto…" aria-label="Filtrar catálogo de recintos">${addBtn}</div></div>` +
    `<div class="venue-table-wrap"><table class="table venue-table"><thead><tr>` +
    `<th>Cidade</th><th>Recinto</th><th>Morada</th>${canEdit ? '<th></th>' : ''}` +
    `</tr></thead><tbody id="venueCatalogBody">${rows}</tbody></table></div></section>`
  );
}

export function bindVenueCatalogCard(root, { api, esc, modal, closeModal, toast, onChanged, entries = [] }) {
  const card = root?.querySelector('#settingsVenuesCard');
  if (!card) return;
  const search = card.querySelector('#venueCatalogQ');
  const tbody = card.querySelector('#venueCatalogBody');
  if (search && tbody) {
    search.oninput = () => {
      const q = norm(search.value);
      tbody.querySelectorAll('tr[data-venue-row]').forEach((tr) => {
        const hit = !q || norm(`${tr.dataset.venueOf || ''} ${tr.innerText}`).includes(q);
        tr.hidden = !hit;
      });
      tbody.querySelectorAll('tr[data-venue-country]').forEach((tr) => {
        tr.hidden = ![...tbody.querySelectorAll('tr[data-venue-row]')].some(
          (r) => r.dataset.venueOf === tr.dataset.venueCountry && !r.hidden,
        );
      });
    };
  }

  const openEditor = (cur = null) => {
    modal(
      `<div class="modal-head"><h3>${cur ? 'Editar Recinto' : 'Novo Recinto'}</h3>` +
        `<button class="btn" data-close>Fechar</button></div>` +
        `<form id="venueEntryForm" class="form">` +
        `<label>País<input id="veCountry" value="${esc(cur?.country || '')}" placeholder="Ex: França" required></label>` +
        `<label>Cidade<input id="veCity" value="${esc(cur?.city || '')}" placeholder="Ex: Paris" required></label>` +
        `<label class="full">Nome do Recinto<input id="veVenue" value="${esc(cur?.venue || '')}" placeholder="Ex: Paris Nord Villepinte" required></label>` +
        `<label class="full">Morada Completa<input id="veAddress" value="${esc(cur?.address || '')}" placeholder="Rua, código postal, cidade, país"></label>` +
        `<div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button>` +
        `<button class="btn primary">Guardar recinto</button></div></form>`,
    );
    const form = document.getElementById('venueEntryForm');
    if (form) {
      form.onsubmit = async (e) => {
        e.preventDefault();
        const payload = {
          venueKey: cur ? venueKey(cur.venue) : venueKey(document.getElementById('veVenue').value),
          country: document.getElementById('veCountry').value.trim(),
          city: document.getElementById('veCity').value.trim(),
          venue: document.getElementById('veVenue').value.trim(),
          address: document.getElementById('veAddress').value.trim(),
          hidden: false,
        };
        if (!payload.venue) return toast('Indica o nome do recinto.');
        if (cur?.id) {
          await api('/records/venue_catalog/' + encodeURIComponent(cur.id), {
            method: 'PATCH',
            json: payload,
          });
        } else {
          await api('/records/venue_catalog', { method: 'POST', json: payload });
        }
        closeModal();
        toast('Recinto guardado no catálogo');
        await onChanged?.();
      };
    }
  };

  card.querySelector('#venueAddBtn')?.addEventListener('click', () => openEditor(null));
  card.addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-venue-edit]');
    if (ed) {
      const k = ed.dataset.venueEdit;
      const hit = entries.find((x) => venueKey(x.venue) === k);
      if (hit) openEditor(hit);
      return;
    }
    const del = e.target.closest('[data-venue-del]');
    if (del) {
      const k = del.dataset.venueDel;
      const hit = entries.find((x) => venueKey(x.venue) === k);
      if (!hit || !confirm(`Remover "${hit.venue}" da lista de recintos?`)) return;
      if (hit.id) {
        await api('/records/venue_catalog/' + encodeURIComponent(hit.id), {
          method: 'PATCH',
          json: { ...hit, hidden: true },
        });
      } else {
        await api('/records/venue_catalog', {
          method: 'POST',
          json: { venueKey: k, venue: hit.venue, hidden: true },
        });
      }
      toast('Recinto removido do catálogo');
      await onChanged?.();
    }
  });
}
