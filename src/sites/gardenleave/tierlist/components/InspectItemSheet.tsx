import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { BottomSheetModal } from '../../../shared/BottomSheetModal';
import { RankedItem, TierAssignment } from '../../../tiers/core/types';

interface InspectItemSheetProps {
  assignments: readonly TierAssignment<RankedItem>[];
  inspectedIndex: number;
  contextLabel?: string | null;
  disableKeyboardNav: boolean;
  onSelectId: (id: string | null) => void;
}

export const InspectItemSheet: React.FC<InspectItemSheetProps> = ({
  assignments,
  inspectedIndex,
  contextLabel = null,
  disableKeyboardNav,
  onSelectId,
}) => {
  const entry = inspectedIndex >= 0 ? assignments[inspectedIndex] : null;
  const total = assignments.length;

  useEffect(() => {
    if (!entry || disableKeyboardNav) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowLeft' && inspectedIndex > 0) {
        e.preventDefault();
        onSelectId(assignments[inspectedIndex - 1].item.id);
      } else if (e.key === 'ArrowRight' && inspectedIndex < total - 1) {
        e.preventDefault();
        onSelectId(assignments[inspectedIndex + 1].item.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [assignments, disableKeyboardNav, entry, inspectedIndex, onSelectId, total]);

  if (!entry) return null;

  return (
    <BottomSheetModal
      isOpen
      ariaLabel={entry.item.title}
      onClose={() => onSelectId(null)}
      backdropClassName="bg-slate-950/75"
      panelClassName="sm:p-4 space-y-3 max-h-[88dvh]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`h-9 w-9 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${entry.style.railBg} ${entry.style.railText}`}
          >
            {entry.tierLabel}
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-white truncate flex items-center gap-1.5">
              {entry.item.flag && <span aria-hidden="true">{entry.item.flag}</span>}
              <span className="truncate">{entry.item.title}</span>
            </h3>
            <p className="text-xs font-mono text-slate-400">
              Rank #{entry.rank} of {total}
              {contextLabel ? ` · ${contextLabel}` : ''}
              {entry.item.date ? ` · ${entry.item.date}` : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close details"
          onClick={() => onSelectId(null)}
          className="p-2 sm:p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {entry.item.image && (
        <img
          src={entry.item.image}
          alt={entry.item.title}
          className="w-full aspect-[16/10] object-cover rounded-xl border border-slate-800 bg-slate-950"
        />
      )}

      <div className="space-y-1.5 text-xs">
        {(entry.item.city || entry.item.country) && (
          <div className="font-mono text-slate-400">
            {[entry.item.city, entry.item.country]
              .filter((v, i, arr) => v && arr.indexOf(v) === i)
              .join(', ')}
            {entry.item.subtitle &&
            entry.item.subtitle !== entry.item.city &&
            entry.item.subtitle !== entry.item.country
              ? ` · ${entry.item.subtitle}`
              : ''}
          </div>
        )}
        {entry.item.details && (
          <p className="text-sm text-slate-200 leading-relaxed">{entry.item.details}</p>
        )}
      </div>

      {total > 1 && (
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/90 text-xs">
          <button
            type="button"
            aria-label="Previous item"
            disabled={inspectedIndex <= 0}
            onClick={() => onSelectId(assignments[inspectedIndex - 1].item.id)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-800/70 hover:bg-slate-800 px-3 py-2 min-h-[44px] sm:min-h-0 font-medium text-slate-200 disabled:opacity-35 transition"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Previous</span>
          </button>
          <span className="font-mono text-slate-400 tabular-nums">
            #{entry.rank} / {total}
          </span>
          <button
            type="button"
            aria-label="Next item"
            disabled={inspectedIndex >= total - 1}
            onClick={() => onSelectId(assignments[inspectedIndex + 1].item.id)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-800/70 hover:bg-slate-800 px-3 py-2 min-h-[44px] sm:min-h-0 font-medium text-slate-200 disabled:opacity-35 transition"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </BottomSheetModal>
  );
};
