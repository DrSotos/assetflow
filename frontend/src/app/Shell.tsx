import { useEffect, useState } from 'react';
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
  const unread = useQuery({ queryKey: ['notifications', 'unread'], queryFn: notificationService.unreadCount, refetchInterval: 60_000 });
  const canSearch = ['ASSET_READ', 'EMPLOYEE_READ', 'LICENSE_READ'].some(hasPermission);
  useEffect(() => { setMenu(false); }, [pathname]);

  return <div className="min-h-screen md:grid md:grid-cols-[14.5rem_minmax(0,1fr)]">
    <a href="#main" className="sr-only z-50 focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:rounded-md focus:bg-card focus:p-3">Skip to content</a>
    {menu && <button type="button" aria-label="Close navigation" className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setMenu(false)} />}
    <aside id="navigation" className={cn(
      'fixed inset-y-0 left-0 z-40 w-[14.5rem] flex-col border-r bg-card md:sticky md:top-0 md:flex md:h-screen',
      menu ? 'flex' : 'hidden',
    )}>
      <Link to="/" onClick={() => setMenu(false)} className="flex h-16 shrink-0 items-center gap-3 border-b px-5 text-lg font-semibold tracking-tight">
        <span className="rounded-lg bg-primary p-2 text-primary-foreground"><Boxes size={18} /></span>AssetFlow
      </Link>
      <nav aria-label="Main navigation" className="flex-1 space-y-5 overflow-y-auto p-3">
        {groups.map(group => {
          const links = group.items.filter(item => item.employee ? hasRole('EMPLOYEE') : !item.permission || hasPermission(item.permission));
          if (!links.length) return null;
          return <div key={group.label}>
            <p className="mb-1.5 px-3 text-xs font-semibold text-muted-foreground">{group.label}</p>
            {links.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} onClick={() => setMenu(false)} className={({ isActive }) => cn(
              'mb-0.5 flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium',
              isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}><Icon size={16} aria-hidden="true" />{label}</NavLink>)}
          </div>;
        })}
      </nav>
      <div className="flex items-center gap-2 border-t p-3">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold uppercase">{user?.username.slice(0, 1)}</div>
        <div className="min-w-0 flex-1 truncate text-sm font-medium" title={user?.email}>{user?.username}</div>
        <Button size="icon" variant="ghost" aria-label="Sign out" disabled={leaving} onClick={() => {
          setLeaving(true);
          void logout().catch(() => undefined).finally(() => navigate('/login', { replace: true }));
        }}><LogOut size={16} /></Button>
      </div>
    </aside>
    <div className="min-w-0">
      <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b bg-card px-4 sm:px-7">
        <Button size="icon" variant="ghost" className="md:hidden" aria-label="Toggle navigation" aria-controls="navigation" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          {menu ? <X size={20} /> : <Menu size={20} />}
        </Button>
        {canSearch && <Button variant="outline" aria-label="Search workspace" className="justify-start text-muted-foreground sm:w-56" onClick={() => setSearch(true)}>
          <Search size={16} /><span className="hidden min-[360px]:inline">Search workspace</span>
        </Button>}
        <div className="ml-auto flex items-center gap-1">
          <NavLink to="/notifications" aria-label={unread.data ? `Notifications, ${unread.data} unread` : 'Notifications'}
            className="relative grid h-9 w-9 place-items-center rounded-md hover:bg-muted">
            <Bell size={18} />
            {!!unread.data && <span aria-hidden="true" className="absolute right-0 top-0 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] text-primary-foreground">{Math.min(99, unread.data)}</span>}
          </NavLink>
          <Button type="button" size="icon" variant="ghost" aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'} onClick={toggleTheme}>
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </Button>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-[100rem] p-4 outline-none sm:p-7">
        <Outlet />
      </main>
    </div>
    {search && <GlobalSearch close={() => setSearch(false)} />}
  </div>;
}
