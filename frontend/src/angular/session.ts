import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiClient } from './api/api-client';
import { DomainApi } from './api/domain-api';
import type { AuthUserSummary, RoleName } from '@/types/api';

@Injectable({ providedIn: 'root' })
export class Session {
  private readonly client = inject(ApiClient);
  private readonly api = inject(DomainApi).authService;
  private readonly router = inject(Router);
  readonly user = signal<AuthUserSummary | null>(null);
  private restoration?: Promise<void>;
  private sessionVersion = 0;
  private signingOut = false;

  constructor() {
    this.client.onUnauthorized = () => {
      const currentUrl = this.router.url;
      this.clear();
      if (!currentUrl.startsWith('/login') && currentUrl !== '/') {
        void this.router.navigateByUrl('/login', {
          replaceUrl: true, state: this.signingOut ? undefined : { from: currentUrl },
        });
      }
    };
  }

  restore() {
    if (this.restoration || !this.client.accessToken || this.user()) return this.restoration;
    const version = this.sessionVersion;
    this.restoration = new Promise(resolve => {
      const timer = setTimeout(resolve, 4_000);
      void this.api.me().then(user => {
        if (version === this.sessionVersion) this.user.set(user);
      }).catch(() => {
        if (version === this.sessionVersion) this.clear();
      }).finally(() => {
        clearTimeout(timer);
        resolve();
      });
    });
    return this.restoration;
  }

  async login(username: string, password: string) {
    this.sessionVersion++;
    const response = await this.api.login(username, password);
    this.client.startSession(response);
    this.signingOut = false;
    this.user.set(response.user);
  }

  async logout() {
    this.signingOut = true;
    try {
      if (this.client.refreshToken) await this.api.logout(this.client.refreshToken);
    } finally {
      this.clear();
      await this.router.navigateByUrl('/login', { replaceUrl: true });
    }
  }

  has(permission: string) { return this.user()?.permissions.includes(permission) ?? false; }
  role(role: RoleName) { return this.user()?.roles.includes(role) ?? false; }
  defaultUrl() { return this.has('DASHBOARD_READ') ? '/dashboard' : this.role('EMPLOYEE') ? '/my-equipment' : '/settings'; }

  private clear() {
    this.sessionVersion++;
    this.client.clear();
    this.user.set(null);
  }
}
