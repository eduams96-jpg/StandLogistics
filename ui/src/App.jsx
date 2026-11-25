import { useCallback, useEffect, useState } from 'react';
import { api, setToken } from './lib/api.js';
import { Shell } from './components/Shell.jsx';
import { CommandPalette } from './components/CommandPalette.jsx';
import { NotesDrawer } from './components/NotesDrawer.jsx';
import { QrDrawer } from './components/QrDrawer.jsx';
import { TodayPage } from './pages/TodayPage.jsx';
import { FairsListPage } from './pages/FairsListPage.jsx';
import { FairRecordPage } from './pages/FairRecordPage.jsx';
import { AlertsPage } from './pages/AlertsPage.jsx';
import { ProjectsPage } from './pages/ProjectsPage.jsx';
import { MoneyPage } from './pages/MoneyPage.jsx';
import { SuppliersPage } from './pages/SuppliersPage.jsx';
import { PlanningPage } from './pages/PlanningPage.jsx';
import { TeamPage } from './pages/TeamPage.jsx';
import { TravelPage } from './pages/TravelPage.jsx';
import { FleetPage } from './pages/FleetPage.jsx';
import { DocumentsPage } from './pages/DocumentsPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { AnalyticsPage } from './pages/AnalyticsPage.jsx';

import { ControlWorkbookPage } from './pages/ControlWorkbookPage.jsx';

const PAGE_TITLES = {
  today: 'Hoje',
  fairs: 'Feiras',
  alerts: 'Alertas',
  analytics: 'Análises',
  projects: 'Projetos',
  money: 'Dinheiro',
  suppliers: 'Fornecedores',
  planning: 'Planeamento',
  control: 'Controlo',
  team: 'Equipa',
  travel: 'Viagens',
  fleet: 'Transportes',
  documents: 'Documentação',
  settings: 'Definições',
};

export function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [page, setPage] = useState('today');
  const [fairId, setFairId] = useState(null);
  const [fairTitle, setFairTitle] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [loginErr, setLoginErr] = useState('');
  const onFairLoaded = useCallback((fair) => setFairTitle(fair?.name || ''), []);
  const params = new URLSearchParams(window.location.search);
  const fieldReturn = params.get('fieldReturn') === '1';

  useEffect(() => {
    if (!user || !fieldReturn) return;
    const fairId = new URLSearchParams(window.location.search).get('fairId') || '';
    window.location.replace('/field.html?fairId=' + encodeURIComponent(fairId));
  }, [user, fieldReturn]);

  useEffect(() => {
    (async () => {
      try {
        const res = await api('/auth/me');
        setUser(res.user || res);
      } catch {
        try {
          const health = await api('/health');
          if (health?.desktop) {
            const dRes = await api('/auth/desktop', { method: 'POST' });
            if (dRes?.token) {
              setToken(dRes.token);
              setUser(dRes.user || { displayName: 'Equipa', email: 'desktop-local@stand.local' });
              return;
            }
          }
        } catch {}
        setUser(null);
      } finally {
        setChecking(false);
      }
    })();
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

  if (checking || (user && fieldReturn)) {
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
      <span className="font-semibold text-zinc-900">{PAGE_TITLES[page] || 'Stand Logistics'}</span>
    );

  return (
    <Shell
      page={page}
      user={user}
      breadcrumb={breadcrumb}
      onNavigate={(id) => setPage(id)}
      onSearch={() => setPaletteOpen(true)}
      onOpenNotes={() => setNotesOpen(true)}
      onOpenQr={() => setQrOpen(true)}
      onLogout={() => {
        setToken('');
        setUser(null);
      }}
    >
      {page === 'today' && <TodayPage user={user} onOpenFair={openFair} />}
      {page === 'fairs' && <FairsListPage onOpenFair={openFair} />}
      {page === 'fair-detail' && fairId && (
        <FairRecordPage key={fairId} fairId={fairId} onFairLoaded={onFairLoaded} canEdit={user.role !== 'viewer'} />
      )}
      {page === 'alerts' && <AlertsPage onOpenFair={openFair} />}
      {page === 'analytics' && <AnalyticsPage onOpenFair={openFair} />}
      {page === 'projects' && <ProjectsPage onOpenFair={openFair} />}
      {page === 'money' && <MoneyPage onOpenFair={openFair} />}
      {page === 'suppliers' && <SuppliersPage />}
      {page === 'planning' && <PlanningPage onOpenFair={openFair} />}
      {page === 'team' && <TeamPage />}
      {page === 'travel' && <TravelPage onOpenFair={openFair} />}
      {page === 'fleet' && <FleetPage onOpenFair={openFair} />}
      {page === 'documents' && <DocumentsPage onOpenFair={openFair} />}
      {page === 'control' && <ControlWorkbookPage canEdit={user.role !== 'viewer'} />}
      {page === 'settings' && <SettingsPage isAdmin={user.role === 'admin'} />}

      <CommandPalette
        open={paletteOpen}
        onClose={(next) => setPaletteOpen(typeof next === 'boolean' ? next : false)}
        onOpenFair={openFair}
        onNavigate={(id) => setPage(id)}
      />
      <NotesDrawer
        open={notesOpen}
        fairId={page === 'fair-detail' ? fairId : ''}
        fairName={page === 'fair-detail' ? fairTitle : ''}
        onClose={() => setNotesOpen(false)}
      />
      <QrDrawer
        open={qrOpen}
        fairId={page === 'fair-detail' ? fairId : ''}
        fairName={page === 'fair-detail' ? fairTitle : ''}
        onClose={() => setQrOpen(false)}
      />
    </Shell>
  );
}
