import { maker } from './_make.js';
import { euro, active } from '../text.js';

const P = maker('orcamento', 'orcamentar', { seccao: 'fairSecFinance', acao: 'fairFinanceDetail' });

export default function orcamento(data, { d }) {
  const out = [];
  if (!d.fair.eventStart) {
    out.push({ ...P('Define as datas da feira'), abrir: { seccao: 'fairStatusPanel', acao: 'fairEdit' } });
  }
  if (!active(data.project).length) {
    out.push(P('Sem projetos / stands', 'atencao', '', { abrir: { seccao: '', acao: 'fairAddProject' } }));
  }
  if (!d.budget) out.push(P('Sem orçamento'));
  else if (d.committed > d.budget)
    out.push(P(`Orçamento ultrapassado em ${euro(d.committed - d.budget)}`, 'critico'));
  return out;
}
