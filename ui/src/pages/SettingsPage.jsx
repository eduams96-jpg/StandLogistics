import { useEffect, useState, useCallback } from 'react';
import { HardDrive, ShieldCheck, ExternalLink, RefreshCw, CheckCircle2 } from 'lucide-react';
import { api, fmtDate } from '../lib/api.js';
import { Badge } from '../components/Badge.jsx';

export function SettingsPage() {
  const [health, setHealth] = useState(null);
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      api('/health').catch(() => null),
      api('/backups').catch(() => ({ items: [] })),
    ])
      .then(([h, b]) => {
        setHealth(h);
        setBackups(b?.items || []);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleBackup() {
    setCreating(true);
    setMsg('');
    try {
      await api('/backup', { method: 'POST' });
      setMsg('Backup criado e verificado com sucesso.');
      load();
    } catch (e) {
      setMsg(`Erro ao criar backup: ${e.message}`);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex-1 overflow-y-auto divide-y divide-zinc-100">
      {/* System summary */}
      <section className="px-6 py-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-[14px] font-semibold text-zinc-900">Sistema & Rede</h2>
            <p className="text-[12px] text-zinc-500 mt-0.5">Estado do servidor local, base de dados e versão ativa.</p>
          </div>
          {health?.version && <Badge tone="info">{health.version}</Badge>}
        </div>

        <div className="mt-4 grid grid-cols-3 border border-zinc-200/80 rounded-lg divide-x divide-zinc-200/80 bg-zinc-50/40">
          <div className="px-4 py-3">
            <div className="text-[11px] text-zinc-500">Base de Dados</div>
            <div className="text-[13.5px] font-semibold text-zinc-900 mt-0.5 uppercase">
              {health?.database || 'SQLite'}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] text-zinc-500">Modo</div>
            <div className="text-[13.5px] font-semibold text-zinc-900 mt-0.5">
              {health?.desktop ? 'Desktop Local' : 'Servidor Rede'}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] text-zinc-500">Armazenamento</div>
            <div className="text-[13.5px] font-semibold text-zinc-900 mt-0.5">Ficheiros locais</div>
          </div>
        </div>

        {(health?.network || []).length > 0 && (
          <div className="mt-3 text-[12px] text-zinc-500 flex flex-wrap items-center gap-2">
            <span>Endereços na rede local:</span>
            {health.network.map((u) => (
              <code key={u} className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-800 text-[11.5px]">
                {u}
              </code>
            ))}
          </div>
        )}
      </section>

      {/* Backups */}
      <section className="px-6 py-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <HardDrive className="w-4 h-4 text-zinc-500" />
            <div>
              <h2 className="text-[14px] font-semibold text-zinc-900">Cópias de Segurança (Backups)</h2>
              <p className="text-[12px] text-zinc-500">Backups automáticos diários verificados por integridade.</p>
            </div>
          </div>
          <button
            type="button"
            disabled={creating}
            onClick={handleBackup}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 text-white text-[12px] font-medium hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${creating ? 'animate-spin' : ''}`} />
            {creating ? 'A criar…' : 'Criar Backup Agora'}
          </button>
        </div>

        {msg && (
          <div className="mt-3 px-3 py-2 rounded-md bg-emerald-50 border border-emerald-200/70 text-[12px] text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {msg}
          </div>
        )}

        <div className="mt-4 border border-zinc-200/80 rounded-lg overflow-hidden">
          {loading ? (
            <div className="p-4 text-[12px] text-zinc-400">A carregar backups…</div>
          ) : !backups.length ? (
            <div className="p-4 text-[12px] text-zinc-400">Ainda não existem backups registados.</div>
          ) : (
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-zinc-50 border-b border-zinc-200/70 text-[11px] text-zinc-500">
                <tr>
                  <th className="py-2 pl-4 font-medium">Backup</th>
                  <th className="py-2 px-3 font-medium">Motivo</th>
                  <th className="py-2 px-3 font-medium">Data</th>
                  <th className="py-2 pr-4 font-medium text-right">Tamanho</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {backups.slice(0, 10).map((b) => (
                  <tr key={b.name} className="hover:bg-zinc-50/70">
                    <td className="py-2 pl-4 font-medium text-zinc-800 tabular-nums">{b.name}</td>
                    <td className="py-2 px-3 text-zinc-500">{b.reason || 'auto'}</td>
                    <td className="py-2 px-3 text-zinc-500 tabular-nums">{fmtDate(b.createdAt)}</td>
                    <td className="py-2 pr-4 text-right text-zinc-600 tabular-nums">
                      {b.sizeBytes ? `${Math.round(b.sizeBytes / 1024)} KB` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Classic fallback */}
      <section className="px-6 py-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-zinc-500" />
          <div>
            <h2 className="text-[13.5px] font-semibold text-zinc-900">Vista Clássica (Legada)</h2>
            <p className="text-[12px] text-zinc-500">
              Acesso opcional à interface anterior para utilitários avançados (SMTP, utilizadores, restauro manual).
            </p>
          </div>
        </div>
        <a
          href="/classic.html"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 text-[12px] font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950"
        >
          Abrir Vista Clássica
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </section>
    </div>
  );
}
