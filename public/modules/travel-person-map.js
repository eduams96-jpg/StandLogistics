// Viagens › Por pessoa: por feira, uma linha por pessoa com Ida, Volta e Hotel (o que falta fica a vermelho).
// Puro: recebe os registos e devolve HTML.

const isIda = (t) => /ida|partida/i.test(String(t.type || ''));
const isVolta = (t) => /volta|regresso|retorno/i.test(String(t.type || ''));
const paxIds = (t) => (t.workerIds?.length ? t.workerIds : [t.workerId]).filter(Boolean).map(String);

function stayFor(stays, wid) {
  for (const s of stays) {
    const rooms = s.rooms || s.roomRows || [];
    const inRoom = rooms.some((r) => (r.workerIds || [r.workerId]).filter(Boolean).map(String).includes(wid));
    const inStay = (s.workerIds || []).map(String).includes(wid);
    if (inRoom || inStay) {
      const own = rooms.map((r) => (r.dates || {})[wid]).find(Boolean) || {};
      return {
        hotel: s.hotel || 'Hotel',
        checkin: own.checkin || s.checkin,
        checkout: own.checkout || s.checkout,
        status: s.status,
      };
    }
  }
  return null;
}

export function personMapRows({ fair, travels = [], team = [], stays = [] }) {
  const fid = String(fair.id);
  const ts = travels.filter((t) => !t.archived && String(t.fairId) === fid);
  const ss = stays.filter((s) => !s.archived && String(s.fairId) === fid);
  const ids = [
    ...new Set([
      ...team.filter((x) => !x.archived && String(x.fairId) === fid).map((x) => String(x.workerId)),
      ...ts.flatMap(paxIds),
    ]),
  ].filter(Boolean);
  const byDate = (a, b) => String(a.date).localeCompare(String(b.date));
  return ids.map((wid) => {
    // Todos os voos da pessoa em cada sentido (por data); ida = a primeira, volta = a última.
    const idas = ts.filter((t) => isIda(t) && paxIds(t).includes(wid)).sort(byDate);
    const voltas = ts.filter((t) => isVolta(t) && paxIds(t).includes(wid)).sort(byDate);
    return {
      workerId: wid,
      ida: idas[0] || null,
      volta: voltas[voltas.length - 1] || null,
      idas,
      voltas,
      stay: stayFor(ss, wid),
    };
  });
}

export function travelPersonMapHtml({
  fairs = [],
  travels = [],
  team = [],
  stays = [],
  workers = [],
  fairId = '',
  esc,
  fmtDate,
}) {
  const wm = new Map(workers.map((w) => [String(w.id), w]));
  const list = fairs.filter((f) => !f.archived && (!fairId || String(f.id) === String(fairId)));
  const leg = (t) => {
    if (!t) return '<span class="pm-missing">Falta</span>';
    const status = (t.passengerStatus && Object.values(t.passengerStatus)[0]) || t.status || '';
    const route = [t.origin || t.from, t.destination || t.to].filter(Boolean).join(' → ');
    return (
      `<b>${esc(fmtDate(t.date) || 'Sem data')}${t.time ? ` · ${esc(t.time)}` : ''}</b>` +
      `<small>${esc([t.flightNumber, route, t.company].filter(Boolean).join(' · ') || t.type || '')}</small>` +
      (status ? `<span class="pm-state">${esc(status)}</span>` : '')
    );
  };
  const hotel = (s) =>
    s
      ? `<b>${esc(s.hotel)}</b><small>${esc([fmtDate(s.checkin), fmtDate(s.checkout)].filter(Boolean).join(' → '))}</small>`
      : '<span class="pm-missing">Falta</span>';
  const blocks = list
    .map((fair) => {
      const rows = personMapRows({ fair, travels, team, stays });
      if (!rows.length) return '';
      const missing = rows.filter((r) => !r.ida || !r.volta || !r.stay).length;
      return (
        `<section class="card pm-fair"><div class="pm-fair-head"><h4>${esc(fair.name || 'Feira')}</h4>` +
        `<small>${rows.length} ${rows.length === 1 ? 'pessoa' : 'pessoas'}${missing ? ` · <b class="pm-bad">${missing} com falhas</b>` : ' · tudo marcado'}</small>` +
        `<button type="button" class="btn compact" data-pm-open-fair="${esc(fair.id)}">Abrir Deslocações</button></div>` +
        `<table class="pm-table"><thead><tr><th>Pessoa</th><th>🛫 Ida</th><th>🛬 Volta</th><th>🏨 Hotel</th></tr></thead><tbody>` +
        rows
          .sort((a, b) =>
            String(wm.get(a.workerId)?.name || '').localeCompare(
              String(wm.get(b.workerId)?.name || ''),
              'pt',
            ),
          )
          .map(
            (r) =>
              `<tr class="${!r.ida || !r.volta || !r.stay ? 'pm-row-bad' : ''}"><td><b>${esc(wm.get(r.workerId)?.name || 'Trabalhador')}</b>` +
              `<small>${esc(wm.get(r.workerId)?.role || '')}</small></td><td>${leg(r.ida)}</td><td>${leg(r.volta)}</td><td>${hotel(r.stay)}</td></tr>`,
          )
          .join('') +
        `</tbody></table></section>`
      );
    })
    .join('');
  return blocks || '<div class="card empty helpful">Sem pessoas com deslocações nas feiras escolhidas.</div>';
}

