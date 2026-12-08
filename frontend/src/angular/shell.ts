import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { GlobalSearchComponent } from './global-search';
import { IconComponent } from './icons';
import { Workspace } from './workspace';

import { planningRoles } from './api/planning-api';
import type { RoleName } from '@/types/api';

interface NavigationItem { to: string; label: string; icon: string; permission?: string; employee?: boolean; roles?: RoleName[] }
const groups: { label: string; items: NavigationItem[] }[] = [
  { label: 'Workspace', items: [
    { to: '/dashboard', label: 'Dashboard', icon: 'dashboard', permission: 'DASHBOARD_READ' },
    { to: '/my-equipment', label: 'My equipment', icon: 'boxes', employee: true },
    { to: '/assets', label: 'Assets', icon: 'boxes', permission: 'ASSET_READ' },
    { to: '/employees', label: 'Employees', icon: 'users', permission: 'EMPLOYEE_READ' },
    { to: '/assignments', label: 'Assignments', icon: 'clipboard', permission: 'ASSIGNMENT_READ' },
    { to: '/requests', label: 'IT requests', icon: 'clipboard', permission: 'REQUEST_READ' },
    { to: '/offboarding', label: 'Offboarding', icon: 'clipboard', permission: 'OFFBOARDING_QUEUE' },
    { to: '/maintenance', label: 'Maintenance', icon: 'repair', permission: 'MAINTENANCE_READ' },
    { to: '/licenses', label: 'Software licenses', icon: 'key', permission: 'LICENSE_READ' },
  ] },
  { label: 'Organization', items: [
    { to: '/departments', label: 'Departments', icon: 'building', permission: 'DEPARTMENT_READ' },
    { to: '/locations', label: 'Locations', icon: 'pin', permission: 'LOCATION_READ' },
  ] },
  { label: 'Administration', items: [
    { to: '/reports', label: 'Reports', icon: 'chart', permission: 'REPORT_READ' },
    { to: '/resource-planning', label: 'Resource planning', icon: 'chart', roles: planningRoles },
    { to: '/audit', label: 'Audit log', icon: 'history', permission: 'AUDIT_READ' },
    { to: '/settings', label: 'Settings', icon: 'settings' },
  ] },
];

@Component({
  selector: 'af-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, GlobalSearchComponent, IconComponent],
  templateUrl: './shell.html',
})
export class ShellComponent {
  readonly workspace = inject(Workspace);
  readonly session = this.workspace.session;
  readonly router = inject(Router);
  readonly menu = signal(false);
  readonly leaving = signal(false);
  readonly unread = signal(0);
  readonly menuClose = viewChild<ElementRef<HTMLButtonElement>>('menuClose');
  readonly menuToggle = viewChild<ElementRef<HTMLButtonElement>>('menuToggle');
  readonly navigation = computed(() => groups.map(group => ({ ...group, items: group.items.filter(item => {
    if (item.roles && !item.roles.some(role => this.session.role(role))) return false;
    return item.employee ? this.session.role('EMPLOYEE') : !item.permission || this.session.has(item.permission);
  }) })).filter(group => group.items.length));
  readonly canSearch = computed(() => ['ASSET_READ', 'EMPLOYEE_READ', 'LICENSE_READ'].some(permission => this.session.has(permission)));
  private readonly destroy = inject(DestroyRef);
  private alive = true;
  private unreadVersion = 0;

  constructor() {
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed()).subscribe(() => this.closeMenu());
    effect(() => { this.workspace.revision(); void this.loadUnread(); });
    const timer = setInterval(() => void this.loadUnread(), 60_000);
    const desktop = matchMedia('(min-width: 64rem)');
    const onDesktop = () => { if (desktop.matches) this.closeMenu(); };
    desktop.addEventListener('change', onDesktop);
    this.destroy.onDestroy(() => {
      this.alive = false;
      clearInterval(timer);
      desktop.removeEventListener('change', onDesktop);
      if (this.menu()) document.body.style.overflow = '';
    });
  }

  private async loadUnread() {
    const version = ++this.unreadVersion;
    try {
      const count = await this.workspace.api.notificationService.unreadCount();
      if (this.alive && version === this.unreadVersion) this.unread.set(count);
    } catch { /* Leave the last count visible during a transient outage. */ }
  }

  openMenu() {
    this.menu.set(true);
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => this.menuClose()?.nativeElement.focus());
  }
  closeMenu() {
    if (!this.menu()) return;
    this.menu.set(false);
    document.body.style.overflow = '';
    requestAnimationFrame(() => this.menuToggle()?.nativeElement.focus({ preventScroll: true }));
  }
  navigateMenu(event: KeyboardEvent) {
    if (!this.menu()) return;
    if (event.key === 'Escape') { event.preventDefault(); this.closeMenu(); }
    if (event.key !== 'Tab') return;
    const items = (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('a[href], button:enabled');
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey ? event.target === first : event.target === last) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }
  async logout() { this.leaving.set(true); await this.session.logout().catch(() => undefined); }
}
