// Registo das regras por área. Cada regra: (data, ctx) → Pendencia[], com ctx = { today, fase, d: derive(data) }.
import equipa from './equipa.js';
import transportes from './transportes.js';
import credenciacao from './credenciacao.js';
import viagens from './viagens.js';
import alojamento from './alojamento.js';
import capa from './capa.js';
import orcamento from './orcamento.js';
import documentos from './documentos.js';
import presencas from './presencas.js';
import encerramento from './encerramento.js';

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

export const RULES = {
  equipa,
  transportes,
  credenciacao,
  viagens,
  alojamento,
  capa,
  orcamento,
  documentos,
  presencas,
  encerramento,
};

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
