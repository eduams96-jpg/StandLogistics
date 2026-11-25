import { __pl } from './fair-page/pl.js';

function docLabel(w = {}, fmtDate = (v) => v || '—') {
  if (w.passportNumber) {
    return `Passaporte: ${w.passportNumber}${w.passportExpiry ? ` (Val: ${fmtDate(w.passportExpiry)})` : ''}`;
  }
  if (w.ccNumber) {
    return `CC: ${w.ccNumber}${w.ccExpiry ? ` (Val: ${fmtDate(w.ccExpiry)})` : ''}`;
  }
  return 'Documento por confirmar';
}

function rentalCars(vans = []) {
  return (vans || []).filter(
    (v) => !v.archived && v.docType === 'support_van' && String(v.ownership || '').includes('Aluguer'),
  );
}

function fmtFlightLine(tr, wm, fmtDate) {
  const flight = String(tr.flightNumber || tr.flight || '').replace(/^voo\s*/i, '');
  const orig = tr.origin || tr.from || '';
  const dest = tr.destination || tr.to || '';
  const route =
    orig || dest ? ` · ${orig || '?'} → ${tr.stopover ? `(via ${tr.stopover}) ` : ''}${dest || '?'}` : '';
  const paxIds = (tr.workerIds || [tr.workerId]).filter(Boolean).map(String);
  const paxNames = paxIds.map((id) => {
    const nm = wm.get(id)?.name || id;
    const bag = (tr.passengerBaggage || {})[id];
    return bag ? `${nm} [${bag}]` : nm;
  });
  const mainTimes = [tr.time, tr.arrivalTime].filter(Boolean).join('-');
  return (
    `  • ${tr.type || 'Viagem'} ${fmtDate(tr.date)}${mainTimes ? ` - ${mainTimes}` : ''} ` +
    `— ${tr.company || 'Companhia'}${flight ? ` ${flight}` : ''}${route}${tr.ref ? ` [Ref: ${tr.ref}]` : ''}` +
    `${paxNames.length ? ` (${paxNames.length}: ${paxNames.join(', ')})` : ''}`
  );
}

export function buildTravelAgencyRequestText(
  { fair = {}, team = [], workers = [], travels = [], stays = [], vans = [] } = {},
  fmtDate = (v) => v || '—',
) {
  const wm = new Map((workers || []).map((w) => [String(w.id), w]));
  const activeTeam = (team || []).filter((t) => !t.archived);
  const flights = (travels || []).filter((t) => !t.archived && t.date);
  const outs = flights
    .filter((t) => /ida/i.test(t.type || ''))
    .map((t) => t.date)
    .sort();
  const rets = flights
    .filter((t) => /volta|regresso/i.test(t.type || ''))
    .map((t) => t.date)
    .sort();
  const outDate = outs[0] || fair.anticipationStart || fair.buildStart || fair.eventStart || '';
  const retDate = rets[rets.length - 1] || fair.dismantleEnd || fair.eventEnd || '';

  const lines = [];
  lines.push(`✈️ PEDIDO DE COTAÇÃO / EMISSÃO DE VIAGENS — ${fair.name || 'Feira'}`);
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  lines.push(`📍 Destino: ${[fair.city, fair.country, fair.venue].filter(Boolean).join(' · ') || '—'}`);
  lines.push(
    `📅 ${outs.length || rets.length ? 'Datas dos voos' : 'Datas previstas'}: Ida ${fmtDate(outDate)} → Regresso ${fmtDate(retDate)}`,
  );
  lines.push(`👷 Total de Passageiros: ${__pl(activeTeam.length, 'pessoa', 'pessoas')}\n`);
  lines.push('📋 LISTA NOMINAL DE PASSAGEIROS (DADOS DE DOCUMENTO):');

  activeTeam.forEach((t, idx) => {
    const w = wm.get(String(t.workerId)) || {};
    lines.push(
      `${idx + 1}. ${w.name || 'Trabalhador'} | ${docLabel(w, fmtDate)} | Função: ${
        t.role || w.role || 'Montador'
      }${w.phone ? ` | Tel: ${w.phone}` : ''}`,
    );
  });

  if (travels?.length) {
    lines.push('\n🛫 VOOS / DESLOCAÇÕES REGISTADOS NA FEIRA:');
    for (const tr of travels) lines.push(fmtFlightLine(tr, wm, fmtDate));
  }

  const activeStays = (stays || []).filter((s) => !s.archived);
  if (activeStays.length) {
    lines.push('\n🏨 ALOJAMENTO / QUARTOS:');
    for (const s of activeStays) {
      lines.push(`  • ${s.hotel || 'Hotel'} · ${fmtDate(s.checkin)} → ${fmtDate(s.checkout)}`);
      for (const r of s.rooms || []) {
        const occ = (r.workerIds || []).map((id) => wm.get(String(id))?.name || '—').join(', ');
        lines.push(`    - ${r.type || 'TWIN'}: ${occ || 'A atribuir'}`);
      }
    }
  }

  const cars = rentalCars(vans);
  if (cars.length) {
    lines.push('\n🚗 RENT-A-CAR:');
    for (const c of cars) {
      const pick = [fmtDate(c.pickupDate), c.pickupTime].filter(Boolean).join(' - ');
      const ret = [fmtDate(c.returnDate), c.returnTime].filter(Boolean).join(' - ');
      lines.push(
        `  • ${c.rentalCompany || 'Rent-a-car'}${c.vanType ? ` (${c.vanType})` : ''}: ${pick} [${c.pickupLocation || 'Aeroporto'}] → ${ret} [${c.returnLocation || 'Aeroporto'}]`,
      );
    }
  }

  lines.push(
    '\n🧳 Nota: Confirmar bagagem (Mala de Porão / Cabine / Só Mochila) conforme indicado por passageiro.',
  );
  return lines.join('\n').trim();
}

