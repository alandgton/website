import React, { useEffect } from 'react';
import { History, RotateCcw, X } from 'lucide-react';
import { DISTRIBUTION_META } from '../../../tiers/core/tierDistributions';
import { TierListRevision } from '../types';

interface RevisionsModalProps {
  isOpen: boolean;
  categoryLabel: string;
  revisions: TierListRevision[];
  isLoading: boolean;
  error: string | null;
  onClose: () => void;
  onRestore: (revision: TierListRevision) => void;
}

function formatTimestamp(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso || 'Unknown time';
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const RevisionsModal: React.FC<RevisionsModalProps> = ({
  isOpen,
  categoryLabel,
  revisions,
  isLoading,
  error,
  onClose,
  onRestore,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${categoryLabel} Revision History`}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border-t sm:border border-slate-800 bg-slate-900 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-5 shadow-2xl space-y-3 max-h-[85dvh] flex flex-col"
      >
        <div
          className="sm:hidden mx-auto h-1 w-10 rounded-full bg-slate-700/80 shrink-0"
          aria-hidden="true"
        />
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-bold text-white">{categoryLabel} History</h2>
              <p className="text-xs text-slate-400">
                Load any saved D1 snapshot into your draft, then click Save to publish it.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close history modal"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="overflow-y-auto space-y-2 pr-0.5 flex-1">
          {isLoading ? (
            <p className="text-xs text-slate-400 py-6 text-center">Loading saved revisions…</p>
          ) : revisions.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No saved revisions yet.</p>
          ) : (
            revisions.map((rev) => (
              <div
                key={rev.id}
                className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-sky-300">v{rev.version}</span>
                    <span className="text-slate-400 font-mono">
                      {formatTimestamp(rev.createdAt)}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                    {rev.items.length} items ·{' '}
                    {DISTRIBUTION_META[rev.tierConfig.distribution]?.label ??
                      rev.tierConfig.distribution}{' '}
                    ({rev.tierConfig.tierCount} tiers)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRestore(rev)}
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:border-sky-500/45 hover:text-sky-200 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Load</span>
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
