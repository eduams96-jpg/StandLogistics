import { useEffect, useState } from 'react';
import { api, setToken } from './lib/api.js';
import { Shell } from './components/Shell.jsx';
import { CommandPalette } from './components/CommandPalette.jsx';
import { TodayPage } from './pages/TodayPage.jsx';
import { FairsListPage } from './pages/FairsListPage.jsx';
import { FairRecordPage } from './pages/FairRecordPage.jsx';

export function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [page, setPage] = useState('today');
  const [fairId, setFairId] = useState(null);
  const [fairTitle, setFairTitle] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [loginErr, setLoginErr] = useState('');

  useEffect(() => {
    api('/auth/me')
      .then((res) => setUser(res.user || res))
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  async function onLogin(e) {
    e.preventDefault();
    setLoginErr('');
    const fd = new FormData(e.currentTarget);
    try {
      const res = await api('/auth/login', {
        method: 'POST',
        json: { email: fd.get('email'), password: fd.get('password') },
      });
      setToken(res.token);
      setUser(res.user);
    } catch (err) {
      setLoginErr(err.message || 'Credenciais inválidas');
    }
  }

  if (checking) {
    return <div className="h-screen grid place-items-center text-zinc-400 text-[13px]">Stand Logistics…</div>;
  }

  if (!user) {
    return (
      <div className="h-screen grid place-items-center bg-[#f4f4f5] p-4">
        <form
          onSubmit={onLogin}
          className="w-full max-w-[360px] bg-white border border-zinc-200 rounded-xl p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-zinc-900 text-white grid place-items-center font-bold text-xs">
              SL
            </div>
            <div>
              <h1 className="text-[15px] font-semibold">Stand Logistics</h1>
              <p className="text-[11.5px] text-zinc-500">Iniciar sessão</p>
            </div>
          </div>
          <label className="block text-[12px]">
            <span className="text-zinc-600 font-medium">Email</span>
            <input
              name="email"
              type="email"
              required
              className="mt-1 w-full border border-zinc-200 rounded-md px-3 py-1.5 outline-none focus:border-zinc-500"
            />
          </label>
          <label className="block text-[12px]">
            <span className="text-zinc-600 font-medium">Password</span>
            <input
              name="password"
              type="password"
              required
              className="mt-1 w-full border border-zinc-200 rounded-md px-3 py-1.5 outline-none focus:border-zinc-500"
            />
          </label>
          {loginErr && <div className="text-[12px] text-red-600">{loginErr}</div>}
          <button
            type="submit"
            className="w-full py-2 rounded-md bg-zinc-900 text-white text-[12.5px] font-medium hover:bg-zinc-800 cursor-pointer"
          >
            Entrar
          </button>
        </form>
      </div>
    );
  }

  const openFair = (id) => {
    setFairId(id);
    setPage('fair-detail');
  };

  const breadcrumb =
    page === 'fair-detail' ? (
      <>
        <button
          type="button"
          onClick={() => setPage('fairs')}
          className="text-zinc-500 hover:text-zinc-900 cursor-pointer"
        >
          Feiras
        </button>
        <span className="text-zinc-300">/</span>
        <span className="font-semibold text-zinc-900 truncate">{fairTitle || 'Feira'}</span>
      </>
    ) : (
      <span className="font-semibold text-zinc-900">{page === 'today' ? 'Hoje' : 'Feiras'}</span>
    );

  return (
    <Shell
      page={page}
      user={user}
      breadcrumb={breadcrumb}
      onNavigate={(id, legacy) => {
        if (legacy) {
          window.location.href = `/#${id}`;
          return;
        }
        setPage(id);
      }}
      onSearch={() => setPaletteOpen(true)}
      onLogout={() => {
        setToken('');
        setUser(null);
      }}
    >
      {page === 'today' && <TodayPage user={user} onOpenFair={openFair} />}
      {page === 'fairs' && <FairsListPage onOpenFair={openFair} />}
      {page === 'fair-detail' && fairId && (
        <FairRecordPage fairId={fairId} onFairLoaded={(f) => setFairTitle(f?.name || 'Feira')} />
      )}
      <CommandPalette
        open={paletteOpen}
        onClose={(v) => setPaletteOpen(Boolean(v))}
        onOpenFair={openFair}
        onNavigate={(id) => setPage(id)}
      />
    </Shell>
  );
}
