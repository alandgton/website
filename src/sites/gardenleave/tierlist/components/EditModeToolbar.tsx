import React, { useCallback, useRef, useState } from 'react';
import {
  FileJson,
  History,
  Lock,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Save,
} from 'lucide-react';
import { useDismissablePopover } from '../../../shared/hooks';

interface EditModeToolbarProps {
  version: number;
  isDirty: boolean;
  isSaving: boolean;
  onAddItem: () => void;
  onSave: () => void;
  onDiscard: () => void;
  onOpenHistory: () => void;
  onDownloadJson: () => void;
  onLock: () => void;
}

interface SecondaryAction {
  id: string;
  desktopLabel: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClassName: string;
  mobileTextClassName: string;
  desktopClassName: string;
  onClick: () => void;
  dividerBefore?: boolean;
  onlyWhenDirty?: boolean;
}

export const EditModeToolbar: React.FC<EditModeToolbarProps> = ({
  version,
  isDirty,
  isSaving,
  onAddItem,
  onSave,
  onDiscard,
  onOpenHistory,
  onDownloadJson,
  onLock,
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback(() => setIsMobileMenuOpen(false), []);

  useDismissablePopover(isMobileMenuOpen, mobileMenuRef, closeMenu);

  const secondaryActions: SecondaryAction[] = [
    {
      id: 'discard',
      desktopLabel: 'Discard',
      mobileLabel: 'Discard Changes',
      icon: RotateCcw,
      iconClassName: 'h-3.5 w-3.5',
      mobileTextClassName: 'text-amber-200',
      desktopClassName: 'text-slate-300 hover:bg-slate-800',
      onClick: onDiscard,
      onlyWhenDirty: true,
    },
    {
      id: 'history',
      desktopLabel: 'History',
      mobileLabel: 'History',
      icon: History,
      iconClassName: 'h-3.5 w-3.5 text-sky-400',
      mobileTextClassName: 'text-slate-200',
      desktopClassName: 'text-slate-300 hover:bg-slate-800',
      onClick: onOpenHistory,
    },
    {
      id: 'json',
      desktopLabel: 'JSON',
      mobileLabel: 'JSON Backup',
      icon: FileJson,
      iconClassName: 'h-3.5 w-3.5 text-slate-400',
      mobileTextClassName: 'text-slate-200',
      desktopClassName: 'text-slate-300 hover:bg-slate-800',
      onClick: onDownloadJson,
    },
    {
      id: 'lock',
      desktopLabel: 'Lock',
      mobileLabel: 'Lock',
      icon: Lock,
      iconClassName: 'h-3.5 w-3.5',
      mobileTextClassName: 'text-rose-200',
      desktopClassName: 'text-slate-300 hover:border-rose-500/40 hover:text-rose-200',
      onClick: onLock,
      dividerBefore: true,
    },
  ];

  const visibleSecondary = secondaryActions.filter((a) => !a.onlyWhenDirty || isDirty);

  return (
    <section
      data-testid="edit-mode-toolbar"
      className="fixed bottom-0 inset-x-0 z-30 border-t border-sky-500/35 bg-slate-900/95 backdrop-blur-md px-3 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.45)] sm:static sm:z-auto sm:rounded-2xl sm:border sm:bg-sky-950/25 sm:px-3.5 sm:py-2.5 sm:shadow-none flex items-center justify-between gap-2 sm:gap-2.5 sm:flex-wrap"
    >
      <div className="flex flex-1 sm:flex-none sm:flex-wrap items-center gap-2 text-xs">
        <button
          type="button"
          onClick={onAddItem}
          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 transition whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add Item</span>
        </button>

        <button
          type="button"
          disabled={!isDirty || isSaving}
          onClick={onSave}
          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 transition disabled:opacity-40 whitespace-nowrap"
        >
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isSaving ? 'Saving…' : 'Save Changes'}</span>
          {isDirty && !isSaving && (
            <span
              className="sm:hidden h-1.5 w-1.5 rounded-full bg-amber-950 shrink-0"
              aria-hidden="true"
            />
          )}
        </button>

        {isDirty && (
          <button
            type="button"
            onClick={onDiscard}
            className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 px-2.5 py-1.5 text-slate-300 transition"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Discard</span>
          </button>
        )}

        <span className="hidden sm:inline font-mono text-[11px] text-slate-400">
          v{version || 0}
          {isDirty ? ' · unsaved changes' : ' · synced'}
        </span>
      </div>

      {/* Mobile overflow menu */}
      <div ref={mobileMenuRef} className="relative sm:hidden shrink-0">
        <button
          type="button"
          aria-label="More edit actions"
          aria-expanded={isMobileMenuOpen}
          onClick={() => setIsMobileMenuOpen((open) => !open)}
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700/90 bg-slate-800/80 text-slate-200 hover:bg-slate-800 transition"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>

        {isMobileMenuOpen && (
          <div className="absolute bottom-full right-0 mb-2 w-48 rounded-2xl border border-slate-800 bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur-md z-50 text-xs space-y-0.5">
            <div className="px-2.5 py-1.5 font-mono text-[11px] text-slate-400 border-b border-slate-800 mb-1">
              v{version || 0}
              {isDirty ? ' · unsaved' : ' · synced'}
            </div>
            {visibleSecondary.map((action) => {
              const Icon = action.icon;
              return (
                <React.Fragment key={action.id}>
                  {action.dividerBefore && <div className="my-1 h-px bg-slate-800" />}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      action.onClick();
                    }}
                    className={`w-full flex items-center gap-2 rounded-xl px-2.5 py-2.5 text-left hover:bg-slate-800 transition ${action.mobileTextClassName}`}
                  >
                    <Icon className={action.iconClassName} aria-hidden="true" />
                    <span>{action.mobileLabel}</span>
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop secondary actions */}
      <div className="hidden sm:flex flex-wrap items-center gap-1.5 text-xs">
        {visibleSecondary
          .filter((a) => a.id !== 'discard')
          .map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                onClick={action.onClick}
                className={`inline-flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/80 px-2.5 py-1.5 transition ${action.desktopClassName}`}
              >
                <Icon className={action.iconClassName} aria-hidden="true" />
                <span>{action.desktopLabel}</span>
              </button>
            );
          })}
      </div>
    </section>
  );
};
