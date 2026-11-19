import { n, s } from './record-helpers.mjs';
import { issue } from './intelligence-helpers.mjs';

export function checkMoney(c, issues) {
  const { budgets, costs, rfqs, invoices, fm, sm } = c;
  for (const b of budgets.filter((x) => !x.archived)) {
    if (!b.fairId || !fm.has(String(b.fairId)))
      issue(
        issues,
        'high',
        'budget-no-fair',
        'budget',
        b.id,
        'Orçamento sem Feira válida',
        b.category || '',
        { fairId: b.fairId || '' },
      );
    if (!s(b.category))
      issue(
        issues,
        'medium',
        'budget-no-category',
        'budget',
        b.id,
        'Linha de orçamento sem categoria',
        'A categoria é necessária para análise.',
        { fairId: b.fairId || '' },
      );
    if (n(b.amount) <= 0)
      issue(
        issues,
        'low',
        'budget-zero',
        'budget',
        b.id,
        `${b.category || 'Orçamento'} · valor zero`,
        'Confirma se a linha deve existir.',
        { fairId: b.fairId || '' },
      );
  }
  for (const c of costs.filter((x) => !x.archived)) {
    if (!c.fairId || !fm.has(String(c.fairId)))
      issue(
        issues,
        'high',
        'cost-no-fair',
        'cost',
        c.id,
        'Custo sem Feira válida',
        c.description || c.category || '',
        { fairId: c.fairId || '' },
      );
    if (!s(c.category))
      issue(issues, 'medium', 'cost-no-category', 'cost', c.id, 'Custo sem categoria', c.description || '', {
        fairId: c.fairId || '',
      });
    if (n(c.amount) <= 0)
      issue(
        issues,
        'medium',
        'cost-zero',
        'cost',
        c.id,
        `${c.description || c.category || 'Custo'} · valor inválido`,
        String(c.amount ?? ''),
        { fairId: c.fairId || '' },
      );
    if (c.supplierId && !sm.has(String(c.supplierId)))
      issue(
        issues,
        'medium',
        'cost-bad-supplier',
        'cost',
        c.id,
        'Custo ligado a fornecedor inexistente',
        c.description || '',
        { fairId: c.fairId || '' },
      );
  }
  for (const r of rfqs.filter((x) => !x.archived)) {
    if (!r.fairId || !fm.has(String(r.fairId)))
      issue(
        issues,
        'high',
        'rfq-no-fair',
        'rfq',
        r.id,
        `${r.service || 'RFQ'} · Feira inválida`,
        'Pedido sem Feira existente.',
        { fairId: r.fairId || '' },
      );
    if (!s(r.service))
      issue(
        issues,
        'medium',
        'rfq-no-service',
        'rfq',
        r.id,
        'RFQ sem serviço',
        'Indica o objeto do pedido.',
        { fairId: r.fairId || '' },
      );
  }
  for (const inv of invoices.filter((x) => !x.archived)) {
    if (inv.fairId && !fm.has(String(inv.fairId)))
      issue(
        issues,
        'high',
        'invoice-bad-fair',
        'invoice',
        inv.id,
        `${inv.number || 'Fatura'} · Feira inválida`,
        'A relação com a Feira não é válida.',
        { fairId: inv.fairId || '' },
      );
    if (!s(inv.number))
      issue(
        issues,
        'medium',
        'invoice-no-number',
        'invoice',
        inv.id,
        'Fatura sem número',
        'Regista o número/referência.',
        { fairId: inv.fairId || '' },
      );
    if (n(inv.amount) <= 0)
      issue(
        issues,
        'medium',
        'invoice-zero',
        'invoice',
        inv.id,
        `${inv.number || 'Fatura'} · valor inválido`,
        String(inv.amount ?? ''),
        { fairId: inv.fairId || '' },
      );
  }
}
