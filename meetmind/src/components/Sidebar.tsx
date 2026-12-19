import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Database,
  FilePlus2,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  Sparkles,
  X,
} from 'lucide-react';
import type { HealthStatus, WorkspaceTab } from '../types/meeting';

interface SidebarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  health: HealthStatus | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_GROUPS: Array<{
  heading: string;
  items: Array<{
    id: WorkspaceTab;
    label: string;
    icon: typeof LayoutDashboard;
  }>;
}> = [
  {
    heading: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'brief', label: 'Meeting Prep', icon: Sparkles },
      { id: 'log', label: 'Log Meeting', icon: FilePlus2 },
    ],
  },
  {
    heading: 'Intelligence',
    items: [
      { id: 'recall', label: 'Memory Vault', icon: Database },
      { id: 'assistant', label: 'AI Assistant', icon: Bot },
    ],
  },
  {
    heading: 'System',
    items: [{ id: 'setup', label: 'Integrations', icon: Settings2 }],
  },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  health,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const ready = Boolean(health?.hindsight_configured && health?.groq_configured);

  const renderContent = (isMobileDrawer: boolean) => {
    const isCompact = !isMobileDrawer && collapsed;

    return (
      <div className="flex flex-col justify-between h-full bg-[#0D1017] text-slate-200 select-none">
        <div>
          <div
            className={`h-16 border-b border-white/[0.08] flex items-center ${
              isCompact ? 'justify-center px-3' : 'justify-between px-5'
            }`}
          >
            {!isCompact && (
              <a
                href="#dashboard"
                onClick={(e) => {
                  e.preventDefault();
                  onSelectTab('dashboard');
                  onCloseMobile();
                }}
                className="text-base font-semibold tracking-tight text-white whitespace-nowrap shrink-0"
              >
                MeetMind AI
              </a>
            )}

            {isMobileDrawer ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleCollapse}
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                {collapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>
            )}
          </div>

          <nav aria-label="Workspace Navigation" className="p-3 space-y-5">
            {NAV_GROUPS.map((group) => (
              <div key={group.heading} className="space-y-1">
                {!isCompact && (
                  <div className="px-3 pb-1 text-[11px] font-medium text-slate-500">
                    {group.heading}
                  </div>
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={isCompact ? item.label : undefined}
                      onClick={() => {
                        onSelectTab(item.id);
                        onCloseMobile();
                      }}
                      className={`w-full flex items-center ${
                        isCompact ? 'justify-center px-2' : 'gap-3 px-3'
                      } py-2.5 rounded-xl text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 whitespace-nowrap ${
                        isActive
                          ? 'bg-indigo-500/15 text-white border border-indigo-400/25 shadow-sm'
                          : 'text-slate-400 border border-transparent hover:bg-white/[0.04] hover:text-slate-100'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-indigo-400' : 'text-slate-500'
                        }`}
                      />
                      {!isCompact && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <div className="p-4 border-t border-white/[0.08]">
          {isCompact ? (
            <button
              type="button"
              onClick={() => onSelectTab('setup')}
              title={ready ? 'Hindsight & Groq connected' : 'Configure API keys'}
              className="w-full flex justify-center p-2 rounded-lg hover:bg-white/[0.05] transition-colors"
            >
              {ready ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              )}
            </button>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Hindsight Bank</span>
              </div>
              <div className="font-mono text-xs text-slate-300 truncate">
                {health?.bank_id || 'meetmind-workspace'}
              </div>
              <div className="pt-2 border-t border-white/[0.06] flex items-center gap-2 text-xs">
                {ready ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="text-slate-300 font-medium">Cloud & Groq ready</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTab('setup');
                        onCloseMobile();
                      }}
                      className="text-amber-300 font-medium hover:text-amber-200 hover:underline text-left truncate"
                    >
                      Configure API keys
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 border-r border-white/[0.08] transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[256px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
          />
          <aside className="relative z-10 w-[268px] max-w-[85vw] h-full border-r border-white/10 shadow-2xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
