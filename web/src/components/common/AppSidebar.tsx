import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useOptionalAuth } from '../../auth/AuthContext';

type SidebarItemKey =
  | 'dashboard'
  | 'url-rules'
  | 'reports'
  | 'manual-attributed'
  | 'cron-schedules'
  | 'job-logs'
  | 'delivery-metrics'
  | 'non-attributed-reports'
  | 'mcp-docs';

type SidebarItem = {
  key: SidebarItemKey;
  label: string;
  icon: string;
  to: string;
};

const primarySidebarItems: SidebarItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: 'dashboard', to: '/dashboard' },
];

const settingSidebarItems: SidebarItem[] = [
  { key: 'delivery-metrics', label: 'Delivery Metrics', icon: 'tune', to: '/settings/delivery-metrics' },
  { key: 'cron-schedules', label: 'Cron Schedules', icon: 'schedule', to: '/settings/cron-schedules' },
  { key: 'job-logs', label: 'Job Logs', icon: 'list_alt', to: '/settings/job-logs' },
];

const documentSidebarItems: SidebarItem[] = [
  { key: 'mcp-docs', label: 'MCP Document', icon: 'description', to: '/documents/mcp' },
];

type AppSidebarProps = {
  activeItem: SidebarItemKey;
  ariaLabel: string;
};

export function AppSidebar({ activeItem, ariaLabel }: AppSidebarProps) {
  const auth = useOptionalAuth();
  const displayName = auth?.user?.name || auth?.user?.email || 'Guest User';
  const displayEmail = auth?.user?.email || 'No email';
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const closeMobile = () => setIsMobileOpen(false);

  useEffect(() => {
    if (!isMobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen]);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsMobileOpen(true)}
        aria-label="Open navigation"
        aria-expanded={isMobileOpen}
        className={`fixed left-3 top-3 z-30 flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800 p-0 text-white shadow-md lg:hidden ${
          isMobileOpen ? 'hidden' : ''
        }`}
      >
        <span className="material-symbols-outlined text-xl">menu</span>
      </button>

      {isMobileOpen ? (
        <div className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" onClick={closeMobile} aria-hidden="true" />
      ) : null}

      <aside
        className={`fixed left-0 top-0 z-40 flex h-dvh w-64 flex-col overflow-y-auto bg-slate-800 py-6 transition-transform duration-200 lg:translate-x-0 ${
          isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <div className="mb-6 px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded bg-blue-600">
              <span className="material-symbols-outlined text-xl text-white">account_tree</span>
            </div>
            <div className="flex-1">
              <div className="font-semibold leading-tight text-white">Referra</div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Solid Attribution</div>
            </div>
            <button
              type="button"
              onClick={closeMobile}
              aria-label="Close navigation"
              className="flex h-8 w-8 items-center justify-center rounded-md bg-transparent p-0 text-slate-300 hover:bg-slate-700 hover:text-white lg:hidden"
            >
              <span className="material-symbols-outlined text-xl">close</span>
            </button>
          </div>
        </div>

        <nav className="flex-1 space-y-1" aria-label={ariaLabel} onClick={closeMobile}>
          {primarySidebarItems.map((item) => {
            const isActive = item.key === activeItem;

            return (
              <Link
                key={item.key}
                to={item.to}
                className={`flex items-center gap-3 px-6 py-3 transition-all ${
                  isActive
                    ? 'border-r-2 border-blue-500 bg-blue-700/20 text-white'
                    : 'text-slate-300 hover:bg-slate-700/50 hover:text-white'
                }`}
              >
                <span
                  className={`material-symbols-outlined ${isActive ? 'text-blue-400' : ''}`}
                  style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                >
                  {item.icon}
                </span>
                <span className="text-sm leading-relaxed">{item.label}</span>
              </Link>
            );
          })}

          <div className="pt-2">
            <p className="flex items-center gap-2 px-6 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              Settings
              <span className="rounded border border-blue-400/40 bg-blue-500/10 px-1.5 py-0.5 text-[9px] font-semibold tracking-normal text-blue-300">
                Beta
              </span>
            </p>
            <div className="mt-1 space-y-1">
              {settingSidebarItems.map((item) => {
                const isActive = item.key === activeItem;

                return (
                  <Link
                    key={item.key}
                    to={item.to}
                    className={`flex items-center gap-3 py-2 pl-12 pr-6 transition-all ${
                      isActive
                        ? 'border-r-2 border-blue-500 bg-blue-700/20 text-white'
                        : 'text-slate-300 hover:bg-slate-700/50 hover:text-white'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-[18px] ${isActive ? 'text-blue-400' : ''}`}
                      style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                    >
                      {item.icon}
                    </span>
                    <span className="text-sm leading-relaxed">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="pt-2">
            <p className="px-6 text-[10px] font-bold uppercase tracking-widest text-slate-500">Documents</p>
            <div className="mt-1 space-y-1">
              {documentSidebarItems.map((item) => {
                const isActive = item.key === activeItem;

                return (
                  <Link
                    key={item.key}
                    to={item.to}
                    className={`flex items-center gap-3 py-2 pl-12 pr-6 transition-all ${
                      isActive
                        ? 'border-r-2 border-blue-500 bg-blue-700/20 text-white'
                        : 'text-slate-300 hover:bg-slate-700/50 hover:text-white'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-[18px] ${isActive ? 'text-blue-400' : ''}`}
                      style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                    >
                      {item.icon}
                    </span>
                    <span className="text-sm leading-relaxed">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </nav>

        <div className="mt-4 border-t border-slate-700/70 px-4 pt-4">
          <div className="rounded-lg bg-slate-700/50 p-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600/80 text-xs font-bold uppercase text-white">
                {displayName.slice(0, 1)}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{displayName}</p>
                <p className="truncate text-[11px] text-slate-300">{displayEmail}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => auth?.logout()}
              disabled={!auth}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-slate-500/60 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-600/60 disabled:cursor-default disabled:opacity-60 disabled:hover:bg-transparent"
            >
              <span className="material-symbols-outlined text-sm">logout</span>
              Logout
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
