// Critérios da preparação (editor de aplicabilidade da ficha). O cálculo vive no modelo único
// "O que falta": public/modules/fair-status/preparation.js.
import { CRITERIA } from './fair-status/preparation.js';

export const PREPARATION_CRITERIA = CRITERIA.filter((c) => !['eventStart', 'eventEnd'].includes(c.key)).map(
  ({ key, label, peso }) => ({ key, label, weight: peso }),
);
