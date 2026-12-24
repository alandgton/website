import { useCallback, useEffect, useRef, useState } from 'react';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastState {
  message: string;
  action?: ToastAction;
}

/**
 * Dismisses a popover when clicking outside `containerRef` or pressing Escape.
 */
export function useDismissablePopover(
  isOpen: boolean,
  containerRef: React.RefObject<HTMLElement | null>,
  onClose: () => void
): void {
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [containerRef, isOpen, onClose]);
}

/**
 * Manages transient status toast notifications with automatic timeout cleanup
 * and optional inline action button (e.g. Undo).
 */
export function useToast(defaultDurationMs = 3600) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<number | null>(null);

  const dismissToast = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (message: string, action?: ToastAction, durationMs?: number) => {
      setToast({ message, action });
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      const timeout = durationMs ?? (action ? Math.max(defaultDurationMs, 5000) : defaultDurationMs);
      timerRef.current = window.setTimeout(() => {
        setToast(null);
        timerRef.current = null;
      }, timeout);
    },
    [defaultDurationMs]
  );

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return { toast, showToast, dismissToast };
}
