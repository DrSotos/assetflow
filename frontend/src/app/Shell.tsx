import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bell, Boxes, Building2, ClipboardList, FileBarChart, History, KeyRound, LayoutDashboard, LogOut, MapPin, Menu, Moon, Package, Search, Settings, Sun, Users, Wrench, X, type LucideIcon } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { useTheme } from './ThemeContext';
import { Button } from '@/components/ui/Button';
import { notificationService } from '@/services/domainServices';
import { cn } from '@/lib/utils';
import { GlobalSearch } from './GlobalSearch';

type NavItem = { to: string; label: string; icon: LucideIcon; permission?: string; employee?: boolean };
const groups: { label: string; items: NavItem[] }[] = [
  { label: 'Workspace', items: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: 'DASHBOARD_READ' },
    { to: '/my-equipment', label: 'My equipment', icon: Package, employee: true },
    { to: '/assets', label: 'Assets', icon: Boxes, permission: 'ASSET_READ' },
    { to: '/employees', label: 'Employees', icon: Users, permission: 'EMPLOYEE_READ' },
    { to: '/assignments', label: 'Assignments', icon: ClipboardList, permission: 'ASSIGNMENT_READ' },
    { to: '/requests', label: 'IT requests', icon: ClipboardList, permission: 'REQUEST_READ' },
    { to: '/offboarding', label: 'Offboarding', icon: ClipboardList, permission: 'OFFBOARDING_QUEUE' },
    { to: '/maintenance', label: 'Maintenance', icon: Wrench, permission: 'MAINTENANCE_READ' },
    { to: '/licenses', label: 'Software licenses', icon: KeyRound, permission: 'LICENSE_READ' },
  ] },
  { label: 'Organization', items: [
    { to: '/departments', label: 'Departments', icon: Building2, permission: 'DEPARTMENT_READ' },
    { to: '/locations', label: 'Locations', icon: MapPin, permission: 'LOCATION_READ' },
  ] },
  { label: 'Administration', items: [
    { to: '/reports', label: 'Reports', icon: FileBarChart, permission: 'REPORT_READ' },
    { to: '/audit', label: 'Audit log', icon: History, permission: 'AUDIT_READ' },
    { to: '/settings', label: 'Settings', icon: Settings },
  ] },
];

