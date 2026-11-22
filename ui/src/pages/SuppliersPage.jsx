import { useEffect, useState, useMemo, useCallback } from 'react';
import { Plus, Search, Mail, Phone } from 'lucide-react';
import { api } from '../lib/api.js';
import { Badge } from '../components/Badge.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { Drawer } from '../components/Drawer.jsx';
import { Field, Input, Select, Textarea, DrawerActions } from '../components/FormFields.jsx';

export function SuppliersPage() {
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    api('/records/supplier')
      .then((res) => setSuppliers(res.items || []))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!q) return suppliers;
    const ql = q.toLowerCase();
    return suppliers.filter((s) =>
      `${s.name || ''} ${s.category || ''} ${s.contactName || ''} ${s.email || ''} ${s.country || ''}`
        .toLowerCase()
        .includes(ql),
    );
  }, [suppliers, q]);

  async function handleSave(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = Object.fromEntries(fd.entries());
    setSaving(true);
    try {
      if (editing?.id) {
        await api(`/records/supplier/${encodeURIComponent(editing.id)}`, { method: 'PATCH', json: body });
      } else {
        await api('/records/supplier', { method: 'POST', json: body });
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
          <b className="text-zinc-900 tabular-nums">{filtered.length}</b> fornecedores
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filtrar fornecedores…"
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
            Novo Fornecedor
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="p-8 text-zinc-400 text-[12.5px]">A carregar fornecedores…</div>
        ) : !filtered.length ? (
          <div className="p-12 text-center text-zinc-500 text-[13px]">Nenhum fornecedor registado.</div>
        ) : (
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead className="sticky top-0 bg-zinc-50/95 backdrop-blur-xs border-b border-zinc-200/80 text-[11px] font-medium text-zinc-500">
              <tr>
                <th className="py-2 pl-5 pr-3">Fornecedor</th>
                <th className="py-2 px-3">Categoria</th>
                <th className="py-2 px-3">Contacto</th>
                <th className="py-2 px-3">Email</th>
                <th className="py-2 pr-5">Telefone</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filtered.map((s) => (
                <tr
                  key={s.id}
                  onClick={() => {
                    setEditing(s);
                    setDrawerOpen(true);
                  }}
                  className="hover:bg-zinc-50/90 cursor-pointer"
                >
                  <td className="py-2.5 pl-5 pr-3 font-medium text-zinc-900">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={s.name} shape="square" />
                      <span>{s.name}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <Badge tone="muted">{s.category || 'Geral'}</Badge>
                  </td>
                  <td className="py-2.5 px-3 text-zinc-600">{s.contactName || '—'}</td>
                  <td className="py-2.5 px-3 text-zinc-600">
                    {s.email ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-zinc-400" />
                        {s.email}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-2.5 pr-5 text-zinc-600 tabular-nums">
                    {s.phone ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-zinc-400" />
                        {s.phone}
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
        title={editing ? 'Editar Fornecedor' : 'Novo Fornecedor'}
        onClose={() => {
          setDrawerOpen(false);
          setEditing(null);
        }}
      >
        <form key={editing?.id || 'new-supplier'} onSubmit={handleSave} className="space-y-3">
          <Field label="Nome da Empresa" required>
            <Input name="name" required defaultValue={editing?.name || ''} placeholder="Ex: Transibérica Lda" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Categoria">
              <Select name="category" defaultValue={editing?.category || 'Transporte'}>
                <option value="Transporte">Transporte</option>
                <option value="Viagens">Viagens</option>
                <option value="Hotel / Alojamento">Hotel / Alojamento</option>
                <option value="Carpintaria / Produção">Carpintaria / Produção</option>
                <option value="Eletricidade / AV">Eletricidade / AV</option>
                <option value="Outro">Outro</option>
              </Select>
            </Field>
            <Field label="País">
              <Input name="country" defaultValue={editing?.country || ''} placeholder="Portugal" />
            </Field>
          </div>
          <Field label="Pessoa de Contacto">
            <Input name="contactName" defaultValue={editing?.contactName || ''} placeholder="Ex: Ana Martins" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Email">
              <Input type="email" name="email" defaultValue={editing?.email || ''} placeholder="geral@empresa.pt" />
            </Field>
            <Field label="Telefone">
              <Input name="phone" defaultValue={editing?.phone || ''} placeholder="+351 910 000 000" />
            </Field>
          </div>
          <Field label="Notas">
            <Textarea name="notes" rows={2} defaultValue={editing?.notes || ''} />
          </Field>
          <DrawerActions
            onCancel={() => {
              setDrawerOpen(false);
              setEditing(null);
            }}
            saving={saving}
            submitLabel={editing ? 'Guardar Alterações' : 'Criar Fornecedor'}
          />
        </form>
      </Drawer>
    </div>
  );
}
