// v0.40.1: correções da Feira. Ficam aqui as funções puras; o resto é verificado no ecrã ou na API:
// Modelos fora do menu e atalho em Feiras, campos de data/hora por fase, editor simples na Feira, hora na
// cronologia, Dossier abre a janela no clique, Gerir equipa, custo com categorias do orçamento e envio de
// ficheiros em binário → e2e ui-contracts; data sem hora não ganha 00:00 → e2e create-fair; Feiras por configurar
// no Command Center → ui-workspaces-v03930; estilos das fases → css-bundle-smoke. score=100: detalhe (text-tests.md).
import assert from 'node:assert/strict';
import { staffingNeedsEditorHtml } from '../public/modules/staffing-planning.js';

// Necessidades simples de Feira não mostram qualificações/certificações.
const simple = staffingNeedsEditorHtml(
  [{ role: 'Montagem', required: 2, skills: ['PEMP'], certifications: ['SST'] }],
  { simple: true },
);
assert.ok(simple.includes('Função') && simple.includes('N.º'), 'editor simples perdeu função/quantidade');
assert.ok(
  !simple.includes('Competências obrigatórias'),
  'editor simples ainda mostra competências obrigatórias',
);
assert.ok(
  !simple.includes('Certificações obrigatórias'),
  'editor simples ainda mostra certificações obrigatórias',
);
assert.ok(
  !simple.includes('data-staff-skills') && !simple.includes('data-staff-certs'),
  'editor simples ainda cria inputs avançados',
);
console.log('fair corrections v0.40.1 smoke: ok');
