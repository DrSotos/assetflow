import { providePrimeNG } from 'primeng/config';
import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { NavigationEnd, provideRouter, Router, RouterOutlet } from '@angular/router';
import { EditorComponent } from './forms/editor';
import { filter, take } from 'rxjs';
import { routes } from './routes';
import { AuditDialogComponent } from './pages/audit-dialog';
import { Workspace } from './workspace';

@Component({
  selector: 'assetflow-root',
  imports: [RouterOutlet, EditorComponent, AuditDialogComponent],
  template: `
    @if (loading()) {
      <div role="status" class="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading your workspace…</div>
    }
    <router-outlet />
    @if (workspace.editor(); as editor) { <af-editor [editor]="editor"/> }
    <af-audit-dialog />
    @if (workspace.toast(); as toast) {
      <div [attr.role]="toast.error ? 'alert' : 'status'" [class.text-destructive]="toast.error"
        class="fixed inset-x-3 bottom-3 z-50 max-w-sm break-words rounded-md border bg-card p-4 text-sm shadow-lg sm:inset-x-auto sm:right-4">
        {{toast.text}}
      </div>
    }
  `,
})
class AppComponent {
  readonly workspace = inject(Workspace);
  readonly loading = signal(true);

  constructor() {
    inject(Router).events.pipe(filter(event => event instanceof NavigationEnd), take(1))
      .subscribe(() => this.loading.set(false));
  }
}

const assetFlow = definePreset(Aura, {
  semantic: {
    primary: { 400: '{blue.400}', 500: '{blue.500}', 600: '{blue.600}', 700: '{blue.700}' },
    focusRing: { width: '2px', style: 'solid', color: 'hsl(var(--ring))', offset: '2px' },
  },
});

void bootstrapApplication(AppComponent, { providers: [
  provideHttpClient(withFetch()), provideRouter(routes),
  providePrimeNG({ theme: { preset: assetFlow, options: { darkModeSelector: '.dark', cssLayer: true } } }),
] });
