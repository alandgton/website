import React from 'react';
import { Map as MapIcon, Palmtree, Trophy } from 'lucide-react';
import {
  FLOATING_ISLAND_BASE_CLASS,
  HeaderDivider,
  MainBackLink,
} from '../../shared/FloatingHeader';

interface ScheduleOverlayHeaderProps {
  title: string;
  onOpenMap: () => void;
}

export const ScheduleOverlayHeader: React.FC<ScheduleOverlayHeaderProps> = ({
  title,
  onOpenMap,
}) => (
  <header className="relative z-20 shrink-0 flex justify-center px-3 pt-3 sm:px-4 sm:pt-4">
    <div
      onClick={(e) => e.stopPropagation()}
      className={`${FLOATING_ISLAND_BASE_CLASS} w-full max-w-[390px] sm:w-auto sm:max-w-none flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-3.5`}
    >
      <div className="w-full sm:w-auto flex items-center justify-between sm:justify-center gap-1.5 sm:gap-2 min-w-0">
        <MainBackLink gapClassName="gap-1 sm:gap-1.5" />
        <HeaderDivider />
        <h1
          className="flex min-w-0 items-center gap-1.5 font-bold tracking-tight text-white whitespace-nowrap"
          title={title}
        >
          <Palmtree className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{title}</span>
        </h1>
        <HeaderDivider />
        <button
          type="button"
          onClick={onOpenMap}
          title="Open Interactive Travel Map"
          className="shrink-0 inline-flex items-center gap-1 sm:gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/15 px-2 sm:px-2.5 py-1 text-xs font-medium text-sky-300 whitespace-nowrap transition-colors hover:bg-sky-500/25 hover:text-sky-200"
        >
          <MapIcon className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
          <span>Map</span>
        </button>
      </div>
      <div className="sm:hidden w-full h-px bg-slate-800/60" aria-hidden="true" />
      <a
        href="/gardenleave/tierlist/"
        title="Open Garden Leave Tier List"
        className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-0.5 sm:py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white whitespace-nowrap transition-colors"
      >
        <Trophy className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
        <span>Tiers</span>
      </a>
    </div>
  </header>
);
