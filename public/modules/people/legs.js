// Viagens como pernas de ida/volta de cada pessoa. Puro: browser e servidor.
import { day } from '../fair-status/text.js';

export const TRAVEL_DONE = ['Confirmada', 'Emitida', 'Confirmada / Emitida'];

export const passengerStatus = (travel, workerId) =>
  ((travel && travel.passengerStatus) || {})[String(workerId)] || 'Por tratar';

// Só voos (ou registos sem tipo) com data são pernas; "Aluguer de Carro" e afins não.
export const isLeg = (travel) => {
  const type = String((travel && travel.type) || '').trim();
  return !!(travel && day(travel.date)) && (!type || /voo|flight/i.test(type));
};

// "Voo Ida"/"Voo Volta" mandam; senão a data decide face ao fim da feira (sem fim → ida).
export function legOf(travel, fair = {}) {
  const type = String((travel && travel.type) || '');
  if (/\bvolta\b/i.test(type)) return 'volta';
  if (/\bida\b/i.test(type)) return 'ida';
  const end = day(fair.eventEnd);
  return !end || day(travel && travel.date) <= end ? 'ida' : 'volta';
}
