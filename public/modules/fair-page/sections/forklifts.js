// Ficha da Feira: cartão dedicado de Empilhadores, Time-Slots e Vazios / Full Goods no separador "Preparar".
import { phaseAttr } from '../phases.js';

export function forkliftsSectionHtml(v) {
  const { d, esc, fmtDate, pl } = v;
  const docs = (d.fair_transport_doc || []).filter((x) => !x.archived);
  const slots = docs.filter(
    (x) => /slot|cais|portao|portaria|vpass|acesso/i.test(x.docType || '') || x.slotTime || x.gate,
  );
  const empties = docs.filter(
    (x) => /vazio|empt|leergut|emballag|full\s*goods/i.test(x.docType || '') || x.storageKind || x.labelCount,
  );

  const summary =
    slots.length + empties.length > 0
      ? `${pl(slots.length, 'time-slot', 'time-slots')} · ` +
        `${pl(empties.length, 'registo de vazios / full goods', 'registos de vazios / full goods')}`
      : 'Time-Slots de Cais e Vazios (Empties) / Full Goods';

  const rows = [
    ...slots.map((s) => {
      const when = [s.date ? fmtDate(s.date) : '', s.timeSlot || s.slotTime || ''].filter(Boolean).join(' ');
      const meta = [s.gate || 'Portão', s.dock || '', when, s.ref || ''].filter(Boolean).map(esc).join(' · ');
      return (
        `<div class="mini-row action-row"><b>🚪 Slot · ${esc(s.plate || 'Viatura')}</b>` +
        `<span>${meta}</span><span class="tag sent">Time-Slot</span></div>`
      );
    }),
    ...empties.map((e) => {
      const kind = e.storageKind || 'Empties (Vazios)';
      const vol = Number(e.volumeM3 || 0) > 0 ? `${Number(e.volumeM3)} m³` : '';
      const meta = [vol, e.storageCompany || ''].filter(Boolean).map(esc).join(' · ');
      return (
        `<div class="mini-row action-row"><b>📦 ${esc(kind)}</b>` +
        `<span>${meta || 'Registado'}</span><span class="tag ${e.isReturned ? 'ok' : 'warn'}">${
          e.isReturned ? 'Devolvido' : 'No Recinto'
        }</span></div>`
      );
    }),
  ].join('');

  const body =
    rows ||
    '<div class="empty helpful">Sem time-slots, vazios (empties) ou full goods registados. ' +
      'Abre Empilhadores para registar janelas de cais e armazenamento no recinto.</div>';

  return (
    `<section class="card" id="fairSecForklifts" ${phaseAttr('fairSecForklifts')}>` +
    `<div class="card-head"><div><h4>🏗️ Empilhadores</h4>` +
    `<small>${summary}</small></div>` +
    `<div class="actions"><button type="button" class="btn primary" id="fairForkliftsOpenBtn">` +
    `🏗️ Gerir Empilhadores</button></div></div>${body}</section>`
  );
}
