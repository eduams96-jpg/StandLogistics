import { useEffect, useState, useMemo, useCallback } from 'react';
import { Plus, Search, ChevronRight, Download } from 'lucide-react';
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

function fairYear(f) {
  const s = String(f?.eventStart || f?.buildStart || '').slice(0, 4);
  return /^\d{4}$/.test(s) ? s : '';
}

export function MoneyPage({ onOpenFair }) {
  const [budgets, setBudgets] = useState([]);
  const [costs, setCosts] = useState([]);
  const [fairs, setFairs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('costs'); // 'costs' | 'budgets' | 'compare'
  const [year, setYear] = useState('all');
  const [q, setQ] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingCost, setEditingCost] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    Promise.all([api('/records/budget'), api('/records/cost'), api('/records/fair?archived=all')])
      .then(([bRes, cRes, fRes]) => {
        setBudgets(bRes.items || []);
        setCosts(cRes.items || []);
        setFairs(fRes.items || []);
      })
      .catch((error) => setError(error.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const fairMap = useMemo(() => new Map(fairs.map((f) => [f.id, f])), [fairs]);

  const years = useMemo(() => {
    const s = new Set();
    for (const f of fairs) {
      const y = fairYear(f);
      if (y) s.add(y);
    }
    return [...s].sort().reverse();
  }, [fairs]);

  const matchesYear = useCallback(
    (fairId) => {
      if (year === 'all') return true;
      const f = fairMap.get(fairId);
      return fairYear(f) === year;
    },
    [year, fairMap],
  );

  const yearBudgets = useMemo(() => budgets.filter((b) => matchesYear(b.fairId)), [budgets, matchesYear]);
  const yearCosts = useMemo(() => costs.filter((c) => matchesYear(c.fairId)), [costs, matchesYear]);

  const totals = useMemo(() => {
    const orc = yearBudgets.reduce((s, b) => s + Number(b.amount ?? b.planned ?? b.plannedAmount ?? 0), 0);
    const gasto = yearCosts.reduce((s, c) => s + Number(c.amount || 0), 0);
    const pago = yearCosts
      .filter((c) => String(c.status || '').toLowerCase() === 'pago')
      .reduce((s, c) => s + Number(c.amount || 0), 0);
    return { orc, gasto, pago, saldo: orc - gasto };
  }, [yearBudgets, yearCosts]);

  const filteredCosts = useMemo(() => {
    if (!q) return yearCosts;
    const ql = q.toLowerCase();
    return yearCosts.filter((c) => {
      const f = fairMap.get(c.fairId);
      return `${c.category || ''} ${c.supplierName || c.vendor || ''} ${c.description || ''} ${c.invoiceNumber || ''} ${f?.name || ''}`
        .toLowerCase()
        .includes(ql);
    });
  }, [yearCosts, fairMap, q]);

  const filteredBudgets = useMemo(() => {
    if (!q) return yearBudgets;
    const ql = q.toLowerCase();
    return yearBudgets.filter((b) => {
      const f = fairMap.get(b.fairId);
      return `${b.category || ''} ${b.description || ''} ${f?.name || ''}`.toLowerCase().includes(ql);
    });
  }, [yearBudgets, fairMap, q]);

  const comparison = useMemo(() => {
    const byFair = new Map();
    for (const f of fairs) {
      if (f.archived) continue;
      if (year !== 'all' && fairYear(f) !== year) continue;
      if (q && !`${f.name || ''} ${f.city || ''}`.toLowerCase().includes(q.toLowerCase())) continue;
      byFair.set(f.id, { fair: f, orc: 0, gasto: 0, pago: 0 });
    }
    for (const b of yearBudgets) {
      const row = byFair.get(b.fairId);
      if (row) row.orc += Number(b.amount ?? b.planned ?? b.plannedAmount ?? 0);
    }
    for (const c of yearCosts) {
      const row = byFair.get(c.fairId);
      if (row) {
        const amt = Number(c.amount || 0);
        row.gasto += amt;
        if (String(c.status || '').toLowerCase() === 'pago') row.pago += amt;
      }
    }
    return [...byFair.values()]
      .map((r) => ({
        ...r,
        saldo: r.orc - r.gasto,
        pct: r.orc > 0 ? Math.round((r.gasto / r.orc) * 100) : r.gasto > 0 ? 100 : 0,
      }))
      .sort((a, b) => b.gasto + b.orc - (a.gasto + a.orc));
  }, [fairs, yearBudgets, yearCosts, year, q]);

  function exportComparisonCsv() {
    const rows = [['Feira', 'Ano', 'Orçamentado (€)', 'Gasto (€)', 'Pago (€)', 'Saldo (€)', 'Execução (%)']];
    for (const r of comparison) {
      rows.push([
        r.fair.name,
        fairYear(r.fair) || '—',
        r.orc.toFixed(2).replace('.', ','),
        r.gasto.toFixed(2).replace('.', ','),
        r.pago.toFixed(2).replace('.', ','),
        r.saldo.toFixed(2).replace('.', ','),
        `${r.pct}%`,
      ]);
    }
    const csv = '\uFEFF' + rows.map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(';')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `comparativo-financeiro-${year}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleSaveCost(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = Object.fromEntries(fd.entries());
    body.amount = Number(body.amount || 0);
    setSaving(true);
    setError('');
    try {
      if (editingCost?.id) {
        await api(`/records/cost/${encodeURIComponent(editingCost.id)}`, { method: 'PATCH', json: body });
      } else {
        await api('/records/cost', { method: 'POST', json: body });
      }
      setDrawerOpen(false);
      setEditingCost(null);
      load();
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {error && <p role="alert" className="p-3 text-sm text-red-700">{error}</p>}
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
            ['costs', `Custos & Faturas (${yearCosts.length})`],
            ['budgets', `Orçamentos (${yearBudgets.length})`],
            ['compare', `Comparativo por Feira (${comparison.length})`],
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
          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="border border-zinc-200 rounded-md px-2.5 py-1 bg-white text-[12px] text-zinc-700 outline-none"
          >
            <option value="all">Todos os anos</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filtrar rubrica, fornecedor, feira…"
              className="pl-8 pr-3 py-1 rounded-md border border-zinc-200 bg-zinc-50 text-[12px] focus:bg-white focus:border-zinc-400 outline-none w-52"
            />
          </div>
          {tab === 'compare' ? (
            <button
              type="button"
              onClick={exportComparisonCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 bg-white text-zinc-800 text-[12px] font-medium hover:bg-zinc-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar Excel
            </button>
          ) : (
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
          )}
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
                        <div className="font-medium text-zinc-900">{c.supplierName || c.vendor || c.description || '—'}</div>
                        {(c.supplierName || c.vendor) && c.description && (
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
        ) : tab === 'budgets' ? (
          !filteredBudgets.length ? (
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
                        {euro(b.amount ?? b.planned ?? b.plannedAmount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )
        ) : !comparison.length ? (
          <div className="p-12 text-center text-zinc-500 text-[13px]">Sem feiras para comparar.</div>
        ) : (
          <table className="w-full text-left border-collapse text-[12.5px] tabular-nums">
            <thead className="sticky top-0 bg-zinc-50/95 border-b border-zinc-200/80 text-[11px] font-medium text-zinc-500">
              <tr>
                <th className="py-2 pl-5 pr-3">Feira</th>
                <th className="py-2 px-3 text-right">Orçamentado</th>
                <th className="py-2 px-3 text-right">Gasto</th>
                <th className="py-2 px-3 text-right">Pago</th>
                <th className="py-2 px-3 text-right">Saldo</th>
                <th className="py-2 pr-5 text-right">Execução</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {comparison.map((r) => (
                <tr
                  key={r.fair.id}
                  onClick={() => onOpenFair(r.fair.id)}
                  className="hover:bg-zinc-50/90 cursor-pointer"
                >
                  <td className="py-2.5 pl-5 pr-3 font-medium text-zinc-900">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={r.fair.name} shape="square" />
                      <span>{r.fair.name}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right text-zinc-600">{euro(r.orc)}</td>
                  <td className="py-2.5 px-3 text-right font-medium text-zinc-900">{euro(r.gasto)}</td>
                  <td className="py-2.5 px-3 text-right text-emerald-700">{euro(r.pago)}</td>
                  <td
                    className={`py-2.5 px-3 text-right font-medium ${
                      r.saldo < 0 ? 'text-red-600' : r.saldo > 0 ? 'text-emerald-700' : 'text-zinc-400'
                    }`}
                  >
                    {euro(r.saldo)}
                  </td>
                  <td className="py-2.5 pr-5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <div className="w-16 h-1.5 rounded-full bg-zinc-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${r.pct > 100 ? 'bg-red-500' : 'bg-zinc-900'}`}
                          style={{ width: `${Math.min(100, r.pct)}%` }}
                        />
                      </div>
                      <span className={`text-[11.5px] font-medium ${r.pct > 100 ? 'text-red-600' : 'text-zinc-600'}`}>
                        {r.pct}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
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
            <Input name="supplierName" defaultValue={editingCost?.supplierName || editingCost?.vendor || ''} placeholder="Ex: Transibérica Lda" />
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
