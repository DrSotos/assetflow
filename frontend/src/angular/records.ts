import { InputText } from 'primeng/inputtext';
import { Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { filter } from 'rxjs';
import { NavigationEnd } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Content, TableQuery, TableView } from './ui-model';
import { Workspace } from './workspace';
import { ContentComponent } from './ui-content';
import { IconComponent } from './icons';
import { extractErrorMessage } from './api/api-client';
import type { PageResponse } from '@/types/api';

let tableId = 0;
@Component({
  selector: 'af-records',
  imports: [InputText, ContentComponent, FormsModule, IconComponent],
  host: { class: 'block min-w-0' },
  templateUrl: './records.html',
})
export class RecordsComponent {
  readonly table = input.required<TableView>();
  readonly data = signal<PageResponse<{ id: string; cells: Content[] }> | undefined>(undefined);
  readonly error = signal('');
  readonly pending = signal(true);
  readonly query = signal<TableQuery>({ search: '', sort: '' });
  readonly applied = computed(() => {
    const query = this.query();
    const items = (this.table().filters ?? []).flatMap(field => {
      const match = field.items.find(item => item.value === query[field.name]);
      return match && !field.mandatory && match.value
        ? [{ key: field.name, label: field.label, value: match.label }] : [];
    });
    if (query.search) items.unshift({ key: 'search', label: 'Search', value: query.search });
    for (const key of this.table().manualFilters ?? []) {
      if (query[key]) items.push({ key, label: key === 'actionType' ? 'Action' : 'Entity', value: query[key] });
    }
    return items;
  });

  remove(key: string) { this.update({ [key]: this.table().defaults?.[key] ?? '' }); }
  readonly page = signal(0);
  readonly showFilters = signal(false);
  readonly hidden = signal<string[]>([]);
  readonly expanded = signal<Set<string>>(new Set());
  readonly filterId = 'record-filters-' + ++tableId;
  private readonly workspace = inject(Workspace);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private version = 0;
  private config?: TableView;
  private polling?: ReturnType<typeof setInterval>;

  constructor() {
    effect(() => {
      const model = this.table();
      this.workspace.revision();
      if (this.config !== model) {
        if (!this.config) {
          this.hidden.set(model.columnSettings?.slice() ?? []);
          untracked(() => this.readLocation(model));
        }
        this.config = model;
        clearInterval(this.polling);
        if (model.poll) this.polling = setInterval(() => void this.load(), model.poll);
      }
      untracked(() => void this.load(false));
    });
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed()).subscribe(() => {
      if (this.config?.routeState) {
        this.readLocation(this.config);
        void this.load(false);
      }
    });
    this.destroy.onDestroy(() => {
      this.version++;
      clearInterval(this.polling);
    });
  }

  private readLocation(model: TableView) {
    const params = this.router.parseUrl(this.router.url).queryParams;
    const values: TableQuery = { search: '', sort: '', ...model.defaults };
    if (model.routeState) {
      if (model.search && typeof params['search'] === 'string') values.search = params['search'].trim();
      const sort = String(params['sort'] ?? '');
      if (model.columns.some(column => column.sort && [column.sort + ',asc', column.sort + ',desc'].includes(sort))) values.sort = sort;
      for (const field of model.filters ?? []) {
        const value = String(params[field.name] ?? '');
        if (field.items.some(item => item.value === value)) values[field.name] = value;
      }
    }
    this.query.set(values);
    const page = String(params['page'] ?? '');
    this.page.set(model.routeState && /^\d+$/.test(page) && Number(page) <= 2_147_483_647 ? Number(page) : 0);
  }

  update(changes: Record<string, string>, page = 0) {
    const values = { ...this.query(), ...changes };
    if (this.table().routeState) {
      const tree = this.router.parseUrl(this.router.url);
      const params: Record<string, string | number | null> = { ...tree.queryParams, ...changes, page: page || null };
      for (const key of Object.keys(params)) {
        if (!params[key] || params[key] === this.table().defaults?.[key]) delete params[key];
      }
      tree.queryParams = params;
      void this.router.navigateByUrl(tree);
      return;
    }
    this.query.set(values);
    this.page.set(page);
    void this.load(false);
  }

  searchNow(event: Event, value: string) {
    event.preventDefault();
    this.update({ search: value.trim() });
  }

  setFilter(key: string, value: string) { this.update({ [key]: value }); }

  clearFilters() {
    this.update(Object.fromEntries((this.table().filters ?? []).map(item => [item.name, this.table().defaults?.[item.name] || ''])));
  }

  filterCount() { return (this.table().filters ?? []).filter(item => this.query()[item.name] && !item.mandatory).length; }
  visible(index: number) { return !this.hidden().includes(this.table().columns[index].label); }
  columnsHaveDetails() { return this.table().columns.some((column, index) => this.visible(index) && column.compact === 'detail'); }
  toggleColumn(label: string) {
    this.hidden.update(previous => previous.includes(label) ? previous.filter(item => item !== label) : [...previous, label]);
  }
  detailIds(rowId: string) {
    return this.table().columns.flatMap((column, index) =>
      this.visible(index) && column.compact === 'detail' ? [this.filterId + rowId + index] : []).join(' ');
  }

  toggleRow(id: string) {
    this.expanded.update(previous => {
      const copy = new Set(previous);
      if (copy.has(id)) copy.delete(id); else copy.add(id);
      return copy;
    });
  }
  order(key: string) {
    if (this.query().sort === key + ',asc') return 'ascending';
    if (this.query().sort === key + ',desc') return 'descending';
    return null;
  }
  sort(key: string) { this.update({ sort: key + (this.order(key) === 'ascending' ? ',desc' : ',asc') }); }
  submitFilters(event: SubmitEvent) {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    this.update(Object.fromEntries([...data].map(([key, value]) => [key, String(value).trim().toUpperCase()])));
  }

  async load(preserve = true) {
    const version = ++this.version;
    if (!preserve) this.pending.set(true);
    this.error.set('');
    try {
      const result = await this.table().read(this.query(), this.page());
      if (version === this.version) this.data.set(result);
    } catch (error) {
      if (version === this.version) this.error.set(extractErrorMessage(error));
    } finally {
      if (version === this.version) this.pending.set(false);
    }
  }
}
