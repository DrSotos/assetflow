import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { extractErrorMessage } from './api/api-client';
import { ContentComponent } from './ui-content';
import { IconComponent } from './icons';
import { RecordsComponent } from './records';
import type { PageLoader, View } from './ui-model';
import { Workspace } from './workspace';

@Component({
  selector: 'af-page',
  imports: [RouterLink, FormsModule, NgTemplateOutlet, ContentComponent, RecordsComponent, IconComponent],
  templateUrl: './page.html',
})
export class PageComponent {
  private readonly workspace = inject(Workspace);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy = inject(DestroyRef);
  readonly view = signal<View | undefined>(undefined);
  readonly error = signal('');
  private readonly id = signal('');
  private version = 0;
  private timer?: ReturnType<typeof setInterval>;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      const current = params.get('id') ?? '';
      if (current !== this.id()) {
        this.view.set(undefined);
        this.id.set(current);
      }
    });
    effect(() => {
      this.workspace.revision();
      this.id();
      untracked(() => void this.load());
    });
    const data = this.route.snapshot.data;
    if (data['reloadOnQuery']) this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.view()) void this.load();
    });
    if (data['poll']) this.timer = setInterval(() => void this.load(), data['poll'] as number);
    this.destroy.onDestroy(() => { this.version++; clearInterval(this.timer); });
  }

  async load() {
    const version = ++this.version;
    const loader = this.route.snapshot.data['load'] as PageLoader;
    this.error.set('');
    try {
      const view = await loader(this.workspace, this.id(), new URLSearchParams(this.workspace.router.url.split('?')[1]?.split('#')[0] ?? ''));
      if (version === this.version) this.view.set(view);
    } catch (error) {
      if (version === this.version) this.error.set(extractErrorMessage(error));
    }
  }

  width(count: number, rows: { count: number }[]) {
    return 100 * count / Math.max(1, ...rows.map(row => row.count));
  }

  trendPoints(rows: { count: number }[]) {
    return rows.map((row, i) => `${40 + i * 620 / Math.max(1, rows.length - 1)},${185 - this.width(row.count, rows) * 1.5}`).join(' ');
  }

  path(to: string) { return this.workspace.router.parseUrl(to); }

  rangeEndLimit(start: string) {
    if (!start) return '';
    const date = new Date(start + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + 365);
    return date.toISOString().slice(0, 10);
  }
}
