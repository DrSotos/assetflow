import { JsonPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { ModalComponent } from '../modal';
import { ContentComponent } from '../ui-content';
import { Workspace } from '../workspace';

@Component({
  selector: 'af-audit-dialog',
  imports: [ModalComponent, ContentComponent, JsonPipe],
  template: `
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
  `,
})
export class AuditDialogComponent {
  readonly workspace = inject(Workspace);
}
