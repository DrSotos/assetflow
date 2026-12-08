import { Component, OnDestroy, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { extractErrorMessage } from './api-client';
import { ModalComponent } from './modal';
import { Workspace } from './ui-model';

interface SearchGroup { title: string; path: string; results: { id: string; name: string }[]; error?: string }

@Component({
  selector: 'af-global-search',
  imports: [ModalComponent, RouterLink],
  template: `
    <af-modal title="Search workspace" (closed)="close()" [focusOnTouch]="true">
      <div class="space-y-4">
        <form class="flex gap-2" (submit)="submit($event, field.value)">
          <input #field class="af-input" aria-label="Search workspace" placeholder="Search workspace" (input)="change(field.value)">
          <button type="submit" class="af-button">Search</button>
        </form>
        @if (loading()) { <p role="status" class="text-sm text-muted-foreground">Searching…</p> }
        @for (group of groups(); track group.title) {
          <section class="space-y-1">
            <h3 class="text-sm font-semibold">{{group.title}}</h3>
            @if (group.error) {
              <p role="alert" class="text-sm text-destructive">{{group.error}} <button class="af-button" (click)="search(field.value)">Retry</button></p>
            } @else if (group.results.length) {
              <ul>
                @for (item of group.results; track item.id) {
                  <li><a class="flex min-h-11 items-center rounded-md px-2 py-1.5 text-sm text-primary hover:bg-muted [overflow-wrap:anywhere] sm:min-h-8"
                    [routerLink]="[group.path, item.id]" (click)="close()">{{item.name}}</a></li>
                }
              </ul>
            } @else { <p class="text-sm text-muted-foreground">No matches</p> }
          </section>
        }
      </div>
    </af-modal>
  `,
})
export class GlobalSearchComponent implements OnDestroy {
  private readonly workspace = inject(Workspace);
  readonly groups = signal<SearchGroup[]>([]);
  readonly loading = signal(false);
  private timer?: ReturnType<typeof setTimeout>;
  private version = 0;

  close() { this.workspace.searchOpen.set(false); }
  ngOnDestroy() { this.version++; clearTimeout(this.timer); }
  change(value: string) {
    clearTimeout(this.timer);
    this.version++;
    this.groups.set([]);
    this.loading.set(Boolean(value.trim()));
    this.timer = setTimeout(() => void this.search(value), 300);
  }
  submit(event: Event, value: string) {
    event.preventDefault();
    clearTimeout(this.timer);
    void this.search(value);
  }

  async search(value: string) {
    const search = value.trim();
    const version = ++this.version;
    if (!search) { this.groups.set([]); this.loading.set(false); return; }
    this.loading.set(true);
    const { api, session } = this.workspace;
    const run = async (title: string, path: string, load: () => Promise<SearchGroup['results']>): Promise<SearchGroup> => {
      try { return { title, path, results: await load() }; }
      catch (error) { return { title, path, results: [], error: extractErrorMessage(error) }; }
    };
    const groups = await Promise.all([
      ...(session.has('ASSET_READ') ? [run('Assets', '/assets', () => api.assetService.list({ search, size: 5 })
        .then(page => page.content.map(row => ({ id: row.id, name: `${row.assetTag} · ${row.name}` }))))] : []),
      ...(session.has('EMPLOYEE_READ') ? [run('Employees', '/employees', () => api.employeeService.list({ search, size: 5 })
        .then(page => page.content.map(row => ({ id: row.id, name: row.fullName }))))] : []),
      ...(session.has('LICENSE_READ') ? [run('Software licenses', '/licenses', () => api.licenseService.list({ search, size: 5 })
        .then(page => page.content.map(row => ({ id: row.id, name: row.softwareName }))))] : []),
    ]);
    if (version === this.version) {
      this.groups.set(groups);
      this.loading.set(false);
    }
  }
}
