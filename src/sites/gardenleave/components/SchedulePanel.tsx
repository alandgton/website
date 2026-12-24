import React, { useCallback, useMemo, useState } from 'react';
import { Calendar, List, X } from 'lucide-react';
import {
  CityConfig,
  ItineraryLegConfig,
  ItineraryMilestoneConfig,
  LegStatus,
} from '../config/types';
import {
  findCurrentActiveLeg,
  getLocalTodayIso,
  resolveLegStatus,
} from '../utils/legStatus';
import { ScheduleCalendarView } from './schedule/ScheduleCalendarView';
import { ScheduleListView } from './schedule/ScheduleListView';
import {
  buildContinuousMonths,
  buildContinuousWeeks,
  buildDisplayStays,
  DisplayStay,
  getInitialMonthIndex,
  groupStaysByMonth,
  normalizeMilestone,
  TripMonth,
} from './schedule/scheduleModel';
import { ScheduleStatusKey } from './schedule/ScheduleShared';

export interface SchedulePanelProps {
  itinerary: ItineraryLegConfig[];
  kickoff?: ItineraryMilestoneConfig;
  finale?: ItineraryMilestoneConfig;
  cities: Record<string, CityConfig>;
  legStatuses?: Record<number, LegStatus>;
  liveCurrentLegId?: number | null;
  todayIso?: string;
  mode?: 'calendar' | 'list';
  onModeChange?: (mode: 'calendar' | 'list') => void;
  onClose?: () => void;
  className?: string;
}

