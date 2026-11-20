// Equipa de uma feira: registos `fair_team` duplicados (mesmo trabalhador, mesma feira) contam uma só vez.
// Puro: browser e servidor. É a única regra de deduplicação (ficha, plano de cobertura, capacidade, qualificações).

// Fica o primeiro registo de cada trabalhador (por feira; `perFair: false` quando a lista já é de uma só feira).
// Registos sem trabalhador não se mexem.
export function uniqueTeam(list, { perFair = true } = {}) {
  const seen = new Set();
  return (list || []).filter((t) => {
    if (!t || t.workerId == null || t.workerId === '') return true;
    const key = `${perFair ? (t.fairId ?? '') : ''}|${t.workerId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
