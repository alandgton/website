import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CityConfig, ItineraryMilestoneConfig } from '../../config/types';
import { LEG_STATUS_META } from '../../utils/legStatus';
import {
  centerRowInScrollContainer,
  ContinuousWeek,
  DisplayStay,
  formatDateRange,
  formatShortDayDate,
  getCalendarBarClasses,
  TripMonth,
  WEEKDAYS,
} from './scheduleModel';
import { StickyMonthGutter } from './ScheduleShared';

interface ScheduleCalendarViewProps {
  cities: Record<string, CityConfig>;
  months: TripMonth[];
  initialMonthIndex: number;
  continuousWeeks: ContinuousWeek[];
  barsByWeekStart: Map<string, DisplayStay[]>;
  todayIso: string;
  hasTodayInTrip: boolean;
  fallbackTargetWeekStart: string | null;
  kickoff?: ItineraryMilestoneConfig;
  finale?: ItineraryMilestoneConfig;
}

export const ScheduleCalendarView: React.FC<ScheduleCalendarViewProps> = ({
  cities,
  months,
  initialMonthIndex,
  continuousWeeks,
  barsByWeekStart,
  todayIso,
  hasTodayInTrip,
  fallbackTargetWeekStart,
  kickoff,
  finale,
}) => {
  const calendarContainerRef = useRef<HTMLDivElement>(null);
  const currentCalendarRowRef = useRef<HTMLDivElement | null>(null);
  const weekRowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scrollSpyRafRef = useRef<number | null>(null);

  const defaultCalendarMonth = months[initialMonthIndex]?.name ?? '';
  const [activeCalendarMonth, setActiveCalendarMonth] = useState<string>(defaultCalendarMonth);

  useEffect(() => {
    if (months.length === 0) {
      setActiveCalendarMonth('');
    } else if (!months.some((m) => m.name === activeCalendarMonth)) {
      setActiveCalendarMonth(defaultCalendarMonth);
    }
  }, [activeCalendarMonth, defaultCalendarMonth, months]);

  const updateCalendarScrollSpy = useCallback(() => {
    const container = calendarContainerRef.current;
    if (!container) return;
    const rows = weekRowRefs.current;
    if (rows.length === 0 || continuousWeeks.length === 0) return;

    if (container.scrollTop <= 8) {
      setActiveCalendarMonth(continuousWeeks[0].ownerMonthName);
      return;
    }

    if (container.scrollTop + container.clientHeight >= container.scrollHeight - 8) {
      setActiveCalendarMonth(continuousWeeks[continuousWeeks.length - 1].ownerMonthName);
      return;
    }

    const probeY = container.getBoundingClientRect().top + container.clientHeight * 0.35;
    for (let i = 0; i < continuousWeeks.length; i++) {
      const row = rows[i];
      if (!row) continue;
      if (row.getBoundingClientRect().bottom >= probeY) {
        setActiveCalendarMonth(continuousWeeks[i].ownerMonthName);
        break;
      }
    }
  }, [continuousWeeks]);

  const handleCalendarScroll = useCallback(() => {
    if (scrollSpyRafRef.current !== null) return;
    scrollSpyRafRef.current = window.requestAnimationFrame(() => {
      scrollSpyRafRef.current = null;
      updateCalendarScrollSpy();
    });
  }, [updateCalendarScrollSpy]);

  useEffect(() => {
    return () => {
      if (scrollSpyRafRef.current !== null) {
        window.cancelAnimationFrame(scrollSpyRafRef.current);
        scrollSpyRafRef.current = null;
      }
    };
  }, []);

  useLayoutEffect(() => {
    weekRowRefs.current.length = continuousWeeks.length;
    centerRowInScrollContainer(calendarContainerRef.current, currentCalendarRowRef.current);
    updateCalendarScrollSpy();
  }, [continuousWeeks, todayIso, updateCalendarScrollSpy]);

  return (
    <>
      <div className="flex items-center border-b border-slate-800/80 bg-slate-900 shrink-0 text-xs font-medium text-slate-400">
        <div
          className="w-7 shrink-0 self-stretch border-r border-slate-800/90 bg-slate-900/55"
          aria-hidden="true"
        />
        <div className="grid grid-cols-7 flex-1 text-center px-2 sm:px-2.5 py-1.5">
          {WEEKDAYS.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
      </div>

      <div
        ref={calendarContainerRef}
        data-testid="schedule-calendar-scroll"
        onScroll={handleCalendarScroll}
        className="overflow-y-auto flex-1"
      >
        <div className="flex min-h-full">
          <StickyMonthGutter label={activeCalendarMonth} zClass="z-20" />
          <div className="flex-1 min-w-0 p-2 sm:p-2.5 space-y-1.5">
            {continuousWeeks.map((week, weekIdx) => {
              const todayCol = week.days.findIndex((day) => day.iso === todayIso);
              const isTargetWeek = hasTodayInTrip
                ? todayCol >= 0
                : week.wStart === fallbackTargetWeekStart;
              const weekBars = barsByWeekStart.get(week.wStart) ?? [];
              const hasSplit = week.transitionCol > 0;
              const kickoffExactCol = kickoff
                ? week.days.findIndex((day) => day.iso === kickoff.date)
                : -1;
              const isKickoffWeek = kickoffExactCol >= 0;
              const preLeaveEndCol =
                !kickoff || week.wStart > kickoff.date
                  ? -1
                  : week.wEnd <= kickoff.date
                    ? 6
                    : kickoffExactCol;
              const finaleExactCol = finale
                ? week.days.findIndex((day) => day.iso === finale.date)
                : -1;
              const isFinaleWeek = finaleExactCol >= 0;
              const postLeaveStartCol =
                !finale || week.wEnd < finale.date
                  ? -1
                  : week.wStart >= finale.date
                    ? 0
                    : finaleExactCol;
              const showMonthSplit =
                hasSplit && preLeaveEndCol < week.transitionCol && postLeaveStartCol !== 0;

              return (
                <div
                  key={week.wStart}
                  data-week-month={week.ownerMonthName}
                  ref={(el) => {
                    weekRowRefs.current[weekIdx] = el;
                    if (isTargetWeek) {
                      currentCalendarRowRef.current = el;
                    }
                  }}
                  className={`relative min-h-[56px] rounded-lg border pb-1 flex flex-col justify-between overflow-hidden ${
                    isKickoffWeek || isFinaleWeek
                      ? 'border-amber-500/40 bg-slate-950/65'
                      : preLeaveEndCol === 6 || postLeaveStartCol === 0
                        ? 'border-slate-800/60 bg-slate-950/40'
                        : 'border-slate-800/80 bg-slate-950/55'
                  }`}
                >
                  {showMonthSplit && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 grid grid-cols-7 rounded-lg overflow-hidden"
                    >
                      <div
                        style={{ gridColumn: `1 / span ${week.transitionCol}` }}
                        className="bg-slate-950/80"
                      />
                      <div
                        style={{
                          gridColumn: `${week.transitionCol + 1} / span ${7 - week.transitionCol}`,
                        }}
                        className="bg-sky-950/20 border-l-2 border-sky-400/50"
                      />
                    </div>
                  )}

                  {preLeaveEndCol >= 0 && (
                    <div
                      aria-hidden="true"
                      data-testid={isKickoffWeek ? 'schedule-pre-leave-boundary' : undefined}
                      className="pointer-events-none absolute inset-0 grid grid-cols-7"
                    >
                      <div
                        style={{ gridColumn: `1 / span ${preLeaveEndCol + 1}` }}
                        className={`outside-leave-hatch ${
                          preLeaveEndCol < 6
                            ? 'border-r-2 border-amber-400/70 bg-amber-500/[0.045]'
                            : 'bg-slate-950/45'
                        }`}
                      />
                    </div>
                  )}

                  {postLeaveStartCol >= 0 && (
                    <div
                      aria-hidden="true"
                      data-testid={isFinaleWeek ? 'schedule-post-leave-boundary' : undefined}
                      className="pointer-events-none absolute inset-0 grid grid-cols-7"
                    >
                      <div
                        style={{
                          gridColumn: `${postLeaveStartCol + 1} / span ${7 - postLeaveStartCol}`,
                        }}
                        className={`outside-leave-hatch ${
                          postLeaveStartCol > 0
                            ? 'border-l-2 border-amber-400/70 bg-amber-500/[0.045]'
                            : 'bg-slate-950/45'
                        }`}
                      />
                    </div>
                  )}

                  {todayCol >= 0 && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 grid grid-cols-7"
                    >
                      <div
                        style={{ gridColumn: `${todayCol + 1} / span 1` }}
                        className="rounded-lg border-2 border-sky-400/90 bg-sky-500/10"
                      />
                    </div>
                  )}

                  <div className="relative z-10 grid grid-cols-7">
                    {week.days.map((day, colIdx) => {
                      const isToday = day.iso === todayIso;
                      const isKickoffDay = kickoff?.date === day.iso;
                      const isBeforeKickoff = Boolean(kickoff && day.iso < kickoff.date);
                      const isFinaleDay = finale?.date === day.iso;
                      const isAfterFinale = Boolean(finale && day.iso > finale.date);
                      const isFirstOfMonth = day.dayNum === 1;
                      const isSplitBoundary = showMonthSplit && colIdx === week.transitionCol;
                      const isKickoffBoundary =
                        isKickoffWeek && colIdx === kickoffExactCol && colIdx < 6;
                      const isFinaleBoundary =
                        isFinaleWeek && colIdx === finaleExactCol && colIdx > 0;
                      const isOutgoingMuted = showMonthSplit && colIdx < week.transitionCol;

                      return (
                        <div
                          key={day.iso}
                          aria-current={isToday ? 'date' : undefined}
                          className={`px-1 sm:px-1.5 pt-1 text-[11px] sm:text-xs flex items-center justify-between ${
                            isKickoffBoundary ? 'border-r-2 border-amber-400/70' : ''
                          } ${
                            isFinaleBoundary
                              ? 'border-l-2 border-amber-400/70'
                              : isSplitBoundary
                                ? 'border-l-2 border-sky-400/70'
                                : ''
                          } ${
                            isToday
                              ? 'font-bold text-sky-300'
                              : isKickoffDay || isFinaleDay
                                ? 'font-bold text-amber-300'
                                : isBeforeKickoff || isAfterFinale
                                  ? 'text-slate-500'
                                  : isFirstOfMonth
                                    ? 'font-bold text-sky-300'
                                    : isOutgoingMuted
                                      ? 'text-slate-500'
                                      : 'text-slate-300'
                          }`}
                        >
                          <span className="truncate">
                            {isFirstOfMonth ? (
                              <>
                                <span
                                  className={`${
                                    (isBeforeKickoff || isAfterFinale) && !isToday
                                      ? 'text-slate-500'
                                      : 'text-sky-400'
                                  } mr-0.5`}
                                >
                                  {day.monthShort}
                                </span>
                                1
                              </>
                            ) : (
                              day.dayNum
                            )}
                          </span>
                          {isToday && (
                            <span
                              className="h-1.5 w-1.5 rounded-full bg-sky-400 animate-now-dot-pulse shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="relative z-10 grid grid-cols-7 gap-0.5 px-0.5 mt-0.5">
                    {isKickoffWeek && kickoff && (
                      <div
                        data-testid="schedule-kickoff-calendar"
                        style={{ gridColumn: `1 / span ${kickoffExactCol + 1}` }}
                        title={`${kickoff.label}: ${formatShortDayDate(kickoff.date)}`}
                        className="min-w-0 truncate rounded border border-amber-400/65 bg-amber-500/15 px-1.5 py-0.5 text-right text-[11px] sm:text-xs font-semibold text-amber-200 select-text flex items-center justify-end gap-1.5"
                      >
                        <span
                          className="inline-block h-2 w-2 rotate-45 rounded-[1px] bg-amber-400 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">{kickoff.label}</span>
                      </div>
                    )}

                    {weekBars.map((stay) => {
                      let cStart = 0;
                      let cEnd = 6;
                      for (let c = 0; c < 7; c++) {
                        if (week.days[c].iso === stay.barStart) cStart = c;
                        if (week.days[c].iso === stay.barEnd) cEnd = c;
                      }
                      if (stay.barStart < week.wStart) cStart = 0;
                      if (stay.barEnd > week.wEnd) cEnd = 6;

                      const spanCols = Math.max(1, cEnd - cStart + 1);
                      const cityName = cities[stay.cityId]?.name ?? stay.cityId;
                      const barStyle = getCalendarBarClasses(stay.status, stay.nights === 0, stay.idx);

                      return (
                        <div
                          key={`${week.wStart}-${stay.key}`}
                          data-status={stay.status}
                          style={{ gridColumn: `${cStart + 1} / span ${spanCols}` }}
                          title={`${cityName} (${LEG_STATUS_META[stay.status].label}): ${formatDateRange(stay.startDate, stay.endDate)}`}
                          className={`truncate rounded border px-1 sm:px-1.5 py-0.5 text-left text-[11px] sm:text-xs font-medium select-text ${barStyle}`}
                        >
                          {stay.cityId}
                        </div>
                      );
                    })}

                    {isFinaleWeek && finale && (
                      <div
                        data-testid="schedule-finale-calendar"
                        style={{
                          gridColumn: `${finaleExactCol + 1} / span ${7 - finaleExactCol}`,
                        }}
                        title={`${finale.label}: ${formatShortDayDate(finale.date)}`}
                        className="truncate rounded border border-amber-400/65 bg-amber-500/15 px-1.5 py-0.5 text-left text-[11px] sm:text-xs font-semibold text-amber-200 select-text flex items-center gap-1.5"
                      >
                        <span
                          className="inline-block h-2 w-2 rotate-45 rounded-[1px] bg-amber-400 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">{finale.label}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
};
