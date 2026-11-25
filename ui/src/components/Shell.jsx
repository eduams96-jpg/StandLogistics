import {
  Zap,
  Globe,
  Bell,
  FolderKanban,
  CircleEuro,
  Building2,
  Calendar,
  Users,
  Plane,
  Truck,
  FileText,
  Search,
  LogOut,
  Settings,
  StickyNote,
  QrCode,
  BarChart3,
} from 'lucide-react';

const NAV_GROUPS = [
  {
    label: null,
    items: [
      { id: 'today', label: 'Hoje', icon: Zap },
      { id: 'fairs', label: 'Feiras', icon: Globe },
      { id: 'alerts', label: 'Alertas', icon: Bell },
      { id: 'analytics', label: 'Análises', icon: BarChart3 },
    ],
  },
  {
    label: 'Orçamentar',
    items: [
      { id: 'projects', label: 'Projetos', icon: FolderKanban },
      { id: 'money', label: 'Dinheiro', icon: CircleEuro },
      { id: 'suppliers', label: 'Fornecedores', icon: Building2 },
    ],
  },
  {
    label: 'Preparar',
    items: [
      { id: 'planning', label: 'Planeamento', icon: Calendar },
      { id: 'control', label: 'Controlo', icon: Calendar },
      { id: 'team', label: 'Equipa', icon: Users },
      { id: 'travel', label: 'Viagens', icon: Plane },
      { id: 'fleet', label: 'Transportes', icon: Truck },
      { id: 'documents', label: 'Documentação', icon: FileText },
    ],
  },
];

export function Shell({ page, user, breadcrumb, actions, onNavigate, onSearch, onOpenNotes, onOpenQr, onLogout, children }) {
  return (
    <div className="h-screen w-screen flex bg-[#f4f4f5] text-[#171717] overflow-hidden">
      {/* Twenty-style light neutral sidebar */}
      <aside className="w-[216px] shrink-0 flex flex-col p-2.5 select-none">
        <div className="flex items-center gap-2.5 px-2 py-1.5 mb-2">
          <div className="w-6 h-6 rounded-md bg-zinc-900 text-white grid place-items-center text-[11px] font-bold">
            SL
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold leading-tight truncate">Stand Logistics</div>
            <div className="text-[10.5px] text-zinc-500">Operações</div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSearch}
          className="mb-3 mx-0.5 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-white border border-zinc-200/90 text-[12px] text-zinc-500 hover:border-zinc-300 hover:text-zinc-800 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5" />
            Pesquisar…
          </span>
          <kbd className="text-[10px] font-medium text-zinc-400 bg-zinc-100 px-1.5 py-0.5 rounded">Ctrl K</kbd>
        </button>

        <nav className="flex-1 overflow-y-auto space-y-3 pr-0.5">
          {NAV_GROUPS.map((g, gi) => (
            <div key={gi} className="space-y-0.5">
              {g.label && (
                <div className="px-2.5 pt-1 pb-0.5 text-[10.5px] font-medium uppercase tracking-wider text-zinc-400">
                  {g.label}
                </div>
              )}
              {g.items.map((item) => {
                const Icon = item.icon;
                const active = page === item.id || (page === 'fair-detail' && item.id === 'fairs');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id, item.legacy)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[12.5px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-zinc-200/80 text-zinc-950 font-medium'
                        : 'text-zinc-600 hover:bg-zinc-200/45 hover:text-zinc-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 opacity-75" strokeWidth={1.75} />
                    <span className="flex-1 text-left truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="pt-2 mt-2 border-t border-zinc-200/80 flex items-center justify-between gap-1 px-2 text-[11.5px] text-zinc-500">
          <span className="truncate">{user?.displayName || user?.email || 'Utilizador'}</span>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={onOpenNotes}
              title="Bloco de Notas"
              className="p-1 rounded hover:bg-zinc-200/70 hover:text-zinc-900 cursor-pointer"
            >
              <StickyNote className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenQr}
              title="QR Code Telemóvel"
              className="p-1 rounded hover:bg-zinc-200/70 hover:text-zinc-900 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              title="Definições"
              className={`p-1 rounded cursor-pointer ${
                page === 'settings'
                  ? 'bg-zinc-200/80 text-zinc-950'
                  : 'hover:bg-zinc-200/70 hover:text-zinc-900'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Sair"
              className="p-1 rounded hover:bg-zinc-200/70 hover:text-zinc-900 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Pure white inset sheet */}
      <main className="flex-1 min-w-0 m-2 ml-0 bg-white border border-zinc-200/90 rounded-lg flex flex-col overflow-hidden">
        {/* Razor-thin 48px breadcrumb bar */}
        <header className="h-12 px-5 border-b border-zinc-100 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 min-w-0 text-[13.5px]">{breadcrumb}</div>
          <div className="flex items-center gap-2 shrink-0">{actions}</div>
        </header>
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col">{children}</div>
      </main>
    </div>
  );
}
