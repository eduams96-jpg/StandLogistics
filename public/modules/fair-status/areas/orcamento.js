import { maker } from './_make.js';
import { euro, active, day } from '../text.js';

const P = maker('orcamento', 'orcamentar', { seccao: 'fairSecFinance', acao: 'fairFinanceDetail' });
const F = maker('orcamento', 'fechar', { seccao: 'fairSecFinance', acao: 'fairFinanceDetail' });

export default function orcamento(data, { d, today }) {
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
  const vencidas = d.money.vencidas;
  if (vencidas.length) {
    const n = vencidas.length;
    const prazo = vencidas.map((f) => f.vencimento).sort()[0];
    out.push(F(`${n} ${n === 1 ? 'fatura vencida' : 'faturas vencidas'} por pagar`, 'critico', prazo));
  }
  const end = day(d.fair.eventEnd);
  const semFatura = d.money.semFatura.filter((l) => l.estado === 'Adjudicado');
  if (end && day(today) > end && semFatura.length) {
    const n = semFatura.length;
    out.push(F(`${n} ${n === 1 ? 'custo adjudicado' : 'custos adjudicados'} sem fatura`, 'info'));
  }
  return out;
}
