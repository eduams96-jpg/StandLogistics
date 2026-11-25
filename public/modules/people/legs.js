// Viagens como pernas de ida/volta de cada pessoa. Puro: browser e servidor.
import { day } from './dates.js';

export const TRAVEL_DONE = ['Confirmada', 'Emitida', 'Confirmada / Emitida'];

const STATUS = { Confirmado: 'Confirmada', Emitido: 'Emitida' };
export const passengerStatus = (travel, workerId) => {
  const individual = travel?.passengerStatus?.[String(workerId)];
  return (
    individual ||
    STATUS[travel?.status] ||
    (TRAVEL_DONE.includes(travel?.status) ? travel.status : 'Por tratar')
  );
};

// Só voos (ou registos sem tipo) com data são pernas; "Aluguer de Carro" e afins não.
export const isLeg = (travel) => {
  const type = String((travel && travel.type) || '').trim();
  return (
    !!(travel && day(travel.departureDate ?? travel.date)) && (!type || /voo|avi[aã]o|flight/i.test(type))
  );
};

// "Voo Ida"/"Voo Volta" mandam; senão a data decide face ao fim da feira (sem fim → ida).
export function legOf(travel, fair = {}) {
  const type = String((travel && travel.type) || '');
  if (/\bvolta\b/i.test(type)) return 'volta';
  if (/\bida\b/i.test(type)) return 'ida';
  const end = day(fair.eventEnd);
  return !end || day(travel?.departureDate ?? travel?.date) <= end ? 'ida' : 'volta';
}
