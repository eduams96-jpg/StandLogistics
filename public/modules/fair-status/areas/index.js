// Registo das regras por área. Cada regra: (data, ctx) → Pendencia[].
export const AREAS = [
  'equipa',
  'transportes',
  'credenciacao',
  'viagens',
  'alojamento',
  'capa',
  'orcamento',
  'documentos',
  'presencas',
  'encerramento',
];

export const AREA_LABELS = {
  equipa: 'Equipa',
  transportes: 'Transportes',
  credenciacao: 'Credenciação',
  viagens: 'Viagens',
  alojamento: 'Alojamento',
  capa: 'Capa & Tarefas',
  orcamento: 'Orçamento',
  documentos: 'Documentação',
  presencas: 'Presenças',
  encerramento: 'Encerramento',
};

export const RULES = {};

// Só para testes: enquanto houver regras de teste, substituem as regras reais.
const testRules = {};
export function registerRule(area, fn) {
  (testRules[area] ??= []).push(fn);
}
export function clearTestRules() {
  for (const k of Object.keys(testRules)) delete testRules[k];
}
export function rulesFor(area) {
  if (Object.keys(testRules).length) return testRules[area] || [];
  return RULES[area] ? [RULES[area]] : [];
}
