import { maker } from './_make.js';
import { pl } from '../text.js';

const P = maker('equipa', 'preparar', { seccao: 'fairSecStaffing', acao: 'fairStaffingEdit' });

export default function equipa(data, { d }) {
  const fora = d.people.foraDaEquipa.length;
  const extra = fora
    ? [
        P(`${pl(fora, 'pessoa', 'pessoas')} fora da equipa com viagem ou quarto`, 'info', '', {
          abrir: { seccao: 'fairSecTeam' },
        }),
      ]
    : [];
  if (d.staffingPlan?.hasPlan && d.staffingPlan.gapTotal > 0) {
    return [P(`${pl(d.staffingPlan.gapTotal, 'vaga', 'vagas')} em falta`, 'critico'), ...extra];
  }
  if (!d.teamIds.length)
    return [
      P('Sem equipa atribuída', 'atencao', '', { abrir: { seccao: 'fairSecTeam', acao: 'fairTeamBulk' } }),
      ...extra,
    ];
  if (!d.staffingPlan?.hasPlan) return [P('Necessidades por função por definir'), ...extra];
  return extra;
}
