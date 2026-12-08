import { AfterViewInit, Component, ElementRef, OnDestroy, input, output, viewChild } from '@angular/core';

let modalId = 0;
@Component({
  selector: 'af-modal',
  template: `
    <dialog #dialog class="af-dialog border bg-card text-card-foreground shadow-xl" [attr.aria-labelledby]="id"
      (cancel)="cancel($event)" (click)="outside($event)" (keydown)="trap($event)">
      <div #panel tabindex="-1" autofocus class="flex max-h-[100dvh] flex-col outline-none sm:max-h-[calc(100dvh-2rem)]">
        <header class="flex shrink-0 items-start justify-between gap-3 border-b px-4 py-4 sm:px-6">
          <div class="min-w-0">
            <h2 [id]="id" class="break-words text-lg font-semibold">{{title()}}</h2>
            @if (message()) { <p class="mt-1 break-words text-sm text-muted-foreground">{{message()}}</p> }
          </div>
          <button type="button" class="af-button" data-variant="link" aria-label="Close modal" [disabled]="busy()" (click)="closed.emit()">✕</button>
        </header>
        <div class="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6"><ng-content /></div>
        <ng-content select="[footer]" />
      </div>
    </dialog>
  `,
})
export class ModalComponent implements AfterViewInit, OnDestroy {
  readonly title = input.required<string>();
  readonly message = input<string>();
  readonly busy = input(false);
  readonly focusOnTouch = input(false);
  readonly closed = output<void>();
  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  readonly id = 'dialog-title-' + ++modalId;
  private focusFrame = 0;
  private previous: HTMLElement | null = null;
  private previousOverflow = '';

  ngAfterViewInit() {
    this.previous = document.activeElement as HTMLElement | null;
    this.previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    this.dialog().nativeElement.showModal();
    this.focusFrame = requestAnimationFrame(() => {
      const panel = this.panel().nativeElement;
      const firstField = this.focusOnTouch() || !window.matchMedia('(pointer: coarse)').matches
        ? this.focusable().find(node => node.matches('input, textarea, select')) : undefined;
      (firstField ?? panel).focus({ preventScroll: true });
    });
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.focusFrame);
    this.dialog()?.nativeElement.close();
    document.body.style.overflow = this.previousOverflow;
    const previous = this.previous;
    requestAnimationFrame(() => { if (previous?.isConnected) previous.focus({ preventScroll: true }); });
  }

  cancel(event: Event) {
    event.preventDefault();
    if (!this.busy()) this.closed.emit();
  }

  outside(event: MouseEvent) {
    if (event.target === this.dialog().nativeElement && !this.busy()) this.closed.emit();
  }

  trap(event: KeyboardEvent) {
    if (event.key !== 'Tab') return;
    const nodes = this.focusable();
    const active = document.activeElement as HTMLElement;
    if (!nodes.includes(active) || active === (event.shiftKey ? nodes[0] : nodes.at(-1))) {
      event.preventDefault();
      (event.shiftKey ? nodes.at(-1) : nodes[0])?.focus();
    }
  }

  private focusable() {
    return [...this.dialog().nativeElement.querySelectorAll<HTMLElement>(
      'button:enabled, input:enabled:not([type="hidden"]), select:enabled, textarea:enabled, a[href], summary, [tabindex="0"]',
    )].filter(element => element.getClientRects().length > 0);
  }
}
