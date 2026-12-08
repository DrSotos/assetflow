import type { Option } from '../ui-model';
import type { Lookup } from './lookups';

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
  successMessage?: () => string;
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
export function lookupField(name: string, label: string, load: Lookup,
  config: Pick<Field, 'required' | 'initial' | 'exclude' | 'waitForOptions'> = {}): Field {
  return { name, label, lookup: load, ...config };
}
