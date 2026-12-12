import type { PageResponse } from '@/types/api';
import type { Workspace } from './workspace';

export interface Option { value: string; label: string }
export const labelOf = (value: string) => value.toLowerCase().replaceAll('_', ' ').replace(/^./, letter => letter.toUpperCase());
export const options = (values: readonly string[]): Option[] => values.map(value => ({ value, label: labelOf(value) }));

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
  wide?: boolean;
  empty?: string;
}
export interface Control { label: string; value: string; items: Option[]; allowEmpty?: boolean; change: (value: string) => void }
export interface DateRange { from: string; to: string; apply: (from: string, to: string) => void }
export interface Metric { label: string; value: Content; detail?: string; icon?: string }
export interface Overview {
  people: Metric[];
  followUp: Metric[];
  stock: { label: string; count: number; color: string; value: Content }[];
  total: Content;
  trend: { month: string; count: number }[];
}
export interface View {
  overview?: Overview;
  guidance?: { title: string; message: string; status: string };
  layout?: 'planning' | 'profile';
  title: string;
  description?: string;
  actions?: Action[];
  back?: Action;
  headerFilters?: Control[];
  controls?: Control[];
  dateRange?: DateRange;
  controlHelp?: string;
  sectionGrid?: boolean;
  details?: Detail[];
  metrics?: Metric[];
  table?: TableView;
  sections?: Section[];
  empty?: string;
  emptyDescription?: string;
}

export type PageLoader = (workspace: Workspace, id: string, url: URLSearchParams) => View | Promise<View>;