export function buildTravelQuoteRequestText(
  { fair = {}, team = [], workers = [], travels = [], stays = [], vans = [] } = {},
  fmtDate = (v) => v || '—',
) {
  const wm = new Map((workers || []).map((w) => [String(w.id), w]));
  const activeTeam = (team || []).filter((t) => !t.archived);
  const activeTravels = (travels || []).filter((t) => !t.archived);
  const activeStays = (stays || []).filter((s) => !s.archived);
  const cars = rentalCars(vans);
  const start = fair.anticipationStart || fair.buildStart || fair.eventStart || '';
  const end = fair.dismantleEnd || fair.eventEnd || '';

  const lines = [];
  lines.push(`📩 PEDIDO DE COTAÇÃO (VOOS · HOTEL · RENT-A-CAR) — ${fair.name || 'Feira'}`);
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  lines.push(
    `📍 Destino / Recinto: ${[fair.city, fair.country, fair.venue].filter(Boolean).join(' · ') || '—'}`,
  );
  lines.push(`📅 Janela Operacional: ${fmtDate(start)} → ${fmtDate(end)}`);
  lines.push(`👥 Equipa Total: ${__pl(activeTeam.length, 'pessoa', 'pessoas')}\n`);

  lines.push('1️⃣ VOOS PRETENDIDOS:');
  if (activeTravels.length) {
    activeTravels.forEach((tr) => lines.push(fmtFlightLine(tr, wm, fmtDate)));
  } else {
    lines.push(`  • Ida prevista: ${fmtDate(start)} · Regresso previsto: ${fmtDate(end)}`);
    lines.push('  • Solicita-se orçamento com opção de Mala de Porão (23 kg) / Cabine conforme equipa.');
  }

  lines.push('\n2️⃣ ALOJAMENTO / QUARTOS PRETENDIDOS:');
  if (activeStays.length) {
    for (const s of activeStays) {
      lines.push(
        `  • ${s.hotel || 'Hotel próximo do recinto'} · ${fmtDate(s.checkin)} → ${fmtDate(s.checkout)}`,
      );
      if ((s.rooms || []).length) {
        for (const r of s.rooms) {
          const occ = (r.workerIds || [])
            .map((id) => {
              const dt = (r.dates || {})[id];
              const nm = wm.get(String(id))?.name || '—';
              return dt?.checkin || dt?.checkout
                ? `${nm} (${fmtDate(dt.checkin || s.checkin)}→${fmtDate(dt.checkout || s.checkout)})`
                : nm;
            })
            .join(', ');
          lines.push(`    - Quarto ${r.type || 'TWIN'}: ${occ || 'Livre'}`);
        }
      }
    }
  } else {
    lines.push(
      `  • Hotel junto a ${fair.venue || fair.city || 'recinto'} (${fmtDate(start)} → ${fmtDate(end)})`,
    );
    lines.push(
      `  • Distribuição base: ${__pl(activeTeam.length, 'pessoa', 'pessoas')} em quartos TWIN / SINGLE.`,
    );
  }

  lines.push('\n3️⃣ RENT-A-CAR:');
  if (cars.length) {
    for (const c of cars) {
      const pick = [fmtDate(c.pickupDate), c.pickupTime].filter(Boolean).join(' - ');
      const ret = [fmtDate(c.returnDate), c.returnTime].filter(Boolean).join(' - ');
      const pax = (c.passengerIds || []).map((id) => wm.get(String(id))?.name || '—').join(', ');
      lines.push(
        `  • ${c.vanType || 'Carrinha / Viatura'} (${c.rentalCompany || 'Preferencial'}): ` +
          `Levantamento ${pick} (${c.pickupLocation || 'Aeroporto'}) → ` +
          `Entrega ${ret} (${c.returnLocation || 'Aeroporto'})${pax ? ` · Condutores/Pax: ${pax}` : ''}`,
      );
    }
  } else {
    lines.push('  • Cotar viatura de apoio caso aplicável (levantamento/entrega no aeroporto).');
  }

  lines.push('\n4️⃣ LISTA NOMINAL PARA COTAÇÃO / PRÉ-RESERVA:');
  activeTeam.forEach((t, idx) => {
    const w = wm.get(String(t.workerId)) || {};
    lines.push(
      `  ${idx + 1}. ${w.name || 'Trabalhador'} | ${docLabel(w, fmtDate)}${w.phone ? ` | ${w.phone}` : ''}`,
    );
  });

  return lines.join('\n').trim();
}

