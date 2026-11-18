import { maker } from './_make.js';
import { pl, day } from '../text.js';

const P = maker('viagens', 'preparar', { seccao: 'fairSecTravel', acao: 'fairTripAdjMap' });

export default function viagens(data, { d }) {
  const add = { abrir: { seccao: 'fairSecTravel', acao: 'fairAddTravel' } };
  if (!d.travelPeople) return d.teamIds.length ? [P('Sem viagens registadas', 'atencao', '', add)] : [];
  const out = [];
  if (d.pendingTravel) {
    const first =
      d.pendingFlights
        .map((t) => day(t.date))
        .filter(Boolean)
        .sort()[0] || '';
    out.push(P(`${pl(d.pendingTravel, 'bilhete', 'bilhetes')} por confirmar`, 'atencao', first));
  }
  const { semVolta } = d.people.totais;
  if (semVolta > 0 && d.people.pessoas.some((p) => p.ida)) {
    const team = { abrir: { seccao: 'fairSecTeam' } };
    out.push(P(`${pl(semVolta, 'pessoa', 'pessoas')} sem voo de volta`, 'atencao', '', team));
  }
  return out;
}
