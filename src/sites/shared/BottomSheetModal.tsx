import React, { useEffect, useRef } from 'react';

interface BottomSheetModalProps {
  isOpen: boolean;
  ariaLabel: string;
  onClose: () => void;
  /** Optional max width class on sm+ viewports (default `sm:max-w-md`). */
  maxWidthClassName?: string;
  /** Optional form submit handler; when provided renders `<form>` instead of `<div>`. */
  onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void;
  /** Additional panel classes appended after default rounded-sheet chrome. */
  panelClassName?: string;
  /** Additional backdrop classes (e.g. `bg-slate-950/80`). */
  backdropClassName?: string;
  /** Disable Escape / backdrop dismissal while submitting. */
  dismissDisabled?: boolean;
  children: React.ReactNode;
}

/**
 * Accessible modal / mobile bottom-sheet wrapper with backdrop click close,
 * Escape dismissal, focus save/restore, mobile grab bar, and safe-area padding.
 */
export const BottomSheetModal: React.FC<BottomSheetModalProps> = ({
  isOpen,
  ariaLabel,
  onClose,
  maxWidthClassName = 'sm:max-w-md',
  onSubmit,
  panelClassName = '',
  backdropClassName = 'bg-slate-950/80',
  dismissDisabled = false,
  children,
}) => {
  const panelRef = useRef<HTMLElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !dismissDisabled) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (previousFocusRef.current && document.contains(previousFocusRef.current)) {
        previousFocusRef.current.focus();
      }
      previousFocusRef.current = null;
    };
  }, [dismissDisabled, isOpen, onClose]);

  if (!isOpen) return null;

  const basePanelClass = `w-full ${maxWidthClassName} rounded-t-3xl sm:rounded-2xl border-t sm:border border-slate-800 bg-slate-900 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-5 shadow-2xl max-h-[90dvh] overflow-y-auto ${panelClassName}`.trim();

  const handleBackdropClick = () => {
    if (!dismissDisabled) onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={handleBackdropClick}
      className={`fixed inset-0 z-50 ${backdropClassName} backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto`}
    >
      {onSubmit ? (
        <form
          ref={panelRef as React.RefObject<HTMLFormElement>}
          onClick={(e) => e.stopPropagation()}
          onSubmit={onSubmit}
          className={basePanelClass}
        >
          <div
            className="sm:hidden mx-auto h-1 w-10 rounded-full bg-slate-700/80 mb-2"
            aria-hidden="true"
          />
          {children}
        </form>
      ) : (
        <div
          ref={panelRef as React.RefObject<HTMLDivElement>}
          onClick={(e) => e.stopPropagation()}
          className={basePanelClass}
        >
          <div
            className="sm:hidden mx-auto h-1 w-10 rounded-full bg-slate-700/80 mb-2"
            aria-hidden="true"
          />
          {children}
        </div>
      )}
    </div>
  );
};
