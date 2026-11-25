// Estados do passe de acesso (credenciais) de um membro da equipa. Puro: browser e servidor.
export const BADGE_STATUSES = [
  'Por pedir',
  'Pedido',
  'Submetido no Portal',
  'Emitido / Entregue',
  'Não aplicável',
];

// Emitido ou não aplicável conta como tratado (regra do "O que falta").
export const badgeDone = (status) => /emitid|não aplic/i.test(String(status ?? ''));