// Quadro de Deslocações › «Quadro final»: só leitura, uma linha por pessoa (Ida · Volta · Hotel · Carro).
// `rows` vem de personMapRows (os voos trazem o id do cartão); clicar num voo abre-o no separador Voos.
export function boardFinalHtml({ rows = [], names = new Map(), cars = [], esc, fmtDate }) {
  const legs = (list, wid) =>
    list.length ? list.map((t) => leg(t, wid)).join('') : '<span class="pm-missing">Falta</span>';
  const leg = (t, wid) => {
    const route = [t.origin, t.destination].filter(Boolean).join(' → ');
    const status = t.passengerStatus?.[wid] || '';
    return (
      `<button type="button" class="pm-open" data-fc-open="${esc(t.id)}" title="Abrir este voo">` +
      `<b>${esc(t.date ? fmtDate(t.date) : 'Sem data')}${t.time ? ` · ${esc(t.time)}` : ''}</b>` +
      `<small>${esc([t.flightNumber, route, t.company].filter(Boolean).join(' · ') || 'Voo sem dados')}</small>` +
      (status ? `<span class="pm-state">${esc(status)}</span>` : '') +
      `</button>`
    );
  };
  const hotel = (s) =>
    s
      ? `<b>${esc(s.hotel)}</b><small>${esc([fmtDate(s.checkin), fmtDate(s.checkout)].filter(Boolean).join(' → '))}</small>`
      : '<span class="pm-missing">Falta</span>';
  const car = cars.length
    ? cars
        .map((c) => `<b>${esc(c.company || 'Rent-a-car')}</b><small>${esc(fmtDate(c.pickupDate))}</small>`)
        .join('')
    : '<small>Sem carro</small>';
  const body = [...rows]
    .sort((a, b) =>
      String(names.get(a.workerId) || '').localeCompare(String(names.get(b.workerId) || ''), 'pt'),
    )
    .map(
      (r) =>
        `<tr data-fc-final-row="${esc(r.workerId)}" class="${!r.ida || !r.volta || !r.stay ? 'pm-row-bad' : ''}">` +
        `<td><b>${esc(names.get(r.workerId) || 'Trabalhador')}</b></td><td>${legs(r.idas, r.workerId)}</td><td>${legs(r.voltas, r.workerId)}</td>` +
        `<td>${hotel(r.stay)}</td><td>${car}</td></tr>`,
    )
    .join('');
  return body
    ? `<table class="pm-table rt-final"><thead><tr><th>Pessoa</th><th>🛫 Ida</th><th>🛬 Volta</th><th>🏨 Hotel</th>` +
        `<th>🚗 Carro</th></tr></thead><tbody>${body}</tbody></table>`
    : '<div class="empty helpful">Esta Feira ainda não tem equipa atribuída.</div>';
}
