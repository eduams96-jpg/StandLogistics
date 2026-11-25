// Única definição de feira ativa (browser e servidor).
export const INACTIVE_FAIR_STATES = ['Concluída', 'Concluído', 'Fechada', 'Cancelada'];
export const isActiveFair = (f) =>
  Boolean(f && !f.archived && !f.isClosed && !INACTIVE_FAIR_STATES.includes(f.state));
