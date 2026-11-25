// Pernas do transporte (ida = exportação, volta = importação) e tipos de documentos de transporte.
// Puro: browser e servidor.
import { day } from '../fair-status/text.js';

// `truck.leg` manda; sem ele, um camião depois do fim da feira é de volta. Sem datas → ida.
export function truckLeg(truck, fair) {
  if (truck?.leg === 'ida' || truck?.leg === 'volta') return truck.leg;
  const d = day(truck?.loadingDate ?? truck?.date);
  const end = day(fair?.eventEnd);
  return d && end && d > end ? 'volta' : 'ida';
}

const VENUE_TYPE =
  /slot|cais|portao|portaria|vpass|acesso|handling|empilhador|grua|maquinaria|forklift|empties/i;

// Que tipo de registo de `fair_transport_doc` é este.
export function transportDocKind(doc) {
  const d = doc || {};
  const type = String(d.docType || '');
  if (type === 'freight_quote') return 'cotacao';
  if (type === 'support_van') return 'carrinha';
  if (type === 'cargo_damage_claim') return 'dano';
  if (VENUE_TYPE.test(type) || d.slotTime || d.timeSlot || d.gate || d.tonnage) return 'recinto';
  return 'documento';
}
