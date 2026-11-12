import { maker } from './_make.js';
import { pl } from '../text.js';

const P = maker('documentos', 'preparar', { seccao: 'fairSecDocs', acao: 'fairAddFile' });

export default function documentos(data, { d }) {
  const out = [];
  if (d.docMissing.length) {
    out.push(
      P(`${pl(d.docMissing.length, 'documento obrigatório', 'documentos obrigatórios')} em falta`, 'critico'),
    );
  }
  if (!(data.files || []).length) out.push(P('Sem ficheiros anexados'));
  return out;
}
