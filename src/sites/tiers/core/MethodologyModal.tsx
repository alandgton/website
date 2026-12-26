import React from 'react';
import {
  BookOpen,
  LayoutGrid,
  ListOrdered,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { BottomSheetModal } from '../../shared/BottomSheetModal';

interface MethodologyFooterButtonProps {
  onClick: () => void;
}

export const MethodologyFooterButton: React.FC<MethodologyFooterButtonProps> = ({
  onClick,
}) => (
  <footer className="pt-3 border-t border-slate-800/60 flex justify-center">
    <button
      type="button"
      data-testid="methodology-trigger"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800/90 bg-slate-900/80 hover:bg-slate-800/90 hover:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-400 hover:text-slate-100 transition"
    >
      <BookOpen className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
      <span>Methodology</span>
    </button>
  </footer>
);

interface MethodologyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PILLARS = [
  {
    id: 'ranked-list',
    title: 'Ranked List — Single Source of Truth',
    icon: ListOrdered,
    iconWrapClass: 'bg-sky-500/15 border-sky-500/35 text-sky-300',
    body: [
      'Absolute 1–10 scores drift over time and collapse into grade inflation. A strict #1–#N stack rank replaces arbitrary ratings with concrete pairwise comparisons ("Did I enjoy A more than B?") that stay honest months apart.',
      'New items drop in at the median (#⌈N/2⌉) so nudging them into position takes minimal effort, and Edit Mode always clears active filters so reordering operates on the complete list.',
    ],
  },
  {
    id: 'tier-board',
    title: 'Tier Board — Scannable, Never Arbitrary',
    icon: LayoutGrid,
    iconWrapClass: 'bg-amber-500/15 border-amber-500/35 text-amber-300',
    body: [
      'A classic S–D board is still the fastest way to read a list at a glance: you immediately feel the separation between standout highlights and forgettable stops.',
      'Here, tiers are derived directly from the 1D rank order instead of dragged by hand—so promoting or adding one entry smoothly shifts tier cutoffs without manual reshuffling.',
    ],
  },
  {
    id: 'curves',
    title: 'Statistical Curves — Honest Scarcity',
    icon: SlidersHorizontal,
    iconWrapClass: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
    body: [
      'Greatness has different shapes across domains. Bell Curve clusters most entries in the middle while keeping both extremes rare; Pyramid guards an ultra-exclusive S-tier while widening lower tiers; Uniform splits the list into equal slices.',
      'Bucket counts are apportioned deterministically via the Largest Remainder (Hamilton) method so totals always match exactly. Exploring curves—or re-tiering a filtered subset—lets you view the same ranking through different lenses.',
    ],
  },
] as const;

export const MethodologyModal: React.FC<MethodologyModalProps> = ({
  isOpen,
  onClose,
}) => (
  <BottomSheetModal
    isOpen={isOpen}
    ariaLabel="Methodology"
    maxWidthClassName="sm:max-w-xl"
    onClose={onClose}
    panelClassName="space-y-4 sm:my-auto"
  >
    <div className="flex items-start justify-between gap-3">
      <div className="space-y-0.5 min-w-0">
        <p className="font-mono text-[11px] uppercase tracking-wider text-sky-400">
          Rationale &amp; Manifesto
        </p>
        <h2 className="text-base sm:text-lg font-bold text-white leading-snug">
          Why This Tier List Works Differently
        </h2>
      </div>
      <button
        type="button"
        aria-label="Close methodology"
        onClick={onClose}
        className="p-2 sm:p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>

    <div className="rounded-xl border border-slate-800/90 bg-slate-950/75 px-3.5 py-3 space-y-2 text-xs sm:text-[13px] leading-relaxed text-slate-300">
      <p>
        Most tier lists and 1–10 ratings quietly collapse into grade inflation. Without guardrails,
        every decent trip becomes an &ldquo;8.5&rdquo;, half the board piles up in A-tier, and the
        top loses meaning as the list grows.
      </p>
      <p className="text-slate-100 font-medium">
        This system flips the model: rank first, compute tiers second. One honest list is the
        source of truth; the tier board and curve are simply lenses over it.
      </p>
    </div>

    <div className="space-y-2.5">
      {PILLARS.map((pillar) => {
        const Icon = pillar.icon;
        return (
          <section
            key={pillar.id}
            className="rounded-xl border border-slate-800/90 bg-slate-950/50 p-3 sm:p-3.5 space-y-2"
          >
            <div className="flex items-center gap-2.5">
              <span
                className={`h-7 w-7 rounded-lg border flex items-center justify-center shrink-0 ${pillar.iconWrapClass}`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <h3 className="text-xs sm:text-sm font-semibold text-white">
                {pillar.title}
              </h3>
            </div>
            <div className="space-y-1.5 text-xs leading-relaxed text-slate-300/95">
              {pillar.body.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>
          </section>
        );
      })}
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/90">
      <span className="font-mono text-[11px] text-slate-500">
        1D rank order → statistical curve → live tier board
      </span>
      <button
        type="button"
        onClick={onClose}
        className="rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-3.5 py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-slate-200 hover:text-white transition"
      >
        Close
      </button>
    </div>
  </BottomSheetModal>
);
