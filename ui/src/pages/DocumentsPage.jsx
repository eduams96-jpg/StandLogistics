import { useEffect, useState, useMemo } from 'react';
import { FileText, Search, Download, ExternalLink, ChevronRight } from 'lucide-react';
import { api, fmtDate } from '../lib/api.js';
import { openAttachment } from '../lib/attachments.js';
import { Avatar } from '../components/Avatar.jsx';

export function DocumentsPage({ onOpenFair }) {
  const [files, setFiles] = useState([]);
  const [fairs, setFairs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([api('/attachments'), api('/records/fair?archived=all')])
      .then(([flRes, fRes]) => {
        if (!alive) return;
        setFiles(flRes.items || flRes.files || []);
        setFairs(fRes.items || []);
      })
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const fairMap = useMemo(() => new Map(fairs.map((f) => [f.id, f])), [fairs]);

  const filtered = useMemo(() => {
    if (!q) return files;
    const ql = q.toLowerCase();
    return files.filter((fl) => {
      const f = fairMap.get(fl.fairId || fl.fair_id || fl.entityId || fl.entity_id);
      return `${fl.originalName || fl.file_name || fl.name || ''} ${fl.category || ''} ${f?.name || ''}`
        .toLowerCase()
        .includes(ql);
    });
  }, [files, fairMap, q]);

  async function openFile(id, inline = true) {
    setError('');
    try {
      await openAttachment(id, { inline });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-5 py-2.5 border-b border-zinc-100 flex items-center justify-between gap-3">
        <div className="text-[12.5px] text-zinc-500">
          <b className="text-zinc-900 tabular-nums">{filtered.length}</b> documentos
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filtrar documentos…"
            className="pl-8 pr-3 py-1 rounded-md border border-zinc-200 bg-zinc-50 text-[12px] focus:bg-white focus:border-zinc-400 outline-none w-56"
          />
        </div>
      </div>

      {error && <div role="alert" className="px-5 py-2 text-sm text-red-700">{error}</div>}
      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="p-8 text-zinc-400 text-[12.5px]">A carregar documentos…</div>
        ) : !filtered.length ? (
          <div className="p-14 text-center space-y-2">
            <FileText className="w-8 h-8 text-zinc-300 mx-auto" strokeWidth={1.5} />
            <div className="text-[13px] text-zinc-500">Sem documentos carregados no sistema.</div>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead className="sticky top-0 bg-zinc-50/95 border-b border-zinc-200/80 text-[11px] font-medium text-zinc-500">
              <tr>
                <th className="py-2 pl-5 pr-3">Ficheiro</th>
                <th className="py-2 px-3">Feira</th>
                <th className="py-2 px-3">Data</th>
                <th className="py-2 px-3 text-right">Tamanho</th>
                <th className="py-2 pl-3 pr-5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filtered.map((fl) => {
                const fairId = fl.fairId || fl.fair_id || (fl.entityType === 'fair' ? fl.entityId : null);
                const fair = fairMap.get(fairId);
                return (
                  <tr
                    key={fl.id}
                    onClick={() => openFile(fl.id)}
                    className="hover:bg-zinc-50/90 cursor-pointer group"
                  >
                    <td className="py-2.5 pl-5 pr-3 font-medium text-zinc-900">
                      <span className="inline-flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-zinc-400" />
                        {fl.originalName || fl.file_name || fl.name}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      {fair ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenFair(fair.id);
                          }}
                          className="inline-flex items-center gap-2 hover:underline cursor-pointer"
                        >
                          <Avatar name={fair.name} shape="square" />
                          <span>{fair.name}</span>
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-500 tabular-nums">{fmtDate(fl.createdAt || fl.created_at)}</td>
                    <td className="py-2.5 px-3 text-right text-zinc-500 tabular-nums">
                      {fl.size ? `${Math.round(fl.size / 1024)} KB` : '—'}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openFile(fl.id);
                        }}
                        title="Abrir"
                        className="p-1 rounded text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer inline-flex"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openFile(fl.id, false);
                        }}
                        title="Descarregar"
                        className="p-1 ml-1 rounded text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer inline-flex"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      {fairId && <ChevronRight className="w-4 h-4 text-zinc-300 group-hover:text-zinc-700 inline ml-1" />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
