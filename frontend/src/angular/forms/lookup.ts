import { Component, OnDestroy, OnInit, input, output, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { extractErrorMessage } from '../api/api-client';
import type { Field } from './editor-model';
import type { Option } from '../ui-model';

@Component({
  selector: 'af-lookup',
  imports: [ReactiveFormsModule],
  template: `
    <div class="space-y-2">
      <input #searchInput class="af-input" type="search" [attr.aria-label]="'Search ' + field().label.toLowerCase() + ' options'"
        [placeholder]="'Search ' + field().label.toLowerCase()" (input)="search(searchInput.value)" (keydown.enter)="applySearch($event, searchInput.value)">
      <select #selection class="af-input" [id]="fieldId()" [name]="field().name" [formControl]="control()"
        [required]="!!field().required" [attr.aria-busy]="loading() || null" (change)="choose(selection.value)">
        <option value="">{{loading() ? 'Loading…' : field().required ? 'Select an option' : 'None'}}</option>
        @for (option of items(); track option.value) { <option [value]="option.value">{{option.label}}</option> }
      </select>
      @if (error()) { <p role="alert" class="text-sm text-destructive">{{error()}} <button type="button" class="af-button" (click)="load()">Retry</button></p> }
      @if (!loading() && pages() > 1) {
        <div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <button type="button" class="af-button" [disabled]="page() === 0" (click)="step(-1)">Previous options</button>
          <span>{{page() + 1}} / {{pages()}}</span>
          <button type="button" class="af-button" [disabled]="page() + 1 >= pages()" (click)="step(1)">Next options</button>
        </div>
      }
    </div>
  `,
})
export class LookupComponent implements OnInit, OnDestroy {
  readonly field = input.required<Field>();
  readonly fieldId = input.required<string>();
  readonly control = input.required<FormControl>();
  readonly ready = output<boolean>();
  readonly loading = signal(true);
  readonly error = signal('');
  readonly items = signal<Option[]>([]);
  readonly page = signal(0);
  readonly pages = signal(0);
  private term = '';
  private selected?: Option;
  private timer?: ReturnType<typeof setTimeout>;
  private version = 0;

  ngOnInit() {
    this.selected = this.field().initial;
    if (this.selected) this.items.set([this.selected]);
    void this.load();
  }

  ngOnDestroy() { this.version++; clearTimeout(this.timer); }
  choose(value: string) { this.selected = this.items().find(item => item.value === value); }
  search(value: string) {
    clearTimeout(this.timer);
    this.version++;
    this.block();
    this.timer = setTimeout(() => this.apply(value), 250);
  }
  applySearch(event: Event, value: string) {
    event.preventDefault();
    clearTimeout(this.timer);
    if (value.trim() !== this.term || this.loading()) this.apply(value);
  }
  step(offset: number) { this.page.update(page => page + offset); void this.load(); }

  private apply(value: string) { this.term = value.trim(); this.page.set(0); void this.load(); }
  private block() {
    this.loading.set(true);
    this.error.set('');
    if (this.field().waitForOptions) {
      this.control().disable();
      this.items.set([]);
      this.ready.emit(false);
    }
  }

  async load() {
    const version = ++this.version;
    this.block();
    try {
      const result = await this.field().lookup!(this.term, this.page());
      if (version !== this.version) return;
      const items = result.content.filter(row => row.id !== this.field().exclude)
        .map(row => ({ value: row.id, label: row.label }));
      if (this.selected && !items.some(item => item.value === this.selected?.value)) items.unshift(this.selected);
      this.items.set(items);
      this.pages.set(result.totalPages);
      this.control().enable();
      this.ready.emit(true);
    } catch (error) {
      if (version === this.version) this.error.set(extractErrorMessage(error));
    } finally {
      if (version === this.version) this.loading.set(false);
    }
  }
}
