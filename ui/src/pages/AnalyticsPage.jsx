import { useEffect, useState, useMemo } from 'react';
import { BarChart3, TrendingUp, Users, Truck, ShieldCheck, AlertTriangle } from 'lucide-react';
import { api, euro } from '../lib/api.js';
import { computeAnalytics, fairYearOf } from '../lib/analytics-engine.js';
import { Badge } from '../components/Badge.jsx';
import { Avatar } from '../components/Avatar.jsx';

export function AnalyticsPage({ onOpenFair }) {
  const [raw, setRaw] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('exec'); // 'exec' | 'finance' | 'ops'
  const [year, setYear] = useState('all');

  useEffect(() => {
    let alive = true;
    Promise.all([
      api('/records/fair?archived=all').catch(() => ({ items: [] })),
      api('/records/project').catch(() => ({ items: [] })),
      api('/records/budget').catch(() => ({ items: [] })),
      api('/records/cost').catch(() => ({ items: [] })),
      api('/records/fair_team').catch(() => ({ items: [] })),
      api('/records/fair_attendance').catch(() => ({ items: [] })),
      api('/records/fair_transport_doc').catch(() => ({ items: [] })),
      api('/records/travel').catch(() => ({ items: [] })),
      api('/records/truck').catch(() => ({ items: [] })),
      api('/records/occurrence').catch(() => ({ items: [] })),
      api('/records/requirement').catch(() => ({ items: [] })),
      api('/analytics').catch(() => null),
      api('/data-health').catch(() => null),
    ])
      .then(([fairs, projects, budgets, costs, team, attendance, transportDocs, travels, trucks, occurrences, requirements, serverAnalytics, dataHealth]) => {
        if (!alive) return;
        setRaw({
          fairs: fairs.items || [],
          projects: projects.items || [],
          budgets: budgets.items || [],
          costs: costs.items || [],
          team: team.items || [],
          attendance: attendance.items || [],
          transportDocs: transportDocs.items || [],
          travels: travels.items || [],
          trucks: trucks.items || [],
          occurrences: occurrences.items || [],
          requirements: requirements.items || [],
          serverAnalytics,
          dataHealth,
        });
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const years = useMemo(() => {
    if (!raw) return [];
    const s = new Set(raw.fairs.map(fairYearOf).filter(Boolean));
    return [...s].sort().reverse();
  }, [raw]);

  const data = useMemo(() => (raw ? computeAnalytics({ ...raw, year }) : null), [raw, year]);

  if (loading || !data) {
    return <div className="p-8 text-zinc-400 text-[12.5px]">A calcular métricas e análises…</div>;
  }

  const { summary, months, fairRows, categories, suppliers, byCountry, teamStats, topBottlenecks } = data;
  const maxMonthVal = Math.max(1, ...months.map((m) => Math.max(m.budget, m.spent)));
  const maxMonthPeople = Math.max(1, ...months.map((m) => m.people));
  const maxCatVal = Math.max(1, ...categories.map((c) => Math.max(c.budgeted, c.spent)));

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Toolbar */}
      <div className="px-5 py-2.5 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-[12.5px]">
          {[
            ['exec', 'Resumo Executivo'],
            ['finance', 'Rentabilidade & Fornecedores'],
            ['ops', 'Equipa, Horas & Operação'],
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
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto divide-y divide-zinc-100">
        {tab === 'exec' && (
          <>
            {/* 4 Executive KPI Cards */}
            <div className="grid grid-cols-4 divide-x divide-zinc-100 bg-zinc-50/40">
              <div className="px-6 py-4">
                <div className="text-[11px] text-zinc-500">Gasto Total ({summary.fairsCount} feiras)</div>
                <div className="text-[18px] font-semibold tabular-nums text-zinc-950 mt-0.5">
                  {euro(summary.totalSpent)}
                </div>
                <div className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                  Orçamentado: {euro(summary.totalBudget)}
                </div>
              </div>
              <div className="px-6 py-4">
                <div className="text-[11px] text-zinc-500">Custo Médio / m²</div>
                <div className="text-[18px] font-semibold tabular-nums text-zinc-950 mt-0.5">
                  {summary.avgCostPerM2 !== null ? `${euro(summary.avgCostPerM2)}/m²` : '—'}
                </div>
                <div className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                  {summary.totalArea > 0 ? `${summary.totalArea} m² totais` : 'Define m² nos projetos'}
                </div>
              </div>
              <div className="px-6 py-4">
                <div className="text-[11px] text-zinc-500">
                  {summary.grossMarginPct !== null ? 'Margem Bruta Real' : 'Desvio Orçamental'}
                </div>
                <div
                  className={`text-[18px] font-semibold tabular-nums mt-0.5 ${
                    summary.grossMarginPct !== null
                      ? summary.grossMarginPct >= 18
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                      : (summary.avgVariancePct || 0) > 5
                        ? 'text-red-600'
                        : 'text-emerald-700'
                  }`}
                >
                  {summary.grossMarginPct !== null
                    ? `${summary.grossMarginPct.toFixed(1)}%`
                    : summary.avgVariancePct !== null
                      ? `${summary.avgVariancePct > 0 ? '+' : ''}${summary.avgVariancePct.toFixed(1)}%`
                      : '—'}
                </div>
                <div className="text-[11px] text-zinc-500 mt-1">
                  {summary.grossMarginPct !== null ? `Venda: ${euro(summary.totalSale)}` : 'Meta: < +5%'}
                </div>
              </div>
              <div className="px-6 py-4">
                <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-zinc-400" /> Saúde dos Dados
                </div>
                <div className="text-[18px] font-semibold tabular-nums text-zinc-950 mt-0.5">
                  {summary.healthScore !== null ? `${summary.healthScore}/100` : '—'}
                </div>
                <div className="text-[11px] text-zinc-500 mt-1">Completude da base SQLite</div>
              </div>
            </div>

            {/* Monthly Bar Chart: Budget vs Spent */}
            <section className="px-6 py-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-[13.5px] font-semibold text-zinc-900">Evolução Mensal (Orçamentado vs. Gasto)</h2>
                  <p className="text-[11.5px] text-zinc-500">Distribuição financeira por mês de realização das feiras.</p>
                </div>
                <div className="flex items-center gap-4 text-[11px] text-zinc-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-zinc-200" /> Orçamentado
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-zinc-900" /> Gasto
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-12 gap-2 items-end h-40 pt-4">
                {months.map((m) => (
                  <div key={m.month} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <div className="w-full flex items-end justify-center gap-1 flex-1">
                      <div
                        className="w-3 rounded-t bg-zinc-200 transition-all"
                        style={{ height: `${Math.max(m.budget > 0 ? 6 : 0, (m.budget / maxMonthVal) * 100)}%` }}
                        title={`Orçamentado ${m.label}: ${euro(m.budget)}`}
                      />
                      <div
                        className="w-3 rounded-t bg-zinc-900 transition-all"
                        style={{ height: `${Math.max(m.spent > 0 ? 6 : 0, (m.spent / maxMonthVal) * 100)}%` }}
                        title={`Gasto ${m.label}: ${euro(m.spent)}`}
                      />
                    </div>
                    <span className="text-[10.5px] text-zinc-500">{m.label}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Operational Efficiency Strip */}
            <section className="grid grid-cols-3 divide-x divide-zinc-100">
              <div className="px-6 py-4">
                <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                  Poupança em Cotações de Frete
                </div>
                <div className="text-[16px] font-semibold tabular-nums text-emerald-700 mt-1">
                  {euro(summary.quoteSavings)}
                </div>
                <div className="text-[11.5px] text-zinc-500 mt-0.5">
                  {summary.awardedQuotesCount > 0
                    ? `Baseado em ${summary.awardedQuotesCount} adjudicação(ões) comparadas`
                    : 'Regista 2+ cotações por feira para medir poupança'}
                </div>
              </div>
              <div className="px-6 py-4">
                <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                  Rácio Frete / Custo Total
                </div>
                <div
                  className={`text-[16px] font-semibold tabular-nums mt-1 ${
                    summary.freightRatioPct > 20 ? 'text-amber-700' : 'text-zinc-900'
                  }`}
                >
                  {summary.freightRatioPct.toFixed(1)}%
                </div>
                <div className="text-[11.5px] text-zinc-500 mt-0.5">Referência saudável: abaixo de 18–20%</div>
              </div>
              <div className="px-6 py-4">
                <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                  Antecedência Média de Reserva
                </div>
                <div className="text-[16px] font-semibold tabular-nums text-zinc-900 mt-1">
                  {summary.avgLeadDays !== null ? `D-${summary.avgLeadDays} dias` : '—'}
                </div>
                <div className="text-[11.5px] text-zinc-500 mt-0.5">Dias antes da montagem (camiões e viagens)</div>
              </div>
            </section>
          </>
        )}

        {tab === 'finance' && (
          <>
            {/* Per-Fair Profitability & €/m² */}
            <section>
              <div className="px-6 py-3 bg-zinc-50/60 border-b border-zinc-100 text-[13px] font-semibold text-zinc-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-zinc-500" />
                Rentabilidade & Custo por m² por Feira
              </div>
              {!fairRows.length ? (
                <div className="px-6 py-8 text-[12.5px] text-zinc-400">Sem feiras neste período.</div>
              ) : (
                <table className="w-full text-left border-collapse text-[12.5px] tabular-nums">
                  <thead className="text-[11px] text-zinc-400 border-b border-zinc-100">
                    <tr>
                      <th className="py-2 pl-6 font-medium">Feira</th>
                      <th className="py-2 px-3 text-right font-medium">Área</th>
                      <th className="py-2 px-3 text-right font-medium">Venda</th>
                      <th className="py-2 px-3 text-right font-medium">Orçamentado</th>
                      <th className="py-2 px-3 text-right font-medium">Real</th>
                      <th className="py-2 px-3 text-right font-medium">€/m²</th>
                      <th className="py-2 pr-6 text-right font-medium">Margem / Desvio</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {fairRows.map((r) => (
                      <tr
                        key={r.fair.id}
                        onClick={() => onOpenFair(r.fair.id)}
                        className="hover:bg-zinc-50/90 cursor-pointer"
                      >
                        <td className="py-2.5 pl-6 font-medium text-zinc-900">
                          <div className="flex items-center gap-2">
                            <Avatar name={r.fair.name} shape="square" />
                            <span>{r.fair.name}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right text-zinc-600">{r.areaM2 ? `${r.areaM2} m²` : '—'}</td>
                        <td className="py-2.5 px-3 text-right text-zinc-600">
                          {r.saleValue ? euro(r.saleValue) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right text-zinc-600">{euro(r.budgeted)}</td>
                        <td className="py-2.5 px-3 text-right font-medium text-zinc-900">{euro(r.spent)}</td>
                        <td className="py-2.5 px-3 text-right text-zinc-700">
                          {r.costPerM2 !== null ? `${euro(r.costPerM2)}` : '—'}
                        </td>
                        <td className="py-2.5 pr-6 text-right">
                          {r.grossMarginPct !== null ? (
                            <Badge tone={r.grossMarginPct >= 18 ? 'ok' : 'warn'}>
                              Margem {r.grossMarginPct.toFixed(1)}%
                            </Badge>
                          ) : r.variancePct !== null ? (
                            <Badge tone={r.variancePct > 5 ? 'bad' : 'ok'}>
                              {r.variancePct > 0 ? '+' : ''}
                              {r.variancePct.toFixed(1)}%
                            </Badge>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            {/* Category Breakdown + Suppliers / Country Freight */}
            <div className="grid grid-cols-2 divide-x divide-zinc-100">
              <section className="p-6 space-y-3">
                <div className="text-[13px] font-semibold text-zinc-900 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-zinc-500" />
                  Gasto vs. Orçamento por Rubrica
                </div>
                {!categories.length ? (
                  <div className="text-[12px] text-zinc-400">Sem rubricas registadas.</div>
                ) : (
                  <div className="space-y-3">
                    {categories.map((c) => (
                      <div key={c.category} className="space-y-1">
                        <div className="flex justify-between text-[12px]">
                          <span className="font-medium text-zinc-800">{c.category}</span>
                          <span className="tabular-nums text-zinc-600">
                            <b>{euro(c.spent)}</b> / {euro(c.budgeted)}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-zinc-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${c.spent > c.budgeted && c.budgeted > 0 ? 'bg-red-500' : 'bg-zinc-900'}`}
                            style={{ width: `${Math.min(100, (c.spent / maxCatVal) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="p-6 space-y-5">
                <div className="space-y-2.5">
                  <div className="text-[13px] font-semibold text-zinc-900">Top Fornecedores</div>
                  {!suppliers.length ? (
                    <div className="text-[12px] text-zinc-400">Sem fornecedores faturados.</div>
                  ) : (
                    <div className="divide-y divide-zinc-100 text-[12px]">
                      {suppliers.slice(0, 6).map((s) => (
                        <div key={s.name} className="py-2 flex items-center justify-between gap-2">
                          <span className="font-medium text-zinc-800 truncate">{s.name}</span>
                          <div className="flex items-center gap-2 shrink-0 tabular-nums">
                            <span className="text-zinc-500">{s.sharePct.toFixed(0)}%</span>
                            <b className="text-zinc-900">{euro(s.total)}</b>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {byCountry.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-zinc-100">
                    <div className="text-[13px] font-semibold text-zinc-900 flex items-center gap-2">
                      <Truck className="w-4 h-4 text-zinc-500" />
                      Frete Médio por País / Destino
                    </div>
                    <div className="divide-y divide-zinc-100 text-[12px]">
                      {byCountry.map((c) => (
                        <div key={c.country} className="py-1.5 flex items-center justify-between">
                          <span className="text-zinc-700">
                            {c.country} <span className="text-zinc-400">({c.fairs} feiras)</span>
                          </span>
                          <b className="tabular-nums text-zinc-900">{euro(c.avgFreight)}</b>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </>
        )}

        {tab === 'ops' && (
          <>
            {/* 4 Crew & Ops KPIs */}
            <div className="grid grid-cols-4 divide-x divide-zinc-100 bg-zinc-50/40">
              <div className="px-6 py-4">
                <div className="text-[11px] text-zinc-500">Taxa de Horas Extra</div>
                <div
                  className={`text-[18px] font-semibold tabular-nums mt-0.5 ${
                    teamStats.overtimeRatePct > 15 ? 'text-red-600' : 'text-zinc-950'
                  }`}
                >
                  {teamStats.overtimeRatePct.toFixed(1)}%
                </div>
                <div className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                  {teamStats.extraHours.toFixed(1)}h extra de {teamStats.totalHours.toFixed(1)}h totais
                </div>
              </div>
              <div className="px-6 py-4">
                <div className="text-[11px] text-zinc-500">Peso de Subcontratados</div>
                <div className="text-[18px] font-semibold tabular-nums text-zinc-950 mt-0.5">
                  {teamStats.subRatioPct.toFixed(1)}%
                </div>
                <div className="text-[11px] text-zinc-500 mt-1">Das horas registadas em obra</div>
              </div>
              <div className="px-6 py-4">
                <div className="text-[11px] text-zinc-500">Produtividade Média</div>
                <div className="text-[18px] font-semibold tabular-nums text-zinc-950 mt-0.5">
                  {teamStats.m2PerPersonDay !== null ? `${teamStats.m2PerPersonDay.toFixed(1)} m²` : '—'}
                </div>
                <div className="text-[11px] text-zinc-500 mt-1">m² montados por homem-dia</div>
              </div>
              <div className="px-6 py-4">
                <div className="text-[11px] text-zinc-500">Ocorrências Registadas</div>
                <div className="text-[18px] font-semibold tabular-nums text-zinc-950 mt-0.5">
                  {teamStats.occurrencesCount}
                </div>
                <div className="text-[11px] text-zinc-500 mt-1">
                  {teamStats.criticalOccurrences} crítica(s) / alta(s)
                </div>
              </div>
            </div>

            {/* Monthly Team Load */}
            <section className="px-6 py-5">
              <div className="text-[13.5px] font-semibold text-zinc-900 flex items-center gap-2 mb-1">
                <Users className="w-4 h-4 text-zinc-500" />
                Mapa de Carga Mensal (Pessoas Alocadas)
              </div>
              <p className="text-[11.5px] text-zinc-500 mb-4">
                Permite antecipar meses de pico de equipa e feiras simultâneas.
              </p>
              <div className="grid grid-cols-12 gap-2 items-end h-32">
                {months.map((m) => (
                  <div key={m.month} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[10px] font-medium text-zinc-600 tabular-nums">
                      {m.people > 0 ? m.people : ''}
                    </span>
                    <div className="w-full flex items-end justify-center flex-1">
                      <div
                        className="w-5 rounded-t bg-sky-500/80 transition-all"
                        style={{ height: `${Math.max(m.people > 0 ? 10 : 0, (m.people / maxMonthPeople) * 100)}%` }}
                        title={`${m.label}: ${m.people} alocações em ${m.fairs} feira(s)`}
                      />
                    </div>
                    <span className="text-[10.5px] text-zinc-500">{m.label}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Top Capa Bottlenecks */}
            <section className="px-6 py-5">
              <div className="text-[13.5px] font-semibold text-zinc-900 flex items-center gap-2 mb-3">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Gargalos mais frequentes na Capa Operacional
              </div>
              {!topBottlenecks.length ? (
                <div className="text-[12.5px] text-zinc-400">Sem pendências abertas na Capa.</div>
              ) : (
                <div className="divide-y divide-zinc-100 border border-zinc-200/80 rounded-lg overflow-hidden text-[12.5px]">
                  {topBottlenecks.map((b) => (
                    <div key={b.label} className="px-4 py-2.5 flex items-center justify-between bg-white">
                      <span className="text-zinc-800">{b.label}</span>
                      <Badge tone="warn">Pendente em {b.count} feira(s)</Badge>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
