import { maker } from './_make.js';
import { day } from '../text.js';

const P = maker('capa', 'preparar', { seccao: 'fairSecTasks', acao: 'fairOpenCapaSection' });

// Cada alínea da Capa e cada tarefa/requisito por concluir é uma pendência; atrasada → crítico.
export default function capa(data, { d, today }) {
  return d.capa
    .filter((row) => !row.completed && row.state !== 'Não aplicável')
    .map((row) => {
      const prazo = day(row.due);
      const texto = row.handledBy === 'Cliente' ? `${row.label} · Cliente` : row.label;
      return P(texto, prazo && prazo < today ? 'critico' : 'atencao', prazo, { ref: row.key });
    });
}
