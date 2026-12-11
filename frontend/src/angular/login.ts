import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Component, effect, inject, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiClient, extractErrorMessage } from './api/api-client';
import { IconComponent } from './icons';
import { Session } from './session';
import { findDestination } from './routes';

@Component({
  selector: 'af-login',
  imports: [ButtonDirective, InputText, ReactiveFormsModule, IconComponent],
  template: `
    <main class="grid min-h-screen place-items-center bg-background px-3 py-6 supports-[height:100dvh]:min-h-dvh sm:px-5 sm:py-12">
      <div class="w-full min-w-0 max-w-sm">
        <div class="mb-6 flex items-center justify-center gap-2 text-xl font-semibold tracking-tight">
          <span class="inline-flex rounded-lg bg-primary p-2 text-primary-foreground"><af-icon name="boxes" [size]="22"/></span>AssetFlow
        </div>
        <div class="rounded-lg border bg-card p-5 shadow-sm sm:p-8">
          <h1 class="text-2xl font-semibold tracking-tight">Sign in</h1>
          <form [formGroup]="credentials" (ngSubmit)="submit()" class="mt-6 space-y-4">
            <div class="space-y-1.5">
              <label class="text-sm font-medium" for="login-name">Username or email</label>
              <input pInputText class="af-input" id="login-name" autocomplete="username" maxlength="255" formControlName="username"
                required [attr.aria-invalid]="validation() && !credentials.controls.username.value.trim() ? 'true' : null"
                [attr.aria-describedby]="validation() && !credentials.controls.username.value.trim() ? 'username-error' : null">
              @if (validation() && !credentials.controls.username.value.trim()) { <p id="username-error" class="text-sm text-destructive">Enter your username or email.</p> }
            </div>
            <div class="space-y-1.5">
              <label class="text-sm font-medium" for="login-password">Password</label>
              <input pInputText class="af-input" id="login-password" type="password" autocomplete="current-password" maxlength="128"
                formControlName="password" required [attr.aria-invalid]="validation() && !credentials.controls.password.value ? 'true' : null"
                [attr.aria-describedby]="validation() && !credentials.controls.password.value ? 'password-error' : null">
              @if (validation() && !credentials.controls.password.value) { <p id="password-error" class="text-sm text-destructive">Enter your password.</p> }
            </div>
            @if (error()) { <p role="alert" class="rounded-md bg-destructive/10 p-3 text-sm text-destructive [overflow-wrap:anywhere]">{{error()}}</p> }
            <button pButton type="submit" class="af-button w-full" data-variant="primary" [disabled]="pending()">
              <af-icon name="login" [size]="16"/>{{pending() ? 'Signing in…' : 'Sign in'}}
            </button>
          </form>
        </div>
      </div>
    </main>
  `,
})
export class LoginComponent {
  private readonly session = inject(Session);
  private readonly client = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly from: unknown = this.router.currentNavigation()?.extras.state?.['from'] ?? history.state?.from;
  readonly credentials = new FormGroup({
    username: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(255)] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(128)] }),
  });
  readonly pending = signal(false);
  readonly validation = signal(false);
  readonly error = signal('');

  constructor() {
    effect(() => {
      if (this.session.user() && !this.pending()) untracked(() => void this.openWorkspace());
    });
    if (this.client.baseUrl.startsWith('https://')) {
      const url = new URL('/actuator/health/readiness', this.client.baseUrl);
      void fetch(url, { mode: 'no-cors', credentials: 'omit', cache: 'no-store' }).catch(() => undefined);
    }
  }

  async submit() {
    if (this.pending()) return;
    this.validation.set(true);
    this.error.set('');
    const { username, password } = this.credentials.getRawValue();
    if (this.credentials.invalid || !username.trim()) return;
    this.pending.set(true);
    try {
      await this.session.login(username.trim(), password);
      await this.openWorkspace();
    } catch (error) {
      this.error.set(extractErrorMessage(error, 'Unable to sign in.'));
    } finally { this.pending.set(false); }
  }

  private async openWorkspace() {
    const destination = await findDestination(this.from, this.session, this.client);
    await this.router.navigateByUrl(destination, { replaceUrl: true });
  }
}
