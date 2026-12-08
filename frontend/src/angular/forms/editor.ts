import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormControl, FormRecord, ReactiveFormsModule, Validators } from '@angular/forms';
import { extractErrorMessage } from '../api/api-client';
import { LookupComponent } from './lookup';
import { ModalComponent } from '../modal';
import { Workspace } from '../workspace';
import { type Editor, type EditorError, type Field, read } from './editor-model';
import type { Option } from '../ui-model';

let formId = 0;
@Component({
  selector: 'af-editor',
  imports: [ReactiveFormsModule, LookupComponent, ModalComponent],
  templateUrl: './editor.html',
})
export class EditorComponent implements OnInit {
  readonly workspace = inject(Workspace);
  readonly editor = input.required<Editor>();
  readonly id = 'editor-' + ++formId;
  readonly form = new FormRecord<FormControl>({});
  readonly saving = signal(false);
  readonly error = signal<EditorError | undefined>(undefined);
  readonly review = signal<{ data: FormData; values: [string, string][] } | undefined>(undefined);
  readonly items = signal<Record<string, Option[]>>({});
  readonly loadErrors = signal<Record<string, string>>({});
  readonly blocked = signal(new Set<string>());

  ngOnInit() {
    const fields = this.editor().fields;
    this.blocked.set(new Set(fields.filter(field => field.waitForOptions || field.loadItems).map(field => field.name)));
    for (const field of fields) {
      const initial = field.initial?.value ?? field.value ?? (field.type === 'checkbox' ? false : '');
      this.form.addControl(field.name, new FormControl(initial, field.required ? Validators.required : undefined));
      if (field.type === 'checkbox') this.form.controls[field.name].setValue(initial === true || initial === 'true');
      if (field.loadItems) void this.loadOptions(field);
    }
  }

  inputType(field: Field) {
    if (field.masked) return CSS.supports('-webkit-text-security', 'disc') ? 'text' : 'password';
    return field.type || 'text';
  }

  async loadOptions(field: Field) {
    const control = this.form.controls[field.name];
    control.disable();
    this.loadErrors.update(previous => ({ ...previous, [field.name]: '' }));
    try {
      const items = await field.loadItems!();
      this.items.update(previous => ({ ...previous, [field.name]: items }));
      control.enable();
      this.ready(field.name, true);
    } catch (error) {
      this.loadErrors.update(previous => ({ ...previous, [field.name]: extractErrorMessage(error) }));
    }
  }

  ready(name: string, ready: boolean) {
    this.blocked.update(previous => {
      const next = new Set(previous);
      if (ready) next.delete(name); else next.add(name);
      return next;
    });
  }

  fieldError(name: string) {
    const error = this.error();
    return typeof error === 'object' && error.field === name ? error.message : '';
  }

  globalError() {
    const error = this.error();
    return typeof error === 'string' ? error : '';
  }

  clearFieldError() { if (typeof this.error() === 'object') this.error.set(undefined); }

  async submit(event: Event) {
    event.preventDefault();
    if (this.saving() || this.blocked().size) return;
    const form = event.target as HTMLFormElement;
    const editor = this.editor();
    const existingReview = this.review();
    const data = existingReview?.data ?? new FormData(form);
    if (!existingReview) {
      if (!form.reportValidity()) return;
      const error = editor.validate?.(data);
      this.error.set(error);
      if (error) {
        if (typeof error === 'object') document.getElementById(this.id + '-' + error.field)?.focus();
        return;
      }
      if (editor.review) {
        this.review.set({ data, values: editor.fields.map(field => {
          const control = form.elements.namedItem(field.name);
          const value = control instanceof HTMLSelectElement ? control.selectedOptions[0]?.textContent : read(data, field.name);
          return [field.label, read(data, field.name) ? value || '—' : '—'];
        }) });
        return;
      }
    }
    this.saving.set(true);
    this.error.set(undefined);
    try {
      await editor.submit(data);
      this.workspace.closeEditor();
      this.workspace.refresh();
      await editor.done?.();
      this.workspace.notify(editor.successMessage?.() ?? 'Changes saved');
    } catch (error) {
      this.error.set(extractErrorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}
