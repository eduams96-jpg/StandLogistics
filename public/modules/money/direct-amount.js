// Valores escritos diretamente numa rubrica da feira (Orçamentado / Adjudicado-Gasto) e linhas de orçamento por stand.

// Guarda diretamente o valor Orçamentado ou Gasto/Adjudicado de uma das 8 Rubricas Oficiais na página da Feira
// (aceita também rubricLabel / budgets / costs, que é como a ficha da Feira a chama).
// Devolve { direto, ligadas, abaixo }: abaixo = o valor escrito é menor do que as outras linhas (a direta fica a 0).
export async function saveDirectRubricAmount({
  fairId,
  rubric,
  rubricLabel,
  kind = 'budget',
  amount = 0,
  existingRecords,
  budgets = [],
  costs = [],
  api,
}) {
  rubric = rubric || rubricLabel;
  if (!rubric) throw new Error('rubric_required');
  const num = Math.max(0, Number(amount) || 0);
  const type = kind === 'budget' ? 'budget' : 'cost';
  const pool = existingRecords || (kind === 'budget' ? budgets : costs) || [];
  const matches = pool.filter(
    (x) =>
      !x.archived &&
      String(x.fairId ?? fairId) === String(fairId) &&
      String(x.category || x.rubric || '').trim() === rubric,
  );
  // Só o registo "direto" é editado; custos ligados a camiões/hotéis/viagens e linhas por stand nunca são reescritos.
  const directRec = matches.find((x) => x.isDirectRubricEntry) || null;
  const othersSum = matches.filter((x) => x !== directRec).reduce((s, x) => s + Number(x.amount || 0), 0);
  const targetVal = Math.max(0, Math.round((num - othersSum) * 100) / 100);

  if (directRec) {
    await api(`/records/${type}/${encodeURIComponent(directRec.id)}`, {
      method: 'PATCH',
      json: { ...directRec, category: rubric, amount: targetVal, isDirectRubricEntry: true },
    });
  } else if (targetVal > 0) {
    await api(`/records/${type}`, {
      method: 'POST',
      json: {
        fairId,
        category: rubric,
        description: `${rubric} (Apuramento Direto)`,
        costStage: kind === 'budget' ? undefined : 'Adjudicado',
        amount: targetVal,
        date: new Date().toISOString().slice(0, 10),
        isDirectRubricEntry: true,
      },
    });
  }
  return { direto: targetVal, ligadas: othersSum, abaixo: num + 0.005 < othersSum };
}

// Orçamento de uma rubrica em linhas livres (por stand, geral da feira ou outra descrição); o Orçamentado da rubrica passa a ser a soma.
export function rubricStandLines(budgets = [], fairId, rubric) {
  return (budgets || []).filter(
    (b) =>
      !b.archived &&
      String(b.fairId) === String(fairId) &&
      String(b.category || b.rubric || '').trim() === rubric &&
      b.isStandBudget,
  );
}
