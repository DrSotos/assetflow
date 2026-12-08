import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { PageResponse } from '@/types/api';
import type { AssetStatus } from '@/types/api';
import { extractErrorMessage } from './api-client';
import { DomainApi } from './domain-api';
import { Session } from './session';

export interface Option { value: string; label: string }
export type Lookup = (search: string, page: number) => Promise<PageResponse<{ id: string; label: string }>>;
export interface Field {
  name: string;
  label: string;
  value?: string | number | boolean | null;
  type?: 'text' | 'email' | 'password' | 'number' | 'date' | 'textarea' | 'checkbox';
  required?: boolean;
  items?: Option[];
  loadItems?: () => Promise<Option[]>;
  lookup?: Lookup;
  initial?: Option;
  exclude?: string;
  roles?: (Option & { checked: boolean; description: string | null; permissions: string[] })[];
  masked?: boolean;
  waitForOptions?: boolean;
  min?: number;
  max?: number;
  step?: number;
  minLength?: number;
  maxLength?: number;
  autoComplete?: string;
  help?: string;
}
export type EditorError = string | { field: string; message: string };
export interface Editor {
  title: string;
  fields: Field[];
  submit: (data: FormData) => Promise<unknown>;
  done?: () => void | Promise<unknown>;
  label?: string;
  message?: string;
  destructive?: boolean;
  review?: boolean;
  reviewTitle?: string;
  validate?: (data: FormData) => EditorError | undefined;
}

export const read = (data: FormData, key: string) => String(data.get(key) ?? '').trim();
export const optional = (data: FormData, key: string) => read(data, key) || null;
export const numeric = (data: FormData, key: string) => optional(data, key) === null ? null : Number(read(data, key));
export const labelOf = (value: string) => value.toLowerCase().replace(/(^|_)([a-z])/g, (_, prefix, letter) =>
  (prefix ? ' ' : '') + letter.toUpperCase());
export const options = (values: readonly string[]): Option[] => values.map(value => ({ value, label: labelOf(value) }));

export function lookupField(name: string, label: string, load: Lookup,
  config: Pick<Field, 'required' | 'initial' | 'exclude' | 'waitForOptions'> = {}): Field {
  return { name, label, lookup: load, ...config };
}

function display<T extends { id: string }>(result: PageResponse<T>, label: (row: T) => string) {
  return { ...result, content: result.content.map(row => ({ id: row.id, label: label(row) })) };
}

@Injectable({ providedIn: 'root' })
export class Lookups {
  private readonly api = inject(DomainApi);
  asset = (status?: AssetStatus): Lookup => (search, page) =>
    this.api.assetService.list({ search, page, status }).then(result => display(result, row => `${row.assetTag} · ${row.name}`));
  employee = (active = false): Lookup => (search, page) =>
    this.api.employeeService.list({ search, page, status: active ? 'ACTIVE' : undefined, assignable: active || undefined })
      .then(result => display(result, row => `${row.fullName} · ${row.employeeCode}`));
  department: Lookup = (search, page) => this.api.departmentService.list({ search, page }).then(result => display(result, row => row.name));
  location: Lookup = (search, page) => this.api.locationService.list({ search, page }).then(result => display(result, row => row.name));
  technician: Lookup = (search, page) => this.api.maintenanceService.technicians(search, page).then(result => display(result, row => row.username));
  availableLicense: Lookup = (search, page) => this.api.licenseService.list({ search, page, available: true })
    .then(result => display(result, row => `${row.softwareName} (${row.availableSeats} available)`));
}

export async function allOptions(load: Lookup): Promise<Option[]> {
  const first = await load('', 0);
  const remaining = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) },
    (_, index) => load('', index + 1)));
  return [first, ...remaining].flatMap(page => page.content.map(row => ({ value: row.id, label: row.label })));
}

export interface Action {
  label: string;
  run?: () => unknown;
  to?: string;
  variant?: 'outline' | 'danger' | 'primary' | 'link';
  disabled?: boolean;
  aria?: string;
}
export interface Cell {
  text?: string | number | null | (() => string);
  secondary?: string | null;
  to?: string;
  aria?: string;
  status?: string;
  code?: boolean;
  actions?: Action[] | (() => Action[]);
}
export type Content = Cell | string | number | null | undefined;
export const link = (text: string | null | undefined, to: string, secondary?: string, aria?: string): Cell =>
  ({ text, to, secondary, aria });