export function Shell() {
  const { user, hasRole, hasPermission, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const menuToggle = useRef<HTMLButtonElement>(null);
  const menuClose = useRef<HTMLButtonElement>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const unread = useQuery({ queryKey: ['notifications', 'unread'], queryFn: notificationService.unreadCount, refetchInterval: 60_000 });
  const canSearch = ['ASSET_READ', 'EMPLOYEE_READ', 'LICENSE_READ'].some(hasPermission);
  useEffect(() => { setMenu(false); }, [pathname]);
  useEffect(() => {
    if (!menu) return;
    const desktop = window.matchMedia('(min-width: 64rem)');
    const previousOverflow = document.body.style.overflow;
    const workspaceElement = workspace.current;
    const closeOnDesktop = () => { if (desktop.matches) setMenu(false); };
    document.body.style.overflow = 'hidden';
    if (workspaceElement) workspaceElement.inert = true;
    menuClose.current?.focus();
    desktop.addEventListener('change', closeOnDesktop);
    return () => {
      desktop.removeEventListener('change', closeOnDesktop);
      document.body.style.overflow = previousOverflow;
      if (workspaceElement) workspaceElement.inert = false;
      menuToggle.current?.focus({ preventScroll: true });
    };
  }, [menu]);

  return <div className="min-h-screen supports-[height:100dvh]:min-h-dvh lg:grid lg:grid-cols-[5.25rem_minmax(0,1fr)] xl:grid-cols-[14.5rem_minmax(0,1fr)]">
    <a href="#main" tabIndex={menu ? -1 : undefined} className="sr-only z-50 focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:rounded-md focus:bg-card focus:p-3">Skip to content</a>
    {menu && <div aria-hidden="true" className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setMenu(false)} />}
    <aside id="navigation" role={menu ? 'dialog' : undefined}
      aria-modal={menu || undefined} aria-label={menu ? 'Navigation' : undefined}
      onKeyDown={event => {
        if (!menu) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          setMenu(false);
        }
        if (event.key === 'Tab') {
          const items = event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:enabled');
          const first = items[0];
          const last = items[items.length - 1];
          if (event.shiftKey ? event.target === first : event.target === last) {
            event.preventDefault();
            (event.shiftKey ? last : first)?.focus();
          }
        }
      }}
      className={cn(
      'fixed inset-y-0 left-0 z-40 w-72 max-w-[calc(100%-2rem)] flex-col border-r bg-card lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-full lg:max-w-none lg:supports-[height:100dvh]:h-dvh',
      menu ? 'flex' : 'hidden',
    )}>
      <div className="flex h-16 shrink-0 items-center justify-between gap-1 border-b px-3 lg:justify-center lg:px-2 xl:justify-start xl:px-5">
        <Link to="/" onClick={() => setMenu(false)} className="flex min-w-0 items-center gap-2 text-lg font-semibold tracking-tight">
          <span className="shrink-0 rounded-lg bg-primary p-2 text-primary-foreground"><Boxes size={18} /></span>
          <span className="lg:sr-only xl:not-sr-only">AssetFlow</span>
        </Link>
        <Button ref={menuClose} size="icon" variant="ghost" className="shrink-0 lg:hidden" aria-label="Close navigation" onClick={() => setMenu(false)}>
          <X size={20} />
        </Button>
      </div>
      <nav aria-label="Main navigation" className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-3 lg:space-y-3 lg:px-2 xl:space-y-5 xl:px-3">
        {groups.map(group => {
          const links = group.items.filter(item => item.employee ? hasRole('EMPLOYEE') : !item.permission || hasPermission(item.permission));
          if (!links.length) return null;
          return <div key={group.label}>
            <p className="mb-1.5 px-3 text-xs font-semibold text-muted-foreground lg:sr-only xl:not-sr-only">{group.label}</p>
            {links.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} title={label} onClick={() => setMenu(false)} className={({ isActive }) => cn(
              'mb-0.5 flex min-h-11 items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium lg:flex-col lg:justify-center lg:gap-1 lg:px-1 lg:text-center lg:text-[10px] lg:leading-tight xl:flex-row xl:justify-start xl:gap-2.5 xl:px-3 xl:text-left xl:text-sm',
              isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}><Icon size={18} aria-hidden="true" /><span className="min-w-0 [overflow-wrap:anywhere]">{label}</span></NavLink>)}
          </div>;
        })}
      </nav>
      <div className="flex shrink-0 items-center gap-2 border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:justify-center lg:px-2 xl:px-3">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold uppercase lg:hidden xl:grid">{user?.username.slice(0, 1)}</div>
        <div className="min-w-0 flex-1 truncate text-sm font-medium lg:hidden xl:block" title={user?.email}>{user?.username}</div>
        <Button size="icon" variant="ghost" aria-label="Sign out" disabled={leaving} onClick={() => {
          setLeaving(true);
          void logout().catch(() => undefined).finally(() => navigate('/login', { replace: true }));
        }}><LogOut size={16} /></Button>
      </div>
    </aside>
    <div ref={workspace} className="min-w-0">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-1 border-b bg-card px-3 sm:h-16 sm:gap-2 sm:px-6 lg:px-7">
        <Button ref={menuToggle} size="icon" variant="ghost" className="shrink-0 lg:hidden" aria-label="Toggle navigation" aria-controls="navigation" aria-expanded={menu} onClick={() => setMenu(true)}>
          <Menu size={20} />
        </Button>
        <Link to="/" className="mr-auto px-1 text-sm font-semibold tracking-tight sm:hidden">AssetFlow</Link>
        {canSearch && <Button variant="outline" aria-label="Search workspace" className="shrink-0 px-3 text-muted-foreground sm:w-56 sm:justify-start sm:px-4" onClick={() => setSearch(true)}>
          <Search size={16} className="shrink-0" /><span className="hidden sm:inline">Search workspace</span>
        </Button>}
        <div className="ml-auto flex items-center gap-1">
          <NavLink to="/notifications" aria-label={unread.data ? `Notifications, ${unread.data} unread` : 'Notifications'}
            className="relative grid h-11 w-11 place-items-center rounded-md hover:bg-muted sm:h-9 sm:w-9">
            <Bell size={18} />
            {!!unread.data && <span aria-hidden="true" className="absolute right-0 top-0 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] text-primary-foreground">{Math.min(99, unread.data)}</span>}
          </NavLink>
          <Button type="button" size="icon" variant="ghost" aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'} onClick={toggleTheme}>
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </Button>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-[100rem] px-3 py-4 outline-none sm:p-6 lg:p-7">
        <Outlet />
      </main>
    </div>
    {search && <GlobalSearch close={() => setSearch(false)} />}
  </div>;
}
