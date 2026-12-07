import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './Button';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  focusFieldOnTouch?: boolean;
  maxWidth?: 'md' | 'lg' | 'xl' | '2xl';
}

const widthClasses = {
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
};

export function Modal({ open, onClose, title, description, children, footer, focusFieldOnTouch, maxWidth = 'lg' }: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const overlay = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const element = overlay.current;
    const viewport = window.visualViewport;
    if (!open || !element || !viewport || !window.matchMedia?.('(pointer: coarse)').matches) return;
    const updateViewport = () => {
      if (viewport.scale !== 1) {
        element.style.removeProperty('--dialog-height');
        element.style.removeProperty('--dialog-top');
        return;
      }
      element.style.setProperty('--dialog-height', `${viewport.height}px`);
      element.style.setProperty('--dialog-top', `${viewport.offsetTop}px`);
    };
    updateViewport();
    viewport.addEventListener('resize', updateViewport);
    viewport.addEventListener('scroll', updateViewport);
    return () => {
      viewport.removeEventListener('resize', updateViewport);
      viewport.removeEventListener('scroll', updateViewport);
      element.style.removeProperty('--dialog-height');
      element.style.removeProperty('--dialog-top');
    };
  }, [open]);

  useEffect(() => {
    const dialog = panel.current;
    if (!open || !dialog) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusable = () => [...dialog.querySelectorAll<HTMLElement>(
      'button:enabled, input:enabled:not([type="hidden"]), select:enabled, textarea:enabled, a[href], [tabindex="0"]',
    )].filter(element => element.getClientRects().length > 0);
    const firstField = focusFieldOnTouch || !window.matchMedia?.('(pointer: coarse)').matches
      ? focusable().find(element => element.matches('input, select, textarea'))
      : undefined;
    (firstField ?? dialog).focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close.current();
      }
      if (event.key !== 'Tab') return;
      const elements = focusable();
      const first = elements[0];
      const last = elements.at(-1);
      const active = document.activeElement;
      if (!elements.length || !elements.some(element => element === active) || (event.shiftKey ? active === first : active === last)) {
        event.preventDefault();
        ((event.shiftKey ? last : first) ?? dialog).focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus({ preventScroll: true });
    };
  }, [open, focusFieldOnTouch]);

  if (!open) return null;

  return (
    <div
      ref={overlay}
      className="fixed inset-x-0 top-[var(--dialog-top,0px)] z-50 flex h-[var(--dialog-height,100%)] items-center justify-center bg-black/50 backdrop-blur-[1px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
    >
      <div
        ref={panel}
        tabIndex={-1}
        className={cn(
          'flex h-full max-h-full w-full min-w-0 flex-col overflow-hidden bg-card shadow-xl sm:h-auto sm:rounded-xl sm:border',
          widthClasses[maxWidth]
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2 sm:px-6 sm:py-3">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h2 id={titleId} className="text-lg font-semibold text-foreground">
              {title}
            </h2>
            {description && <p id={descriptionId} className="mt-1 text-sm text-muted-foreground">{description}</p>}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close modal"
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">{children}</div>
        {footer && <div className="shrink-0 border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">{footer}</div>}
      </div>
    </div>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  loading?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = true,
  loading = false,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="md" footer={
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button
          type="button"
          variant={destructive ? 'destructive' : 'default'}
          onClick={onConfirm}
          disabled={loading}
        >
          {loading ? 'Processing...' : confirmLabel}
        </Button>
      </div>
    }>
      <p className="text-sm text-muted-foreground">{message}</p>
    </Modal>
  );
}
