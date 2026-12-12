import { Tag } from 'primeng/tag';
import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Cell, Content } from './ui-model';

@Component({
  selector: 'af-content',
  imports: [RouterLink, Tag],
  host: { class: 'contents' },
  template: `
    @if (cell().to; as path) {
      <a class="font-medium text-primary hover:underline" [routerLink]="url(path)" [state]="{ listUrl: router.url }"
        [attr.aria-label]="cell().aria || null">{{text()}}</a>
    } @else if (cell().code) {
      <code class="break-all">{{text() || '—'}}</code>
    } @else if (text() != null && text() !== '') {
      <span>{{text()}}</span>
    }
    @if (cell().secondary; as note) { <div class="text-xs text-muted-foreground">{{note}}</div> }
    @if (cell().status; as status) {
      <p-tag class="af-badge" [rounded]="true" [attr.data-status]="status" [value]="status.replaceAll('_', ' ')"/>
    }
    @if (actions().length) {
      <span class="inline-flex flex-wrap gap-2">
        @for (action of actions(); track action.label) {
          @if (action.to; as to) {
            <a class="af-button" [attr.data-variant]="action.variant || 'outline'" [routerLink]="url(to)"
              [attr.aria-label]="action.aria || null">{{action.label}}</a>
          } @else {
            <button type="button" class="af-button" [attr.data-variant]="action.variant || 'outline'" [disabled]="!!action.disabled"
              [attr.aria-label]="action.aria || null" (click)="action.run?.()">{{action.label}}</button>
          }
        }
      </span>
    }
    @if (value() == null || value() === '') { — }
  `,
})
export class ContentComponent {
  readonly value = input<Content>();
  readonly cell = computed<Cell>(() => {
    const value = this.value();
    return value !== null && typeof value === 'object' ? value : { text: value };
  });
  readonly router = inject(Router);
  readonly text = computed(() => {
    const value = this.cell().text;
    return typeof value === 'function' ? value() : value;
  });
  readonly actions = computed(() => {
    const value = this.cell().actions;
    return (typeof value === 'function' ? value() : value) ?? [];
  });
  url(path: string) { return this.router.parseUrl(path); }
}
