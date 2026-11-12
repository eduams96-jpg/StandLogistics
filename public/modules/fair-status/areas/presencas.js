import { maker } from './_make.js';
import { day } from '../text.js';

const P = maker('presencas', 'montar', { seccao: 'fairSecAttendance', acao: 'fairSubTimesheetBtn' });

export default function presencas(data, { d, today }) {
  const build = day(d.fair.buildStart || d.fair.eventStart);
  if (!build || today < build || d.attendance.length) return [];
  return [P('Sem registos de presença')];
}
