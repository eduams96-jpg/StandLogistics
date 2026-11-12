import { maker } from './_make.js';
import { pl } from '../text.js';

const P = maker('alojamento', 'preparar', { seccao: 'fairSecStay' });

export default function alojamento(data, { d }) {
  if (!d.accommodationApplicable) return [];
  const add = { abrir: { seccao: 'fairSecStay', acao: 'fairAddStay' } };
  if (!d.stays.length) return d.teamIds.length ? [P('Sem alojamento', 'atencao', '', add)] : [];
  const out = [];
  if (d.missingStay.length) out.push(P(`${pl(d.missingStay.length, 'pessoa', 'pessoas')} sem alojamento`));
  if (d.roomUnassigned.length) out.push(P(`${pl(d.roomUnassigned.length, 'pessoa', 'pessoas')} sem quarto`));
  if (d.stayOpen) out.push(P(`${pl(d.stayOpen, 'alojamento', 'alojamentos')} por adjudicar`));
  return out;
}
