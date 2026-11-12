import { maker } from './_make.js';
import { pl, addDays, day } from '../text.js';

const P = maker('credenciacao', 'preparar', { seccao: 'fairSecTeam', acao: 'fairCredMatrixBtn' });

export default function credenciacao(data, { d }) {
  const open = d.team.filter((t) => !/emitid|não aplic/i.test(t.badgeStatus || ''));
  if (!open.length) return [];
  const build = day(d.fair.buildStart || d.fair.eventStart);
  return [P(`${pl(open.length, 'passe', 'passes')} por emitir`, 'atencao', build ? addDays(build, -3) : '')];
}
