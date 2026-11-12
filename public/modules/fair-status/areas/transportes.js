import { maker } from './_make.js';
import { pl, addDays, day } from '../text.js';

const P = maker('transportes', 'preparar', { seccao: 'fairSecTransport', acao: 'fairFreightQuotesBtn' });

export default function transportes(data, { d }) {
  if (!d.trucks.length)
    return [P('Sem camiões', 'atencao', '', { abrir: { seccao: 'fairSecTransport', acao: 'fairAddTruck' } })];
  const out = [];
  const open = d.trucks.filter((t) => t.status !== 'Adjudicado');
  if (open.length) out.push(P(`${pl(open.length, 'camião', 'camiões')} por adjudicar`));
  const noPlate = d.trucks.filter((t) => t.status === 'Adjudicado' && !t.plate);
  if (noPlate.length) {
    const dates = noPlate
      .map((t) => day(t.date))
      .filter(Boolean)
      .sort();
    out.push(
      P(
        `${pl(noPlate.length, 'camião', 'camiões')} sem matrícula`,
        'atencao',
        dates[0] ? addDays(dates[0], -2) : '',
      ),
    );
  }
  return out;
}