export function buildWorkerItineraryText(
  {
    fair = {},
    worker = {},
    role = '',
    badgeStatus = '',
    badgeRef = '',
    exhibitorBadgeStatus = '',
    exhibitorBadgeRef = '',
    travels = [],
    stays = [],
    vans = [],
    workers = [],
  } = {},
  fmtDate = (v) => v || '—',
) {
  const wid = String(worker.id || '');
  const wm = new Map((workers || []).map((w) => [String(w.id), w]));
  const myTravels = (travels || []).filter(
    (t) => !t.archived && (t.workerIds || [t.workerId]).map(String).includes(wid),
  );
  const myStays = (stays || []).filter((s) => {
    if (s.archived) return false;
    const inStay = (s.workerIds || []).map(String).includes(wid);
    const inRoom = (s.rooms || s.roomRows || []).some((r) => (r.workerIds || []).map(String).includes(wid));
    return inStay || inRoom;
  });
  const myCars = rentalCars(vans).filter(
    (v) =>
      !(v.passengerIds || []).length ||
      (v.passengerIds || []).map(String).includes(wid) ||
      String(v.driverId || '') === wid,
  );

  const lines = [];
  lines.push(`🎫 *ITINERÁRIO INDIVIDUAL DE MISSÃO — ${fair.name || 'Feira'}*`);
  lines.push(`👷 *Colaborador:* ${worker.name || 'Trabalhador'} (${role || worker.role || 'Equipa'})`);
  lines.push(`📍 *Destino:* ${[fair.venue, fair.city, fair.country].filter(Boolean).join(' · ') || '—'}`);
  if (fair.address) lines.push(`🗺️ *Morada Recinto:* ${fair.address}`);

  lines.push('\n✈️ *VIAGENS / VOOS:*');
  if (myTravels.length) {
    for (const t of myTravels) {
      const st = (t.passengerStatus || {})[wid] || 'Confirmada';
      const bag = (t.passengerBaggage || {})[wid];
      const orig = t.origin || t.from || '';
      const dest = t.destination || t.to || '';
      const route =
        orig || dest ? ` · ${orig || '?'} → ${t.stopover ? `(via ${t.stopover}) ` : ''}${dest || '?'}` : '';
      const tMain = [t.time, t.arrivalTime].filter(Boolean).join('-');
      lines.push(
        `  • *${t.type || 'Viagem'}:* ${fmtDate(t.date)}${tMain ? ` (${tMain})` : ''} · ${
          t.flightNumber ? `${t.flightNumber} · ` : ''
        }${t.company || '—'}${route}${t.ref ? ` (Ref/Loc: ${t.ref})` : ''}${bag ? ` · 🧳 ${bag}` : ''} [${st}]`,
      );
    }
  } else {
    lines.push('  • Sem voo individual atribuído (ou deslocação em viatura da equipa).');
  }

  lines.push('\n🏨 *ALOJAMENTO & QUARTO:*');
  if (myStays.length) {
    for (const s of myStays) {
      const rooms = s.rooms || s.roomRows || [];
      const myRoom = rooms.find((r) => (r.workerIds || []).map(String).includes(wid));
      const ownDates = myRoom?.dates?.[wid];
      const ci = ownDates?.checkin || s.checkin;
      const co = ownDates?.checkout || s.checkout;
      const roommates = myRoom
        ? (myRoom.workerIds || [])
            .map(String)
            .filter((id) => id !== wid)
            .map((id) => wm.get(id)?.name || 'Colega')
        : [];
      lines.push(
        `  • *Hotel:* ${s.hotel || s.hotelName || 'Hotel'}${s.bookingRef ? ` (Reserva: ${s.bookingRef})` : ''}`,
      );
      if (s.address) lines.push(`    📍 Morada: ${s.address}`);
      lines.push(`    📅 Check-in: ${fmtDate(ci)} → Check-out: ${fmtDate(co)}`);
      if (myRoom) {
        lines.push(
          `    🛏️ Quarto: *${myRoom.label || 'Quarto'} (${myRoom.type || 'TWIN'})*${
            roommates.length ? ` · Partilha com: ${roommates.join(', ')}` : ' · Individual'
          }`,
        );
      }
    }
  } else {
    lines.push('  • Alojamento ainda por atribuir.');
  }

  if (myCars.length) {
    lines.push('\n🚗 *RENT-A-CAR:*');
    for (const c of myCars) {
      const pick = [fmtDate(c.pickupDate), c.pickupTime].filter(Boolean).join(' às ');
      const ret = [fmtDate(c.returnDate), c.returnTime].filter(Boolean).join(' às ');
      lines.push(
        `  • *${c.rentalCompany || 'Rent-a-car'}${c.vanType ? ` (${c.vanType})` : ''}:* ` +
          `Levantamento ${pick} (${c.pickupLocation || '—'}) → ` +
          `Entrega ${ret} (${c.returnLocation || '—'})${c.rentalRef ? ` [Ref: ${c.rentalRef}]` : ''}`,
      );
    }
  }

  lines.push('\n🪪 *CREDENCIAIS DO RECINTO:*');
  lines.push(
    `  • Montagem / Desmontagem: *${badgeStatus || 'Por pedir'}*${badgeRef ? ` (Ref/Passe: ${badgeRef})` : ''}`,
  );
  if (exhibitorBadgeStatus && exhibitorBadgeStatus !== 'Não aplicável') {
    lines.push(
      `  • Expositor: *${exhibitorBadgeStatus}*${exhibitorBadgeRef ? ` (Ref/Passe: ${exhibitorBadgeRef})` : ''}`,
    );
  }
  lines.push('\nBoa viagem e bom trabalho! 🛠️');
  return lines.join('\n').trim();
}
