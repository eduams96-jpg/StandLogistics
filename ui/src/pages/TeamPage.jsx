import { useEffect, useState, useMemo, useCallback } from 'react';
import { Plus, Search, Phone, Mail } from 'lucide-react';
import { api } from '../lib/api.js';
import { Avatar } from '../components/Avatar.jsx';
import { Badge } from '../components/Badge.jsx';
import { Drawer } from '../components/Drawer.jsx';
import { Field, Input, DrawerActions } from '../components/FormFields.jsx';

export function TeamPage() {
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    api('/records/worker')
      .then((res) => setWorkers(res.items || []))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!q) return workers;
    const ql = q.toLowerCase();
    return workers.filter((w) =>
      `${w.name || ''} ${w.role || ''} ${w.phone || ''} ${w.email || ''}`.toLowerCase().includes(ql),
    );
  }, [workers, q]);

  async function handleSave(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = Object.fromEntries(fd.entries());
    setSaving(true);
    try {
      if (editing?.id) {
        await api(`/records/worker/${encodeURIComponent(editing.id)}`, { method: 'PATCH', json: body });
      } else {
        await api('/records/worker', { method: 'POST', json: body });
      }
      setDrawerOpen(false);
      setEditing(null);
      load();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-5 py-2.5 border-b border-zinc-100 flex items-center justify-between gap-3">
        <div className="text-[12.5px] text-zinc-500">
          <b className="text-zinc-900 tabular-nums">{filtered.length}</b> colaboradores
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filtrar equipa…"
              className="pl-8 pr-3 py-1 rounded-md border border-zinc-200 bg-zinc-50 text-[12px] focus:bg-white focus:border-zinc-400 outline-none w-56"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setDrawerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 text-white text-[12px] font-medium hover:bg-zinc-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo Colaborador
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="p-8 text-zinc-400 text-[12.5px]">A carregar equipa…</div>
        ) : !filtered.length ? (
          <div className="p-12 text-center text-zinc-500 text-[13px]">Nenhum colaborador registado.</div>
        ) : (
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead className="sticky top-0 bg-zinc-50/95 backdrop-blur-xs border-b border-zinc-200/80 text-[11px] font-medium text-zinc-500">
              <tr>
                <th className="py-2 pl-5 pr-3">Colaborador</th>
                <th className="py-2 px-3">Função</th>
                <th className="py-2 px-3">Telefone</th>
                <th className="py-2 pr-5">Email</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filtered.map((w) => (
                <tr
                  key={w.id}
                  onClick={() => {
                    setEditing(w);
                    setDrawerOpen(true);
                  }}
                  className="hover:bg-zinc-50/90 cursor-pointer"
                >
                  <td className="py-2.5 pl-5 pr-3 font-medium text-zinc-900">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={w.name} />
                      <span>{w.name}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <Badge tone="muted">{w.role || 'Técnico'}</Badge>
                  </td>
                  <td className="py-2.5 px-3 text-zinc-600 tabular-nums">
                    {w.phone ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-zinc-400" />
                        {w.phone}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-2.5 pr-5 text-zinc-600">
                    {w.email ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-zinc-400" />
                        {w.email}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Drawer
        open={drawerOpen}
        title={editing ? 'Editar Colaborador' : 'Novo Colaborador'}
        onClose={() => {
          setDrawerOpen(false);
          setEditing(null);
        }}
      >
        <form key={editing?.id || 'new-worker'} onSubmit={handleSave} className="space-y-3">
          <Field label="Nome Completo" required>
            <Input name="name" required defaultValue={editing?.name || ''} placeholder="Ex: Ricardo Silva" />
          </Field>
          <Field label="Função / Especialidade">
            <Input name="role" defaultValue={editing?.role || ''} placeholder="Ex: Chefe de Montagem" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Telefone">
              <Input name="phone" defaultValue={editing?.phone || ''} placeholder="+351 912 345 678" />
            </Field>
            <Field label="Email">
              <Input type="email" name="email" defaultValue={editing?.email || ''} placeholder="ricardo@empresa.pt" />
            </Field>
          </div>
          <DrawerActions
            onCancel={() => {
              setDrawerOpen(false);
              setEditing(null);
            }}
            saving={saving}
            submitLabel={editing ? 'Guardar Alterações' : 'Adicionar Colaborador'}
          />
        </form>
      </Drawer>
    </div>
  );
}
