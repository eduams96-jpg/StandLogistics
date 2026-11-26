// v0.93 (1.12): sugestões de sítios (aeroportos) para «De»/«Para», sem <datalist> nativo.
// Nunca muda o valor do campo: só quando a pessoa escolhe uma sugestão (clique ou Enter).
const norm = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export const MAX_SHOWN = 8;

// Começa por… primeiro, depois contém…; sem a sugestão igual ao que já está escrito.
export function filterPlaces(places, text, max = MAX_SHOWN) {
  const q = norm(text);
  const starts = [];
  const has = [];
  for (const p of places || []) {
    const k = norm(p);
    if (!q || k === q) continue;
    if (k.startsWith(q)) starts.push(p);
    else if (k.includes(q)) has.push(p);
  }
  return [...starts, ...has].slice(0, max);
}

let seq = 0;

export function attachPlaceSuggest(input, getPlaces) {
  if (!input || input.__placeSuggest) return input?.__placeSuggest;
  const id = `place-suggest-${++seq}`;
  const list = document.createElement('ul');
  list.className = 'place-suggest';
  list.id = id;
  list.setAttribute('role', 'listbox');
  list.hidden = true;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', id);
  input.setAttribute('autocomplete', 'off');
  let items = [];
  let active = -1;
  let token = 0;

  let picking = false;
  const close = () => {
    list.hidden = true;
    list.remove();
    items = [];
    active = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  };
  const mark = () => {
    [...list.children].forEach((li, i) => {
      li.setAttribute('aria-selected', i === active ? 'true' : 'false');
      li.classList.toggle('active', i === active);
    });
    if (active >= 0) input.setAttribute('aria-activedescendant', `${id}-${active}`);
    else input.removeAttribute('aria-activedescendant');
  };
  const place = () => {
    const r = input.getBoundingClientRect();
    list.style.left = `${Math.round(r.left)}px`;
    list.style.top = `${Math.round(r.bottom + 2)}px`;
    list.style.minWidth = `${Math.round(r.width)}px`;
  };
  const show = (found) => {
    items = found;
    if (!items.length) return close();
    list.replaceChildren(
      ...items.map((p, i) => {
        const li = document.createElement('li');
        li.id = `${id}-${i}`;
        li.setAttribute('role', 'option');
        li.textContent = p;
        li.addEventListener('mousedown', (e) => {
          e.preventDefault();
          pick(i);
        });
        return li;
      }),
    );
    active = -1;
    place();
    document.body.appendChild(list);
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    mark();
  };
  const open = async () => {
    const mine = ++token;
    let places = [];
    try {
      places = (await getPlaces()) || [];
    } catch {
      places = [];
    }
    if (mine !== token || document.activeElement !== input) return;
    show(filterPlaces(places, input.value));
  };
  function pick(i) {
    const value = items[i];
    if (value === undefined) return;
    close();
    picking = true;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    picking = false;
  }

  input.addEventListener('input', () => {
    if (picking) return;
    if (input.value.trim()) open();
    else {
      token++;
      close();
    }
  });
  input.addEventListener('keydown', (e) => {
    const isOpen = !list.hidden;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!isOpen) {
        if (e.key === 'ArrowDown' && input.value.trim()) {
          e.preventDefault();
          open();
        }
        return;
      }
      e.preventDefault();
      const d = e.key === 'ArrowDown' ? 1 : -1;
      active = (active + d + items.length) % items.length;
      mark();
    } else if (e.key === 'Enter' && isOpen && active >= 0) {
      e.preventDefault();
      pick(active);
    } else if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  });
  input.addEventListener('blur', () => {
    token++;
    close();
  });
  window.addEventListener('resize', close);
  const api = {
    close,
    destroy() {
      close();
      window.removeEventListener('resize', close);
      delete input.__placeSuggest;
    },
  };
  input.__placeSuggest = api;
  return api;
}
