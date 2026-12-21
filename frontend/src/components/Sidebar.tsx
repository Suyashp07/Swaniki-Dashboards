import { LayoutDashboard, Layers, Gauge, Settings, Sparkles } from 'lucide-react';

export type NavTab = 'overview' | 'projects' | 'plans' | 'providers';

interface SidebarProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', icon: Layers },
  { id: 'plans', label: 'Plans & Quotas', icon: Gauge },
  { id: 'providers', label: 'Providers & Agent', icon: Settings },
];

export function Sidebar({ activeTab, onSelect }: SidebarProps) {
  return (
    <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800/70 bg-slate-950/50 backdrop-blur-xl p-5 flex flex-col justify-between">
      <div>
        <div className="flex items-center gap-3 px-2 py-1">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400/25 to-indigo-500/25 border border-cyan-400/30 text-cyan-300">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight text-white">Swaniki</h1>
            <p className="text-[11px] text-slate-400">Infra & Plan Analytics</p>
          </div>
        </div>

        <nav className="mt-8 flex lg:flex-col gap-1.5 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelect(item.id)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/25 shadow-[0_0_20px_rgba(34,211,238,0.1)]'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="hidden lg:block rounded-xl bg-slate-900/60 border border-slate-800/70 p-3.5 text-xs text-slate-400">
        <div className="flex items-center gap-2 text-emerald-400 font-medium">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          Ambient Monitor Active
        </div>
        <p className="mt-1.5 leading-relaxed">
          Tracking AWS EC2, Render & Vercel plans in one calm view.
        </p>
      </div>
    </aside>
  );
}
