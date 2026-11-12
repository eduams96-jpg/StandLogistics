import { maker } from './_make.js';
import { day } from '../text.js';

const P = maker('encerramento', 'fechar', { seccao: 'fairSecCloseout', acao: 'fairCloseoutEdit' });

export default function encerramento(data, { d, today }) {
  const end = day(d.fair.eventEnd || d.fair.eventStart);
  if (!end || today <= end || d.closeout) return [];
  return [P('Relatório pós-feira em falta')];
}
