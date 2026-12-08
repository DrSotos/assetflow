import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { extractErrorMessage } from './api/api-client';
import { DomainApi } from './api/domain-api';
import type { Editor } from './forms/editor-model';
import { Lookups } from './forms/lookups';
import { Session } from './session';
import type { Detail } from './ui-model';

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
  private readonly changes = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('assetflow-workspace-changes');

  constructor() {
    document.documentElement.classList.toggle('dark', this.dark());
    this.changes?.addEventListener('message', () => this.revision.update(value => value + 1));
  }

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
  refresh() {
    this.revision.update(value => value + 1);
    this.changes?.postMessage('refresh');
  }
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
