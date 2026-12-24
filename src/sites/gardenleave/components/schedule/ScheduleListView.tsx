import React, { useLayoutEffect, useRef } from 'react';
import type { CityConfig, ItineraryMilestoneConfig } from '../../config/types';
import { getCountryFlag } from '../../utils/countryFlags';
import {
  centerRowInScrollContainer,
  formatDateRange,
  MonthStayGroup,
} from './scheduleModel';
import { MilestoneRow, StatusPinGlyph, StickyMonthGutter } from './ScheduleShared';

interface ScheduleListViewProps {
  cities: Record<string, CityConfig>;
  groupedByMonth: MonthStayGroup[];
  currentStayKey: string | null;
  kickoff?: ItineraryMilestoneConfig;
  finale?: ItineraryMilestoneConfig;
  isKickoffCurrent: boolean;
  isFinaleCurrent: boolean;
}

export const ScheduleListView: React.FC<ScheduleListViewProps> = ({
  cities,
  groupedByMonth,
  currentStayKey,
  kickoff,
  finale,
  isKickoffCurrent,
  isFinaleCurrent,
}) => {
  const listContainerRef = useRef<HTMLDivElement>(null);
  const currentLegRowRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    centerRowInScrollContainer(listContainerRef.current, currentLegRowRef.current);
  }, [currentStayKey, isFinaleCurrent, isKickoffCurrent]);

  return (
    <div
      ref={listContainerRef}
      data-testid="schedule-list-scroll"
      className="overflow-y-auto flex-1"
    >
      {groupedByMonth.map(({ ym, monthName, stays, hasKickoff, hasFinale }, mIdx) => {
        const isMilestoneOnlySection = (hasKickoff || hasFinale) && stays.length === 0;
        return (
          <section
            key={ym}
            className={`flex ${isMilestoneOnlySection ? 'min-h-[72px]' : 'min-h-[88px]'} ${
              mIdx > 0 ? 'border-t border-slate-800/80' : ''
            }`}
          >
            <StickyMonthGutter
              label={monthName}
              zClass="z-10"
              tone={isMilestoneOnlySection ? 'amber' : 'sky'}
            />
            <div
              className={`flex-1 min-w-0 divide-y divide-slate-800/50 ${
                isMilestoneOnlySection ? 'flex flex-col' : ''
              }`}
            >
              {hasKickoff && kickoff && (
                <MilestoneRow
                  ref={isKickoffCurrent ? currentLegRowRef : undefined}
                  testId="schedule-kickoff-list"
                  label={kickoff.label}
                  dateIso={kickoff.date}
                  isCurrent={isKickoffCurrent}
                  expandFlex={isMilestoneOnlySection && !hasFinale}
                />
              )}

              {stays.map((stay) => {
                const city = cities[stay.cityId];
                const cityName = city?.name ?? stay.cityId;
                const flag = getCountryFlag(city?.country, stay.cityId);
                const isCurrentStay = stay.key === currentStayKey;
                const isTbd = stay.status === 'tbd';

                return (
                  <div
                    key={stay.key}
                    data-status={stay.status}
                    ref={isCurrentStay ? currentLegRowRef : undefined}
                    aria-current={isCurrentStay ? 'date' : undefined}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2 text-xs ${
                      isCurrentStay ? 'bg-sky-500/10 ring-2 ring-inset ring-sky-400/90' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <StatusPinGlyph status={stay.status} isLiveNow={stay.isLiveNow} />
                      <span className="text-sm leading-none shrink-0" aria-hidden="true">
                        {flag}
                      </span>
                      <span
                        className={`font-semibold truncate ${
                          isCurrentStay
                            ? 'text-sky-300'
                            : isTbd
                              ? 'text-slate-400'
                              : 'text-white'
                        }`}
                      >
                        {cityName}
                      </span>
                    </div>

                    <span
                      className={`font-mono text-[11px] sm:text-xs tabular-nums shrink-0 ${
                        isTbd ? 'text-slate-500' : 'text-slate-300'
                      }`}
                    >
                      {formatDateRange(stay.startDate, stay.endDate)}
                    </span>
                  </div>
                );
              })}

              {hasFinale && finale && (
                <MilestoneRow
                  ref={isFinaleCurrent ? currentLegRowRef : undefined}
                  testId="schedule-finale-list"
                  label={finale.label}
                  dateIso={finale.date}
                  isCurrent={isFinaleCurrent}
                  expandFlex={isMilestoneOnlySection && !hasKickoff}
                />
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};
