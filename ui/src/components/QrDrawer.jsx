import { useEffect, useState, useMemo } from 'react';
import { Copy, Check, ExternalLink } from 'lucide-react';
import { generateQrMatrix, qrToSvg } from '@models/qr-share.js';
import { api } from '../lib/api.js';
import { Drawer } from './Drawer.jsx';

export function QrDrawer({ open, fairId = '', fairName = '', onClose }) {
  const [bases, setBases] = useState([]);
  const [selectedBase, setSelectedBase] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const fallback = window.location.origin;
    api('/network')
      .then((res) => {
        const list = [...(res?.lan || []), ...(res?.tailscale || []), res?.local || fallback].filter(Boolean);
        const unique = [...new Set(list)];
        setBases(unique);
        setSelectedBase(unique[0] || fallback);
      })
      .catch(() => {
        setBases([fallback]);
        setSelectedBase(fallback);
      });
  }, [open]);

  const fullUrl = selectedBase
    ? `${selectedBase}/field.html${fairId ? `?fairId=${encodeURIComponent(fairId)}` : ''}`
    : '';

  const svg = useMemo(() => {
    if (!fullUrl) return '';
    try {
      return qrToSvg(generateQrMatrix(fullUrl), { margin: 3, sizePx: 220 });
    } catch {
      return '';
    }
  }, [fullUrl]);

  return (
    <Drawer
      open={open}
      title="Conectar Telemóvel · Modo Terreno"
      subtitle={fairName || 'Acesso móvel na rede local'}
      onClose={onClose}
    >
      <div className="space-y-4">
        <p className="text-[12.5px] text-zinc-600">
          Aponta a câmara do telemóvel ao código QR abaixo para abrir diretamente o <b>Modo Terreno</b> no pavilhão.
        </p>

        {svg && (
          <div
            className="mx-auto w-fit p-4 bg-white border border-zinc-200 rounded-xl shadow-xs"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        )}

        {bases.length > 1 && (
          <label className="block text-[12px]">
            <span className="text-zinc-600 font-medium">Endereço de Rede</span>
            <select
              value={selectedBase}
              onChange={(e) => setSelectedBase(e.target.value)}
              className="mt-1 w-full border border-zinc-200 rounded-md px-3 py-1.5 text-[12.5px] bg-white outline-none"
            >
              {bases.map((b) => (
                <option key={b} value={b}>
                  {b.includes('100.') ? 'Tailscale VPN: ' : 'Rede Local: '}
                  {b}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="p-2.5 rounded-md bg-zinc-50 border border-zinc-200 text-[11.5px] text-zinc-600 break-all font-mono">
          {fullUrl}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(fullUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 text-white text-[12px] font-medium hover:bg-zinc-800 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Link Copiado!' : 'Copiar Link'}
          </button>
          <a
            href={fullUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 text-zinc-700 text-[12px] hover:bg-zinc-50"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Abrir no Browser
          </a>
        </div>
      </div>
    </Drawer>
  );
}
