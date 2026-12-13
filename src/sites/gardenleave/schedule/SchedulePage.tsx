import React, { useMemo } from 'react';
import { Map, Palmtree } from 'lucide-react';
import {
  FLOATING_ISLAND_BASE_CLASS,
  HeaderDivider,
  MainBackLink,
} from '../../shared/FloatingHeader';
import { ItineraryPanel } from '../components/ItineraryModal';
import { GARDEN_LEAVE_FINALE, GARDEN_LEAVE_KICKOFF, ITINERARY } from '../config/itinerary.config';
import { useResolvedCities } from '../hooks/useResolvedCities';
import { computeJourneyStatuses } from '../utils/legStatus';

function getInitialModeFromUrl(): 'calendar' | 'list' {
  if (typeof window === 'undefined') return 'calendar';
  const view = new URLSearchParams(window.location.search).get('view')?.trim().toLowerCase();
  return view === 'list' ? 'list' : 'calendar';
}

/**
 * Standalone shareable Garden Leave schedule page (`/gardenleave/schedule`),
 * rendering the shared ItineraryPanel card without loading the D3 map bundle.
 */
export const SchedulePage: React.FC = () => {
  const { cities } = useResolvedCities(ITINERARY);

  const journeyStatuses = useMemo(
    () =>
      computeJourneyStatuses(
        ITINERARY,
        ITINERARY[0]?.source ?? 'NYC',
        undefined,
        {
          kickoffDate: GARDEN_LEAVE_KICKOFF.date,
          finaleDate: GARDEN_LEAVE_FINALE.date,
        }
      ),
    []
  );

  const initialMode = useMemo(() => getInitialModeFromUrl(), []);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-slate-950 text-slate-100 selection:bg-sky-500/30 selection:text-sky-200 flex flex-col">
      {/* Subtle atmospheric glow matching WorkPage & HomePage */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.08),transparent_70%)]"
        aria-hidden="true"
      />

      {/* Centered Floating Navigation Island */}
      <header className="pointer-events-none relative z-20 shrink-0 flex justify-center px-3 pt-3 sm:px-4 sm:pt-4">
        <div
          className={`${FLOATING_ISLAND_BASE_CLASS} w-full max-w-[390px] sm:w-auto sm:max-w-none flex items-center justify-between sm:justify-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-3.5`}
        >
          <MainBackLink gapClassName="gap-1 sm:gap-1.5" />
          <HeaderDivider />

          <h1
            className="flex min-w-0 items-center gap-1.5 font-bold tracking-tight text-white whitespace-nowrap"
            title="Alan Ton @ Garden Leave — Schedule"
          >
            <Palmtree className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
            <span className="truncate">Alan Ton @ Garden Leave</span>
          </h1>

          <HeaderDivider />

          <a
            href="/gardenleave/"
            title="Open Interactive Travel Map"
            className="shrink-0 inline-flex items-center gap-1 sm:gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/15 px-2 sm:px-2.5 py-1 text-xs font-medium text-sky-300 whitespace-nowrap transition-colors hover:bg-sky-500/25 hover:text-sky-200"
          >
            <Map className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
            <span>Map</span>
          </a>
        </div>
      </header>

      {/* Centered Itinerary Panel matching ItineraryModal */}
      <main
        aria-label="Garden Leave Schedule"
        className="relative z-10 flex-1 min-h-0 w-full flex items-center justify-center p-3 sm:p-4"
      >
        <ItineraryPanel
          itinerary={ITINERARY}
          kickoff={GARDEN_LEAVE_KICKOFF}
          finale={GARDEN_LEAVE_FINALE}
          cities={cities}
          legStatuses={journeyStatuses.legStatuses}
          liveCurrentLegId={journeyStatuses.currentLegId}
          todayIso={journeyStatuses.todayIso}
          initialMode={initialMode}
          className="w-full max-w-xl max-h-[min(82dvh,100%)]"
        />
      </main>
    </div>
  );
};
