import { maker } from './_make.js';
import { pl, addDays, day } from '../text.js';

const ABRIR = { seccao: 'fairSecTransport', acao: 'fairTransportPanelBtn' };
const FASE = { ida: 'preparar', volta: 'fechar' };
const area = (fase, abrir) => maker('transportes', fase, abrir);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const em2 = (date) => (date ? addDays(date, -2) : '');

export default function transportes(data, { d }) {
  const t = d.transport;
  const out = [];
  const legs = ['ida', 'volta'];
  for (const leg of legs) {
    const p = t.pernas[leg];
    const make = area(FASE[leg], { ...ABRIR });
    const at = (passo) => ({ abrir: { ...ABRIR, passo } });
    if (p.aplicavel && p.estado === 'sem_transporte')
      out.push(make(`Sem transporte de ${leg}`, 'atencao', '', at('cotacoes')));
    else if (p.aplicavel && p.estado === 'em_cotacao')
      out.push(make(`Transporte de ${leg} por adjudicar`, 'atencao', '', at('adjudicacao')));
    else if (p.estado === 'adjudicado' && !p.camioes.length)
      out.push(make(`${cap(leg)} adjudicada sem camião`, 'atencao', em2(p.data), at('camioes')));
  }
  const semMatricula = legs.flatMap((leg) =>
    t.pernas[leg].adjudicacao
      ? t.pernas[leg].camioes.filter((c) => !c.matricula).map((c) => ({ ...c, leg }))
      : [],
  );
  if (semMatricula.length) {
    const dates = semMatricula
      .map((c) => day(c.data))
      .filter(Boolean)
      .sort();
    const fase = semMatricula.some((c) => c.leg === 'ida') ? 'preparar' : 'fechar';
    out.push(
      area(fase, { ...ABRIR, passo: 'camioes' })(
        `${pl(semMatricula.length, 'camião', 'camiões')} sem matrícula`,
        'atencao',
        em2(dates[0]),
      ),
    );
  }
  for (const leg of legs) {
    const n = t.pernas[leg].camioes.filter((c) => c.adjudicado && c.matricula && !c.documentos.length).length;
    if (n > 0)
      out.push(
        area(leg === 'ida' ? 'montar' : 'fechar', {
          seccao: 'fairSecTransport',
          acao: 'fairAddTransportDoc',
        })(`${pl(n, 'camião', 'camiões')} sem documento de transporte`, 'info'),
      );
  }
  if (t.custoADobrar)
    out.push(area('preparar', { seccao: 'fairSecFinance' })('Transporte com custo a dobrar', 'atencao'));
  if (t.danos.abertos > 0)
    out.push(
      area('fechar', { seccao: 'fairSecTransport', acao: 'fairCargoClaimsBtn' })(
        `${pl(t.danos.abertos, 'dano de carga', 'danos de carga')} em aberto`,
        'atencao',
      ),
    );
  return out;
}
