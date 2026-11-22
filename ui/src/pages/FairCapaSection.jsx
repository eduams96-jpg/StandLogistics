import { useState } from 'react';
import { ClipboardCheck, ChevronDown, ChevronRight } from 'lucide-react';
import { QI_CAPA_ITEMS } from '@models/capa-tasks.js';
import { Badge } from '../components/Badge.jsx';

const STATES = ['Pendente', 'Em curso', 'Concluída', 'Não aplicável'];

export function FairCapaSection({ fairId, requirements = [], onUpdateCapa }) {
  const [expanded, setExpanded] = useState(false);

  const byId = new Map();
  for (const r of requirements) {
    if (r.qiCapaId && !r.archived) byId.set(r.qiCapaId, r);
  }

  const rows = QI_CAPA_ITEMS.map((item) => {
    const rec = byId.get(item.id);
    const state = rec?.state || (rec?.completed ? 'Concluída' : 'Pendente');
    const owner = rec?.owner || 'Nós';
    return { item, rec, state, owner };
  });

  const applicable = rows.filter((r) => r.state !== 'Não aplicável');
  const doneCount = applicable.filter((r) => r.state === 'Concluída').length;

  const groups = [];
  const gMap = new Map();
  for (const row of rows) {
    if (!gMap.has(row.item.group)) {
      const g = { name: row.item.group, items: [] };
      gMap.set(row.item.group, g);
      groups.push(g);
    }
    gMap.get(row.item.group).items.push(row);
  }

  return (
    <section className="border-b border-zinc-100">
      <div
        onClick={() => setExpanded((v) => !v)}
        className="px-6 py-3 bg-zinc-50/60 border-b border-zinc-100 flex items-center justify-between gap-3 cursor-pointer hover:bg-zinc-100/60 transition-colors"
      >
        <div className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900">
          {expanded ? (
            <ChevronDown className="w-4 h-4 text-zinc-400" />
          ) : (
            <ChevronRight className="w-4 h-4 text-zinc-400" />
          )}
          <ClipboardCheck className="w-4 h-4 text-zinc-500" strokeWidth={1.75} />
          <span>Capa Operacional</span>
          <Badge tone={doneCount === applicable.length && applicable.length > 0 ? 'ok' : 'warn'}>
            {doneCount}/{applicable.length} concluídas
          </Badge>
        </div>
        <span className="text-[11.5px] text-zinc-400">{expanded ? 'Recolher' : 'Ver 19 alíneas'}</span>
      </div>

      {expanded && (
        <div className="divide-y divide-zinc-100">
          {groups.map((g) => (
            <div key={g.name}>
              <div className="px-6 py-1.5 bg-zinc-50/40 text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                {g.name}
              </div>
              <div className="divide-y divide-zinc-100/80">
                {g.items.map(({ item, rec, state, owner }) => (
                  <div
                    key={item.id}
                    className="px-6 py-2 flex items-center justify-between gap-3 hover:bg-zinc-50/70 text-[12.5px]"
                  >
                    <span
                      className={`flex-1 min-w-0 ${
                        state === 'Concluída'
                          ? 'line-through text-zinc-400'
                          : state === 'Não aplicável'
                            ? 'text-zinc-400 italic'
                            : 'text-zinc-800'
                      }`}
                    >
                      {item.label}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={owner}
                        onChange={(e) => onUpdateCapa(item, rec, { owner: e.target.value, state })}
                        className="border border-zinc-200 rounded-md px-1.5 py-0.5 text-[11.5px] text-zinc-600 bg-white outline-none"
                      >
                        <option value="Nós">Nós</option>
                        <option value="Cliente">Cliente</option>
                      </select>
                      <select
                        value={state}
                        onChange={(e) => onUpdateCapa(item, rec, { state: e.target.value, owner })}
                        className={`border rounded-md px-2 py-0.5 text-[11.5px] font-medium outline-none ${
                          state === 'Concluída'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : state === 'Em curso'
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : state === 'Não aplicável'
                                ? 'border-zinc-200 bg-zinc-50 text-zinc-400'
                                : 'border-zinc-200 bg-white text-zinc-700'
                        }`}
                      >
                        {STATES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