export const SchedulePanel: React.FC<SchedulePanelProps> = ({
  itinerary,
  kickoff,
  finale,
  cities,
  legStatuses,
  liveCurrentLegId,
  todayIso: todayIsoProp,
  mode,
  onModeChange,
  onClose,
  className = 'w-full max-w-xl max-h-[82dvh]',
}) => {
  const resolvedHomeCityId = (itinerary[0]?.source ?? 'NYC').trim();
  const normalizedKickoff = useMemo(() => normalizeMilestone(kickoff), [kickoff]);
  const normalizedFinale = useMemo(() => normalizeMilestone(finale), [finale]);

  const months = useMemo<TripMonth[]>(
    () => buildContinuousMonths(itinerary, normalizedKickoff, normalizedFinale),
    [itinerary, normalizedKickoff, normalizedFinale]
  );

  const [internalMode, setInternalMode] = useState<'calendar' | 'list'>('calendar');
  const activeMode = mode ?? internalMode;

  const handleSelectMode = useCallback(
    (nextMode: 'calendar' | 'list') => {
      if (mode === undefined) {
        setInternalMode(nextMode);
      }
      onModeChange?.(nextMode);
    },
    [mode, onModeChange]
  );

  const todayIso = useMemo(() => todayIsoProp ?? getLocalTodayIso(), [todayIsoProp]);

  const resolvedLiveCurrentLegId = useMemo(
    () =>
      liveCurrentLegId !== undefined
        ? liveCurrentLegId
        : (findCurrentActiveLeg(itinerary, todayIso)?.id ?? null),
    [itinerary, liveCurrentLegId, todayIso]
  );

  const getStatusForLeg = useCallback(
    (leg: ItineraryLegConfig): LegStatus =>
      legStatuses?.[leg.id] ?? resolveLegStatus(leg, todayIso),
    [legStatuses, todayIso]
  );

  const displayStays = useMemo(
    () =>
      buildDisplayStays(
        itinerary,
        resolvedHomeCityId,
        normalizedKickoff,
        normalizedFinale,
        todayIso,
        resolvedLiveCurrentLegId,
        getStatusForLeg
      ),
    [
      getStatusForLeg,
      itinerary,
      normalizedFinale,
      normalizedKickoff,
      resolvedHomeCityId,
      resolvedLiveCurrentLegId,
      todayIso,
    ]
  );

  const groupedByMonth = useMemo(
    () => groupStaysByMonth(displayStays, normalizedKickoff, normalizedFinale),
    [displayStays, normalizedFinale, normalizedKickoff]
  );

  const initialMonthIndex = useMemo(
    () => getInitialMonthIndex(months, todayIso),
    [months, todayIso]
  );

  const hasStartedAnyStay = useMemo(
    () => displayStays.some((stay) => stay.startDate <= todayIso),
    [displayStays, todayIso]
  );

  const isKickoffCurrent = Boolean(
    normalizedKickoff && !hasStartedAnyStay && todayIso <= normalizedKickoff.date
  );

  const hasActiveOrUpcomingStay = useMemo(
    () =>
      displayStays.some((stay) =>
        stay.nights > 0 ? todayIso < stay.endDate : todayIso <= stay.endDate
      ),
    [displayStays, todayIso]
  );

  const isFinaleCurrent = Boolean(
    normalizedFinale && !hasActiveOrUpcomingStay && todayIso >= normalizedFinale.date
  );

  const currentStayKey = useMemo<string | null>(() => {
    if (isKickoffCurrent || isFinaleCurrent) return null;

    const activeMatch = displayStays.find(
      (stay) => todayIso >= stay.barStart && todayIso <= stay.barEnd
    );
    if (activeMatch) return activeMatch.key;

    const rangeMatch = displayStays.find(
      (stay) => todayIso >= stay.startDate && todayIso <= stay.endDate
    );
    if (rangeMatch) return rangeMatch.key;

    const initialMonth = months[initialMonthIndex];
    if (initialMonth) {
      const monthStay = displayStays.find((stay) => stay.startDate.startsWith(initialMonth.ym));
      if (monthStay) return monthStay.key;
    }

    const nextUpcomingStay = displayStays.find((stay) => stay.startDate >= todayIso);
    if (nextUpcomingStay) return nextUpcomingStay.key;

    return displayStays[displayStays.length - 1]?.key ?? displayStays[0]?.key ?? null;
  }, [
    displayStays,
    initialMonthIndex,
    isFinaleCurrent,
    isKickoffCurrent,
    months,
    todayIso,
  ]);

  const continuousWeeks = useMemo(() => buildContinuousWeeks(months), [months]);

  const barsByWeekStart = useMemo(() => {
    const map = new Map<string, DisplayStay[]>();
    for (const week of continuousWeeks) {
      map.set(
        week.wStart,
        displayStays.filter(
          (stay) => stay.barEnd >= week.wStart && stay.barStart <= week.wEnd
        )
      );
    }
    return map;
  }, [continuousWeeks, displayStays]);

  const hasTodayInTrip = useMemo(
    () => continuousWeeks.some((week) => week.days.some((day) => day.iso === todayIso)),
    [continuousWeeks, todayIso]
  );

  const fallbackTargetWeekStart = useMemo(() => {
    if (hasTodayInTrip) return null;
    const fallbackYm = months[initialMonthIndex]?.ym ?? null;
    if (!fallbackYm) return null;
    const matching = continuousWeeks.filter((w) => w.ownerYm === fallbackYm);
    if (matching.length === 0) return null;
    return matching[Math.floor(matching.length / 2)].wStart;
  }, [continuousWeeks, hasTodayInTrip, initialMonthIndex, months]);

  return (
    <div
      data-testid="schedule-panel"
      onClick={(e) => e.stopPropagation()}
      className={`${className} cursor-default rounded-2xl border border-slate-700/85 bg-slate-900/95 shadow-2xl overflow-hidden flex flex-col text-slate-100`}
    >
      <div className="flex items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 border-b border-slate-800 shrink-0">
        <div
          role="tablist"
          aria-label="Schedule View"
          className="flex items-center rounded-lg border border-slate-800 bg-slate-950/80 p-0.5 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'calendar'}
            onClick={() => handleSelectMode('calendar')}
            className={`flex items-center gap-1 rounded-md px-2 sm:px-2.5 py-1 text-xs font-semibold transition ${
              activeMode === 'calendar'
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Calendar</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'list'}
            onClick={() => handleSelectMode('list')}
            className={`flex items-center gap-1 rounded-md px-2 sm:px-2.5 py-1 text-xs font-semibold transition ${
              activeMode === 'list'
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            <span>List</span>
          </button>
        </div>

        <div
          data-testid="schedule-status-key-desktop"
          className="hidden sm:flex items-center gap-2.5 text-[11px] select-none cursor-default"
        >
          <ScheduleStatusKey mode={activeMode} />
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <span
            data-testid="schedule-stops-count"
            className="inline-block rounded bg-slate-800 px-2 py-0.5 text-xs font-mono text-slate-300"
          >
            {itinerary.length} stops
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Reveal map"
              title="Close schedule to reveal map"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div
        data-testid="schedule-status-key-mobile"
        className="flex sm:hidden items-center justify-center gap-3 px-3 py-1.5 border-b border-slate-800/80 bg-slate-950/50 text-[11px] select-none cursor-default shrink-0"
      >
        <ScheduleStatusKey mode={activeMode} />
      </div>

      {activeMode === 'calendar' ? (
        <ScheduleCalendarView
          cities={cities}
          months={months}
          initialMonthIndex={initialMonthIndex}
          continuousWeeks={continuousWeeks}
          barsByWeekStart={barsByWeekStart}
          todayIso={todayIso}
          hasTodayInTrip={hasTodayInTrip}
          fallbackTargetWeekStart={fallbackTargetWeekStart}
          kickoff={normalizedKickoff}
          finale={normalizedFinale}
        />
      ) : (
        <ScheduleListView
          cities={cities}
          groupedByMonth={groupedByMonth}
          currentStayKey={currentStayKey}
          kickoff={normalizedKickoff}
          finale={normalizedFinale}
          isKickoffCurrent={isKickoffCurrent}
          isFinaleCurrent={isFinaleCurrent}
        />
      )}
    </div>
  );
};