export const badge = (status: string): Cell => ({ status });
export const action = (label: string, run: () => unknown, variant: Action['variant'] = 'outline', disabled = false): Action =>
  ({ label, run, variant, disabled });
export type Detail = [string, Content];
export interface Column<T> { label: string; show: (row: T) => Content; compact?: 'detail' | 'wide-only'; sort?: string }
export interface Filter { name: string; label: string; items: Option[]; mandatory?: boolean }
export type TableQuery = Record<string, string> & { search: string; sort: string };
export interface TableView {
  read: (query: TableQuery, page: number) => Promise<PageResponse<{ id: string; cells: Content[] }>>;
  columns: { label: string; compact?: 'detail' | 'wide-only'; sort?: string }[];
  filters?: Filter[];
  search?: string;
  defaults?: Partial<TableQuery>;
  routeState?: boolean;
  columnSettings?: string[];
  primaryActions?: Action[];
  poll?: number;
  manualFilters?: string[];
}

export function records<T extends { id: string }>(columns: Column<T>[],
  read: (query: TableQuery, page: number) => Promise<PageResponse<T>>,
  settings: Omit<TableView, 'read' | 'columns'> = {}): TableView {
  return { ...settings, columns, read: async (query, page) => {
    const result = await read(query, page);
    return { ...result, content: result.content.map(row => ({ id: row.id, cells: columns.map(column => column.show(row)) })) };
  } };
}

export interface Section {
  title: string;
  details?: Detail[];
  list?: { id: string; title: Content; detail?: Content }[];
  table?: TableView;
  actions?: Action[];
  bars?: { label: string; count: number }[];
  trend?: { month: string; count: number }[];
  wide?: boolean;
  empty?: string;
}
export interface Control { label: string; value: string; items: Option[]; allowEmpty?: boolean; change: (value: string) => void }
export interface View {
  title: string;
  description?: string;
  actions?: Action[];
  back?: Action;
  headerFilters?: Control[];
  controls?: Control[];
  controlHelp?: string;
  sectionGrid?: boolean;
  details?: Detail[];
  metrics?: { label: string; value: Content; detail?: string; icon?: string }[];
  table?: TableView;
  sections?: Section[];
  empty?: string;
  emptyDescription?: string;
}
export interface AuditDialog { title: string; details: Detail[]; before: unknown; after: unknown }

@Injectable({ providedIn: 'root' })
export class Workspace {
  readonly api = inject(DomainApi);
  readonly lookups = inject(Lookups);
  readonly session = inject(Session);
  readonly router = inject(Router);
  readonly revision = signal(0);
  readonly editor = signal<Editor | null>(null);
  readonly audit = signal<AuditDialog | null>(null);
  readonly searchOpen = signal(false);
  readonly dark = signal(localStorage.getItem('assetflow_theme') === 'dark');
  readonly toast = signal<{ text: string; error: boolean } | null>(null);
  private toastTimer?: ReturnType<typeof setTimeout>;
  private editorOrigin: HTMLElement | null = null;

  constructor() { document.documentElement.classList.toggle('dark', this.dark()); }

  toggleTheme() {
    this.dark.update(value => !value);
    localStorage.setItem('assetflow_theme', this.dark() ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', this.dark());
  }

  edit(editor: Editor) {
    this.editorOrigin = document.activeElement as HTMLElement | null;
    this.editor.set(editor);
  }
  closeEditor() {
    this.editor.set(null);
    const origin = this.editorOrigin;
    this.editorOrigin = null;
    requestAnimationFrame(() => { if (origin?.isConnected) origin.focus({ preventScroll: true }); });
  }
  refresh() { this.revision.update(value => value + 1); }
  notify(text: string, error = false) {
    clearTimeout(this.toastTimer);
    this.toast.set({ text, error });
    this.toastTimer = setTimeout(() => this.toast.set(null), 4_000);
  }
  async run(operation: () => Promise<unknown>, success?: string) {
    try {
      await operation();
      this.refresh();
      if (success) this.notify(success);
    } catch (error) {
      this.notify(extractErrorMessage(error), true);
    }
  }
}

export type PageLoader = (workspace: Workspace, id: string, url: URLSearchParams) => View | Promise<View>;
