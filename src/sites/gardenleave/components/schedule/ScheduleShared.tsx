import React from 'react';
import { LEG_STATUS_META } from '../../utils/legStatus';
import type { LegStatus } from '../../config/types';
import { formatShortDayDate } from './scheduleModel';

/**
 * Sticky left gutter bar with a -90° rotated (Read Up) month label shared across Calendar and List views.
 */
export const StickyMonthGutter: React.FC<{
  label: string;
  zClass: string;
  tone?: 'sky' | 'amber';
}> = ({ label, zClass, tone = 'sky' }) => {
  const accentClasses =
    tone === 'amber'
      ? 'border-amber-400/80 text-amber-300'
      : 'border-sky-400/80 text-sky-300';
  return (
    <div className="w-7 shrink-0 relative flex flex-col items-center py-2 bg-slate-900/55 border-r border-slate-800/90">
      <div
        className={`sticky top-2 ${zClass} flex items-center justify-center border-l-2 ${accentClasses} pl-1 pr-0.5 py-2 font-bold text-xs tracking-wider uppercase`}
      >
        <span
          style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          className="whitespace-nowrap leading-none"
        >
          {label}
        </span>
      </div>
    </div>
  );
};

export const StatusPinGlyph: React.FC<{
  status: LegStatus;
  isLiveNow?: boolean;
}> = ({ status, isLiveNow = false }) => {
  if (isLiveNow) {
    return (
      <span
        className="inline-block h-2.5 w-2.5 rounded-full bg-sky-400 animate-now-dot-pulse shrink-0"
        title="Current stop"
        aria-hidden="true"
      />
    );
  }
  if (status === 'done') {
    return (
      <svg width="10" height="10" viewBox="0 0 10 10" className="shrink-0" aria-hidden="true">
        <circle cx="5" cy="5" r="3.8" fill="#f8fafc" />
      </svg>
    );
  }
  if (status === 'booked') {
    return (
      <svg width="10" height="10" viewBox="0 0 10 10" className="shrink-0" aria-hidden="true">
        <circle cx="5" cy="5" r="3.6" fill="#060913" stroke="#f8fafc" strokeWidth="1.6" />
      </svg>
    );
  }
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" className="shrink-0" aria-hidden="true">
      <circle
        cx="5"
        cy="5"
        r="3.5"
        fill="none"
        stroke="#94a3b8"
        strokeWidth="1.3"
        strokeDasharray="2 1.6"
      />
    </svg>
  );
};

export const ScheduleStatusKey: React.FC<{ mode: 'calendar' | 'list' }> = ({ mode }) => {
  if (mode === 'calendar') {
    return (
      <>
        <span className="inline-flex items-center gap-1.5 text-slate-200">
          <span
            className="inline-block h-2.5 w-4 rounded-sm bg-sky-900/75 border border-sky-400/50"
            aria-hidden="true"
          />
          <span>{LEG_STATUS_META.done.label}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-200">
          <span
            className="inline-block h-2.5 w-4 rounded-sm bg-slate-950/90 border border-slate-300/70"
            aria-hidden="true"
          />
          <span>{LEG_STATUS_META.booked.label}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-400">
          <span
            className="inline-block h-2.5 w-4 rounded-sm bg-slate-950/30 border border-dashed border-slate-500/80"
            aria-hidden="true"
          />
          <span>{LEG_STATUS_META.tbd.label}</span>
        </span>
      </>
    );
  }

  return (
    <>
      <span className="inline-flex items-center gap-1.5 text-slate-200">
        <StatusPinGlyph status="done" />
        <span>{LEG_STATUS_META.done.label}</span>
      </span>
      <span className="inline-flex items-center gap-1.5 text-slate-200">
        <StatusPinGlyph status="booked" />
        <span>{LEG_STATUS_META.booked.label}</span>
      </span>
      <span className="inline-flex items-center gap-1.5 text-slate-400">
        <StatusPinGlyph status="tbd" />
        <span>{LEG_STATUS_META.tbd.label}</span>
      </span>
    </>
  );
};

export const MilestoneRow = React.forwardRef<
  HTMLDivElement,
  {
    testId: string;
    label: string;
    dateIso: string;
    isCurrent: boolean;
    expandFlex: boolean;
  }
>(({ testId, label, dateIso, isCurrent, expandFlex }, ref) => (
  <div
    data-testid={testId}
    ref={ref}
    aria-current={isCurrent ? 'date' : undefined}
    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs bg-amber-500/[0.08] ${
      expandFlex ? 'flex-1' : ''
    } ${isCurrent ? 'ring-2 ring-inset ring-amber-400/90' : ''}`}
  >
    <div className="flex items-center gap-2 min-w-0">
      <span
        className="inline-block h-2.5 w-2.5 rotate-45 rounded-[2px] bg-amber-400 shrink-0"
        aria-hidden="true"
      />
      <span className="font-semibold text-amber-200 truncate">{label}</span>
    </div>

    <span className="font-mono text-[11px] sm:text-xs font-semibold text-amber-300 tabular-nums shrink-0">
      {formatShortDayDate(dateIso)}
    </span>
  </div>
));

MilestoneRow.displayName = 'MilestoneRow';
