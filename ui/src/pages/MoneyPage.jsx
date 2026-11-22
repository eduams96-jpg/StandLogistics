import { useEffect, useState, useMemo, useCallback } from 'react';
import { Plus, Search, ChevronRight } from 'lucide-react';
import { api, euro } from '../lib/api.js';
import { Badge } from '../components/Badge.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { Drawer } from '../components/Drawer.jsx';
import { Field, Input, Select, DrawerActions } from '../components/FormFields.jsx';

const CATEGORIES = [
  'Camiões',
  'Empilhador',
  'Armazenamento',
  'Antecipações',
  'Porta Paletes Elétrico / Manual Lift',
  'Hotel',
  'Despesas de Mobilidade',
  'Viagens',
  'Outras despesas',
];

export function MoneyPage({ onOpenFair }) {
  const [budgets, setBudgets] = useState([]);
  const [costs, setCosts] = useState([]);
  const [fairs, setFairs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('costs');
  const [q, setQ] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingCost, setEditingCost] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([api('/records/budget'), api('/records/cost'), api('/records/fair?archived=all')])
      .then(([bRes, cRes, fRes]) => {
        setBudgets(bRes.items || []);
        setCosts(cRes.items || []);
        setFairs(fRes.items || []);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const fairMap = useMemo(() => new Map(fairs.map((f) => [f.id, f])), [fairs]);

  const totals = useMemo(() => {
    const orc = budgets.reduce((s, b) => s + Number(b.amount || b.planned || b.plannedAmount || 0), 0);
    const gasto = costs.reduce((s, c) => s + Number(c.amount || 0), 0);
    const pago = costs
      .filter((c) => String(c.status || '').toLowerCase() === 'pago')
      .reduce((s, c) => s + Number(c.amount || 0), 0);
    return { orc, gasto, pago, saldo: orc - gasto };
  }, [budgets, costs]);

  const filteredCosts = useMemo(() => {
    if (!q) return costs;
    const ql = q.toLowerCase();
    return costs.filter((c) => {
      const f = fairMap.get(c.fairId);
      return `${c.category || ''} ${c.supplierName || ''} ${c.description || ''} ${c.invoiceNumber || ''} ${f?.name || ''}`
        .toLowerCase()
        .includes(ql);
    });
  }, [costs, fairMap, q]);

  const filteredBudgets = useMemo(() => {
    if (!q) return budgets;
    const ql = q.toLowerCase();
    return budgets.filter((b) => {
      const f = fairMap.get(b.fairId);
      return `${b.category || ''} ${b.description || ''} ${f?.name || ''}`.toLowerCase().includes(ql);
    });
  }, [budgets, fairMap, q]);

  async function handleSaveCost(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = Object.fromEntries(fd.entries());
    body.amount = Number(body.amount || 0);
    setSaving(true);
    try {
      if (editingCost?.id) {
        await api(`/records/cost/${encodeURIComponent(editingCost.id)}`, { method: 'PATCH', json: body });
      } else {
        await api('/records/cost', { method: 'POST', json: body });
      }
      setDrawerOpen(false);
      setEditingCost(null);
      load();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* 4-column financial summary strip */}
      <div className="grid grid-cols-4 border-b border-zinc-100 divide-x divide-zinc-100 bg-zinc-50/40">
        {[
          ['Orçamentado', euro(totals.orc), 'text-zinc-950'],
          ['Gasto / Comprometido', euro(totals.gasto), 'text-zinc-950'],
          ['Pago', euro(totals.pago), 'text-emerald-700'],
          ['Saldo Global', euro(totals.saldo), totals.saldo < 0 ? 'text-red-600' : 'text-emerald-700'],
        ].map(([lbl, val, cls]) => (
          <div key={lbl} className="px-6 py-3.5">
            <div className="text-[11px] text-zinc-500">{lbl}</div>
            <div className={`text-[17px] font-semibold tabular-nums mt-0.5 ${cls}`}>{val}</div>
          </div>
        ))}
      </div>

      {/* Sub-toolbar */}
      <div className="px-5 py-2.5 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-[12.5px]">
          {[
            ['costs', `Custos & Faturas (${costs.length})`],
            ['budgets', `Orçamentos (${budgets.length})`],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`pb-2.5 -mb-2.5 border-b-2 transition-colors cursor-pointer ${
                tab === k
                  ? 'border-zinc-900 text-zinc-900 font-medium'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filtrar rubrica, fornecedor, feira…"
              className="pl-8 pr-3 py-1 rounded-md border border-zinc-200 bg-zinc-50 text-[12px] focus:bg-white focus:border-zinc-400 outline-none w-60"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingCost(null);
              setDrawerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 text-white text-[12px] font-medium hover:bg-zinc-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Registar Custo
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="p-8 text-zinc-400 text-[12.5px]">A carregar movimentos…</div>
        ) : tab === 'costs' ? (
          !filteredCosts.length ? (
            <div className="p-12 text-center text-zinc-500 text-[13px]">Sem custos registados.</div>
          ) : (
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead className="sticky top-0 bg-zinc-50/95 backdrop-blur-xs border-b border-zinc-200/80 text-[11px] font-medium text-zinc-500">
                <tr>
                  <th className="py-2 pl-5 pr-3">Fornecedor / Descrição</th>
                  <th className="py-2 px-3">Rubrica</th>
                  <th className="py-2 px-3">Feira</th>
                  <th className="py-2 px-3">Fatura</th>
                  <th className="py-2 px-3 text-right">Valor</th>
                  <th className="py-2 px-3">Estado</th>
                  <th className="py-2 pl-3 pr-5 w-8"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredCosts.map((c) => {
                  const fair = fairMap.get(c.fairId);
                  return (
                    <tr
                      key={c.id}
                      onClick={() => {
                        setEditingCost(c);
                        setDrawerOpen(true);
                      }}
                      className="hover:bg-zinc-50/90 cursor-pointer group"
                    >
                      <td className="py-2.5 pl-5 pr-3">
                        <div className="font-medium text-zinc-900">{c.supplierName || c.description || '—'}</div>
                        {c.supplierName && c.description && (
                          <div className="text-[11.5px] text-zinc-500">{c.description}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-zinc-600">{c.category || '—'}</td>
                      <td className="py-2.5 px-3">
                        {fair ? (
                          <div className="flex items-center gap-2">
                            <Avatar name={fair.name} shape="square" />
                            <span className="text-zinc-700">{fair.name}</span>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-zinc-500 tabular-nums">{c.invoiceNumber || '—'}</td>
                      <td className="py-2.5 px-3 text-right font-medium tabular-nums text-zinc-900">
                        {euro(c.amount)}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge tone={String(c.status).toLowerCase() === 'pago' ? 'ok' : 'warn'}>
                          {c.status || 'Pendente'}
                        </Badge>
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right">
                        <ChevronRight className="w-4 h-4 text-zinc-300 group-hover:text-zinc-700 inline" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )
        ) : !filteredBudgets.length ? (
          <div className="p-12 text-center text-zinc-500 text-[13px]">Sem linhas de orçamento.</div>
        ) : (
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead className="sticky top-0 bg-zinc-50/95 backdrop-blur-xs border-b border-zinc-200/80 text-[11px] font-medium text-zinc-500">
              <tr>
                <th className="py-2 pl-5 pr-3">Rubrica</th>
                <th className="py-2 px-3">Descrição</th>
                <th className="py-2 px-3">Feira</th>
                <th className="py-2 pr-5 text-right">Orçamentado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredBudgets.map((b) => {
                const fair = fairMap.get(b.fairId);
                return (
                  <tr
                    key={b.id}
                    onClick={() => b.fairId && onOpenFair(b.fairId)}
                    className="hover:bg-zinc-50/90 cursor-pointer"
                  >
                    <td className="py-2.5 pl-5 pr-3 font-medium text-zinc-900">{b.category || '—'}</td>
                    <td className="py-2.5 px-3 text-zinc-600">{b.description || '—'}</td>
                    <td className="py-2.5 px-3 text-zinc-700">{fair?.name || '—'}</td>
                    <td className="py-2.5 pr-5 text-right font-medium tabular-nums text-zinc-900">
                      {euro(b.amount || b.planned || b.plannedAmount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <Drawer
        open={drawerOpen}
        title={editingCost ? 'Editar Custo / Fatura' : 'Registar Custo / Fatura'}
        onClose={() => {
          setDrawerOpen(false);
          setEditingCost(null);
        }}
      >
        <form key={editingCost?.id || 'new-cost'} onSubmit={handleSaveCost} className="space-y-3">
          <Field label="Feira" required>
            <Select name="fairId" required defaultValue={editingCost?.fairId || fairs[0]?.id || ''}>
              {fairs.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Rubrica" required>
            <Select name="category" defaultValue={editingCost?.category || 'Camiões'}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Fornecedor">
            <Input name="supplierName" defaultValue={editingCost?.supplierName || ''} placeholder="Ex: Transibérica Lda" />
          </Field>
          <Field label="Descrição">
            <Input name="description" defaultValue={editingCost?.description || ''} placeholder="Ex: Fatura transporte ida" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Valor (€)" required>
              <Input type="number" step="0.01" name="amount" required defaultValue={editingCost?.amount ?? ''} placeholder="0.00" />
            </Field>
            <Field label="Nº Fatura">
              <Input name="invoiceNumber" defaultValue={editingCost?.invoiceNumber || ''} placeholder="FT 2026/001" />
            </Field>
          </div>
          <Field label="Estado">
            <Select name="status" defaultValue={editingCost?.status || 'Pendente'}>
              <option value="Pendente">Pendente</option>
              <option value="Aprovado">Aprovado</option>
              <option value="Pago">Pago</option>
            </Select>
          </Field>
          <DrawerActions
            onCancel={() => {
              setDrawerOpen(false);
              setEditingCost(null);
            }}
            saving={saving}
            submitLabel={editingCost ? 'Guardar Alterações' : 'Registar Custo'}
          />
        </form>
      </Drawer>
    </div>
  );
}
