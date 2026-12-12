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
    <main class="signin">
      <div class="brand-art" aria-hidden="true">
        <svg viewBox="0 0 480 360" fill="none">
          <defs>
            <g id="unit" stroke="#a9d8ff" stroke-width="1.5" stroke-linejoin="round">
              <path d="M0 0l82 45 82-45-82-45Z" fill="#789eff"/>
              <path d="M0 0v86l82 45V45Z" fill="#275bce"/>
              <path d="M82 45v86l82-45V0Z" fill="#173f9f"/>
              <path d="M41 -22l82 45v28" stroke-width="12" opacity=".65"/>
              <path d="M15 63l28 15m-28-7 18 10" stroke-width="4"/>
            </g>
          </defs>
          <g stroke="#70baff" stroke-dasharray="4 5">
            <path d="M8 135l365 202M107 337l365-202M15 260l425-232M40 28l425 232"/>
          </g>
          <use href="#unit" x="65" y="156"/><use href="#unit" x="251" y="156"/>
          <use href="#unit" x="158" y="207"/><use href="#unit" x="158" y="78"/>
          <g stroke="#6de6d1" stroke-width="4"><path d="M40 121v24m-12-12h24M400 64v28m-14-14h28"/></g>
        </svg>
        <p>Equipment, software<br>and the people who use them.</p>
      </div>
      <div class="w-full min-w-0 max-w-sm">
        <div class="mb-6 flex items-center justify-center gap-2 text-xl font-semibold tracking-tight">
          <span class="inline-flex rounded-lg bg-primary p-2 text-primary-foreground"><af-icon name="boxes" [size]="22"/></span>AssetFlow
        </div>
        <div class="rounded-lg border bg-card p-5 shadow-sm sm:p-8">
          <h1 class="text-2xl font-semibold tracking-tight">Sign in</h1>
          <p class="mt-1 text-sm text-muted-foreground">Use your work account to access AssetFlow.</p>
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
              <div class="relative">
                <input pInputText class="af-input pr-16" id="login-password" [type]="reveal() ? 'text' : 'password'" autocomplete="current-password" maxlength="128"
                formControlName="password" required [attr.aria-invalid]="validation() && !credentials.controls.password.value ? 'true' : null"
                [attr.aria-describedby]="validation() && !credentials.controls.password.value ? 'password-error' : null">
                <button type="button" class="absolute inset-y-0 right-0 px-3 text-sm text-primary"
                  [attr.aria-label]="reveal() ? 'Hide password' : 'Show password'" (click)="reveal.set(!reveal())">{{reveal() ? 'Hide' : 'Show'}}</button>
              </div>
              @if (validation() && !credentials.controls.password.value) { <p id="password-error" class="text-sm text-destructive">Enter your password.</p> }
            </div>
            @if (error()) { <p role="alert" class="rounded-md bg-destructive/10 p-3 text-sm text-destructive [overflow-wrap:anywhere]">{{error()}}</p> }
            <button pButton type="submit" class="af-button w-full" data-variant="primary" [disabled]="pending()">
              <af-icon name="login" [size]="16"/>{{pending() ? 'Signing in…' : 'Sign in'}}
            </button>
            @if (slow()) {
              <p role="status" class="text-sm text-muted-foreground">Still connecting. The server may take a few minutes to wake up. Keep this tab open.</p>
            }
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
  readonly slow = signal(false);
  readonly reveal = signal(false);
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
    this.reveal.set(false);
    this.pending.set(true);
    const notice = setTimeout(() => this.slow.set(true), 5000);
    try {
      await this.session.login(username.trim(), password);
      await this.openWorkspace();
    } catch (error) {
      this.error.set(extractErrorMessage(error, 'Unable to sign in.'));
    } finally {
      clearTimeout(notice);
      this.slow.set(false);
      this.pending.set(false);
    }
  }

  private async openWorkspace() {
    const destination = await findDestination(this.from, this.session, this.client);
    await this.router.navigateByUrl(destination, { replaceUrl: true });
  }
}
