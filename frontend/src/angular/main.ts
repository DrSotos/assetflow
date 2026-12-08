import { JsonPipe } from '@angular/common';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { NavigationEnd, provideRouter, Router, RouterOutlet } from '@angular/router';
import { EditorComponent } from './editor';
import { ModalComponent } from './modal';
import { filter, take } from 'rxjs';
import { routes } from './routes';
import { ContentComponent } from './ui-content';
import { Workspace } from './ui-model';

@Component({
  selector: 'assetflow-root',
  imports: [RouterOutlet, EditorComponent, ModalComponent, ContentComponent, JsonPipe],
  template: `
    @if (loading()) {
      <div role="status" class="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading your workspace…</div>
    }
    <router-outlet />
    @if (workspace.editor(); as editor) { <af-editor [editor]="editor"/> }
    @if (workspace.audit(); as audit) {
      <af-modal [title]="audit.title" (closed)="workspace.audit.set(null)">
        <dl class="grid gap-x-6 gap-y-4 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3">
          @for (entry of audit.details; track entry[0]) {
            <div class="min-w-0">
              <dt class="text-xs font-medium text-muted-foreground">{{entry[0]}}</dt>
              <dd class="mt-1 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]"><af-content [value]="entry[1]"/></dd>
            </div>
          }
        </dl>
        <div class="mt-4 grid gap-3 sm:grid-cols-2">
          <div class="min-w-0"><h3 class="mb-1 text-sm font-medium">Before</h3>
            <pre class="whitespace-pre-wrap rounded-md bg-muted p-3 text-xs [overflow-wrap:anywhere]">{{audit.before == null ? '—' : (audit.before | json)}}</pre>
          </div>
          <div class="min-w-0"><h3 class="mb-1 text-sm font-medium">After</h3>
            <pre class="whitespace-pre-wrap rounded-md bg-muted p-3 text-xs [overflow-wrap:anywhere]">{{audit.after == null ? '—' : (audit.after | json)}}</pre>
          </div>
        </div>
      </af-modal>
    }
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

void bootstrapApplication(AppComponent, { providers: [provideHttpClient(withFetch()), provideRouter(routes)] });
