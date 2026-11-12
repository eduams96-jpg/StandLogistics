import { maker } from './_make.js';
import { pl, day } from '../text.js';

const P = maker('viagens', 'preparar', { seccao: 'fairSecTravel', acao: 'fairTripAdjMap' });

export default function viagens(data, { d }) {
  const add = { abrir: { seccao: 'fairSecTravel', acao: 'fairAddTravel' } };
  if (!d.travelPeople) return d.teamIds.length ? [P('Sem viagens registadas', 'atencao', '', add)] : [];
  if (!d.pendingTravel) return [];
  const first =
    d.pendingFlights
      .map((t) => day(t.date))
      .filter(Boolean)
      .sort()[0] || '';
  return [P(`${pl(d.pendingTravel, 'bilhete', 'bilhetes')} por confirmar`, 'atencao', first)];
}
