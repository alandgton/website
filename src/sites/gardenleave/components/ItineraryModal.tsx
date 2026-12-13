import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
  LEG_STATUS_META,
  resolveLegStatus,
} from '../utils/legStatus';

export interface ItineraryPanelProps {
  itinerary: ItineraryLegConfig[];
  homeCityId?: string;
  kickoff?: ItineraryMilestoneConfig;
  finale?: ItineraryMilestoneConfig;
  cities: Record<string, CityConfig>;
  legStatuses?: Record<number, LegStatus>;
  liveCurrentLegId?: number | null;
  todayIso?: string;
  initialMode?: 'calendar' | 'list';
  isActive?: boolean;
  className?: string;
  /** When provided, renders the modal Close (X) button and enables Escape-to-close. */
  onClose?: () => void;
}

interface ItineraryModalProps {
  isOpen: boolean;
  itinerary: ItineraryLegConfig[];
  homeCityId?: string;
  kickoff?: ItineraryMilestoneConfig;
  finale?: ItineraryMilestoneConfig;
  cities: Record<string, CityConfig>;
  legStatuses?: Record<number, LegStatus>;
  liveCurrentLegId?: number | null;
  todayIso?: string;
  onClose: () => void;
}

interface TripMonth {
  year: number;
  month: number; // 0-indexed (0 = January)
  ym: string; // YYYY-MM
  name: string;
}

interface ContinuousDayCell {
  iso: string;
  dayNum: number;
  month: number; // 0-indexed (0 = January)
  monthShort: string;
  ym: string;
}

interface ContinuousWeek {
  days: ContinuousDayCell[];
  wStart: string;
  wEnd: string;
  transitionCol: number;
  ownerMonthName: string;
  ownerYm: string;
}

interface DisplayStay {
  key: string;
  idx: number;
  cityId: string;
  startDate: string;
  endDate: string;
  nights: number;
  barStart: string;
  barEnd: string;
  status: LegStatus;
  isLiveNow: boolean;
}

const MS_PER_DAY = 86_400_000;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTH_SHORT_NAMES = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const;

const COUNTRY_FLAGS: Record<string, string> = {
  usa: '🇺🇸',
  'united states': '🇺🇸',
  sweden: '🇸🇪',
  denmark: '🇩🇰',
  switzerland: '🇨🇭',
  austria: '🇦🇹',
  hungary: '🇭🇺',
  czechia: '🇨🇿',
  'czech republic': '🇨🇿',
  germany: '🇩🇪',
  egypt: '🇪🇬',
  uae: '🇦🇪',
  'united arab emirates': '🇦🇪',
  singapore: '🇸🇬',
  china: '🇨🇳',
  'china (sar)': '🇭🇰',
  'hong kong': '🇭🇰',
  'south korea': '🇰🇷',
  'korea, republic of': '🇰🇷',
  japan: '🇯🇵',
  canada: '🇨🇦',
  uk: '🇬🇧',
  'united kingdom': '🇬🇧',
  france: '🇫🇷',
  italy: '🇮🇹',
  spain: '🇪🇸',
  netherlands: '🇳🇱',
  turkey: '🇹🇷',
  thailand: '🇹🇭',
  taiwan: '🇹🇼',
  australia: '🇦🇺',
};

/**
 * Resolves a country flag emoji from a city's country name (or city ID fallback).
 */
export function getCountryFlag(country?: string, cityId?: string): string {
  if (cityId?.trim().toUpperCase() === 'HK') return '🇭🇰';
  const normalized = country?.trim().toLowerCase();
  if (!normalized) return '🌐';
  return COUNTRY_FLAGS[normalized] ?? '🌐';
}

function toIsoDateUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(iso: string, deltaDays: number): string {
  const ms = Date.parse(`${iso.trim()}T00:00:00Z`);
  if (Number.isNaN(ms)) return iso;
  return toIsoDateUtc(new Date(ms + deltaDays * MS_PER_DAY));
}

function calculateStayNights(startIso: string, endIso: string): number {
  const startMs = Date.parse(`${startIso.trim()}T00:00:00Z`);
  const endMs = Date.parse(`${endIso.trim()}T00:00:00Z`);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 0;
  return Math.max(0, Math.round((endMs - startMs) / MS_PER_DAY));
}

function buildDisplayStays(
  itinerary: ItineraryLegConfig[],
  homeCityId: string,
  kickoff: ItineraryMilestoneConfig | undefined,
  finale: ItineraryMilestoneConfig | undefined,
  todayIso: string,
  resolvedLiveCurrentLegId: number | null,
  getStatusForLeg: (leg: ItineraryLegConfig) => LegStatus
): DisplayStay[] {
  const leaveStartIso = kickoff ? addDaysIso(kickoff.date, 1) : null;
  const leaveEndIso = finale?.date ?? null;

  interface RawStayBlock {
    cityId: string;
    startDate: string;
    endDate: string;
    leg: ItineraryLegConfig | null;
    hasMergedFutureGap: boolean;
  }

  const rawBlocks: RawStayBlock[] = [];

  if (itinerary.length === 0) {
    if (homeCityId && leaveStartIso && leaveEndIso && leaveStartIso < leaveEndIso) {
      rawBlocks.push({
        cityId: homeCityId,
        startDate: leaveStartIso,
        endDate: leaveEndIso,
        leg: null,
        hasMergedFutureGap: leaveStartIso > todayIso,
      });
    }
  } else {
    if (homeCityId && leaveStartIso && leaveStartIso < itinerary[0].startDate) {
      rawBlocks.push({
        cityId: homeCityId,
        startDate: leaveStartIso,
        endDate: itinerary[0].startDate,
        leg: null,
        hasMergedFutureGap: leaveStartIso > todayIso,
      });
    }

    for (let i = 0; i < itinerary.length; i++) {
      if (i > 0 && homeCityId && itinerary[i - 1].endDate < itinerary[i].startDate) {
        const gapStart = itinerary[i - 1].endDate;
        rawBlocks.push({
          cityId: homeCityId,
          startDate: gapStart,
          endDate: itinerary[i].startDate,
          leg: null,
          hasMergedFutureGap: gapStart > todayIso,
        });
      }

      const leg = itinerary[i];
      rawBlocks.push({
        cityId: leg.dest,
        startDate: leg.startDate,
        endDate: leg.endDate,
        leg,
        hasMergedFutureGap: false,
      });
    }

    const lastEnd = itinerary[itinerary.length - 1].endDate;
    if (homeCityId && leaveEndIso && lastEnd < leaveEndIso) {
      rawBlocks.push({
        cityId: homeCityId,
        startDate: lastEnd,
        endDate: leaveEndIso,
        leg: null,
        hasMergedFutureGap: lastEnd > todayIso,
      });
    }
  }

  const mergedBlocks: RawStayBlock[] = [];
  for (const curr of rawBlocks) {
    const prev = mergedBlocks[mergedBlocks.length - 1];
    if (
      prev &&
      homeCityId &&
      prev.cityId === homeCityId &&
      curr.cityId === homeCityId &&
      prev.endDate === curr.startDate &&
      (prev.leg === null || curr.leg === null)
    ) {
      prev.endDate = curr.endDate;
      prev.leg = prev.leg ?? curr.leg;
      prev.hasMergedFutureGap =
        prev.hasMergedFutureGap ||
        curr.hasMergedFutureGap ||
        (curr.leg === null && curr.startDate > todayIso);
    } else {
      mergedBlocks.push({ ...curr });
    }
  }

  return mergedBlocks.map((block, idx) => {
    const nights = calculateStayNights(block.startDate, block.endDate);
    const barStart = block.startDate;
    const barEnd = nights > 0 ? addDaysIso(block.endDate, -1) : block.startDate;
    const status: LegStatus =
      block.leg && !block.hasMergedFutureGap
        ? getStatusForLeg(block.leg)
        : block.startDate <= todayIso
          ? 'done'
          : 'tbd';
    const spansToday =
      nights > 0
        ? todayIso >= block.startDate && todayIso < block.endDate
        : todayIso === block.startDate;
    const isLiveNow =
      resolvedLiveCurrentLegId !== null
        ? block.leg?.id === resolvedLiveCurrentLegId
        : spansToday;

    return {
      key: block.leg ? `leg-${block.leg.id}` : `gap-${block.startDate}`,
      idx,
      cityId: block.cityId,
      startDate: block.startDate,
      endDate: block.endDate,
      nights,
      barStart,
      barEnd,
      status,
      isLiveNow,
    };
  });
}

/**
 * Formats an ISO YYYY-MM-DD date string in UTC as `Weekday M/D` (no year or leading zeros).
 */
export function formatShortDayDate(iso: string): string {
  const ms = Date.parse(`${iso.trim()}T00:00:00Z`);
  if (Number.isNaN(ms)) return iso;
  const d = new Date(ms);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

/**
 * Formats a start/end ISO date pair as `Weekday M/D – Weekday M/D`,
 * collapsing intraday stops (`startIso === endIso`) to a single `Weekday M/D`.
 */
export function formatDateRange(startIso: string, endIso: string): string {
  const start = startIso.trim();
  const end = endIso.trim();
  if (start === end) {
    return formatShortDayDate(start);
  }
  return `${formatShortDayDate(start)} – ${formatShortDayDate(end)}`;
}

function buildContinuousMonths(
  itinerary: ItineraryLegConfig[],
  kickoff?: ItineraryMilestoneConfig,
  finale?: ItineraryMilestoneConfig
): TripMonth[] {
  let minYm: string | null = null;
  let maxYm: string | null = null;

  const considerIso = (iso?: string) => {
    const ym = iso?.trim().slice(0, 7) ?? '';
    if (!/^\d{4}-\d{2}$/.test(ym)) return;
    if (minYm === null || ym < minYm) minYm = ym;
    if (maxYm === null || ym > maxYm) maxYm = ym;
  };

  for (const leg of itinerary) {
    considerIso(leg.startDate);
    considerIso(leg.endDate);
  }
  considerIso(kickoff?.date);
  considerIso(finale?.date);

  if (!minYm || !maxYm) return [];

  const startYear = Number((minYm as string).slice(0, 4));
  const startMonth = Number((minYm as string).slice(5, 7)) - 1;
  const endYear = Number((maxYm as string).slice(0, 4));
  const endMonth = Number((maxYm as string).slice(5, 7)) - 1;

  const list: TripMonth[] = [];
  let curYear = startYear;
  let curMonth = startMonth;
  while (curYear < endYear || (curYear === endYear && curMonth <= endMonth)) {
    const ym = `${curYear}-${String(curMonth + 1).padStart(2, '0')}`;
    list.push({
      year: curYear,
      month: curMonth,
      ym,
      name: MONTH_NAMES[curMonth] ?? ym,
    });
    curMonth += 1;
    if (curMonth > 11) {
      curMonth = 0;
      curYear += 1;
    }
  }
  return list;
}

function buildContinuousWeeks(months: TripMonth[]): ContinuousWeek[] {
  if (months.length === 0) return [];
  const firstMonth = months[0];
  const lastMonth = months[months.length - 1];

  const firstDay = new Date(Date.UTC(firstMonth.year, firstMonth.month, 1));
  const gridStartMs = Date.UTC(
    firstMonth.year,
    firstMonth.month,
    1 - firstDay.getUTCDay()
  );

  const lastDay = new Date(Date.UTC(lastMonth.year, lastMonth.month + 1, 0));
  const endOffset = 6 - lastDay.getUTCDay();
  const gridEndMs = Date.UTC(
    lastMonth.year,
    lastMonth.month + 1,
    endOffset
  );

  const weeks: ContinuousWeek[] = [];
  for (let curMs = gridStartMs; curMs <= gridEndMs; curMs += 7 * MS_PER_DAY) {
    const days: ContinuousDayCell[] = [];
    for (let d = 0; d < 7; d++) {
      const cur = new Date(curMs + d * MS_PER_DAY);
      const month = cur.getUTCMonth();
      const iso = toIsoDateUtc(cur);
      days.push({
        iso,
        dayNum: cur.getUTCDate(),
        month,
        monthShort: MONTH_SHORT_NAMES[month] ?? '',
        ym: iso.slice(0, 7),
      });
    }

    const rawTransitionCol = days.findIndex(
      (day, idx) => idx > 0 && day.month !== days[idx - 1].month
    );
    const isTrailingSpillover =
      rawTransitionCol > 0 && days[rawTransitionCol].ym > lastMonth.ym;
    const transitionCol = isTrailingSpillover ? -1 : rawTransitionCol;
    const ownerDay = transitionCol > 0 ? days[transitionCol] : days[0];

    weeks.push({
      days,
      wStart: days[0].iso,
      wEnd: days[6].iso,
      transitionCol,
      ownerMonthName: MONTH_NAMES[ownerDay.month] ?? ownerDay.ym,
      ownerYm: ownerDay.ym,
    });
  }
  return weeks;
}

function getInitialMonthIndex(months: TripMonth[]): number {
  if (months.length === 0) return 0;
  const now = new Date();
  const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const exactMatch = months.findIndex((m) => m.ym === currentYm);
  if (exactMatch >= 0) return exactMatch;

  const monthMatch = months.findIndex((m) => m.month === now.getMonth());
  if (monthMatch >= 0) return monthMatch;

  return 0;
}

/**
 * Vertically centers `row` inside `container` without scrolling past the top boundary.
 */
function centerRowInScrollContainer(
  container: HTMLDivElement | null,
  row: HTMLDivElement | null
): void {
  if (!container || !row) return;
  const containerRect = container.getBoundingClientRect();
  const rowRect = row.getBoundingClientRect();
  const targetScrollTop =
    container.scrollTop +
    (rowRect.top - containerRect.top) -
    containerRect.height / 2 +
    rowRect.height / 2;
  container.scrollTop = Math.max(0, targetScrollTop);
}

/**
 * Sticky left gutter bar with a -90° rotated (Read Up) month label shared across Calendar and List views.
 */
function StickyMonthGutter({
  label,
  zClass,
  tone = 'sky',
}: {
  label: string;
  zClass: string;
  tone?: 'sky' | 'amber';
}) {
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
}

function StatusPinGlyph({
  status,
  isLiveNow = false,
}: {
  status: LegStatus;
  isLiveNow?: boolean;
}) {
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
}

function ItineraryStatusKey({ mode }: { mode: 'calendar' | 'list' }) {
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
}

function getCalendarBarClasses(status: LegStatus, isIntraday: boolean, idx: number): string {
  if (status === 'done') {
    if (isIntraday) {
      return 'bg-amber-500/25 border-amber-400/50 text-amber-100';
    }
    return idx % 2 === 0
      ? 'bg-sky-900/65 border-sky-400/50 text-sky-100'
      : 'bg-slate-800/95 border-sky-500/40 text-sky-100';
  }
  if (status === 'booked') {
    if (isIntraday) {
      return 'bg-slate-950/90 border-amber-300/65 text-amber-200';
    }
    return 'bg-slate-950/90 border-slate-300/65 text-slate-100';
  }
  if (isIntraday) {
    return 'bg-slate-950/25 border-dashed border-amber-400/50 text-amber-300/80';
  }
  return 'bg-slate-950/25 border-dashed border-slate-500/75 text-slate-400';
}

export const ItineraryPanel: React.FC<ItineraryPanelProps> = ({
  itinerary,
  homeCityId,
  kickoff,
  finale,
  cities,
  legStatuses,
  liveCurrentLegId,
  todayIso: todayIsoProp,
  initialMode = 'calendar',
  isActive = true,
  className = 'w-full max-w-xl max-h-[82dvh]',
  onClose,
}) => {
  const resolvedHomeCityId = (homeCityId ?? itinerary[0]?.source ?? 'NYC').trim();
  const normalizedKickoff = useMemo<ItineraryMilestoneConfig | undefined>(() => {
    const date = kickoff?.date.trim() ?? '';
    const label = kickoff?.label.trim() ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !label) return undefined;
    return { date, label };
  }, [kickoff]);

  const normalizedFinale = useMemo<ItineraryMilestoneConfig | undefined>(() => {
    const date = finale?.date.trim() ?? '';
    const label = finale?.label.trim() ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !label) return undefined;
    return { date, label };
  }, [finale]);

  const months = useMemo<TripMonth[]>(
    () => buildContinuousMonths(itinerary, normalizedKickoff, normalizedFinale),
    [itinerary, normalizedKickoff, normalizedFinale]
  );

  const [activeMode, setActiveMode] = useState<'calendar' | 'list'>(initialMode);

  const calendarContainerRef = useRef<HTMLDivElement>(null);
  const currentCalendarRowRef = useRef<HTMLDivElement>(null);
  const listContainerRef = useRef<HTMLDivElement>(null);
  const currentLegRowRef = useRef<HTMLDivElement>(null);

  const todayIso = useMemo(
    () => todayIsoProp ?? getLocalTodayIso(),
    [todayIsoProp]
  );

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

  useEffect(() => {
    if (!isActive) return;
    setActiveMode(initialMode);
  }, [initialMode, isActive]);

  useEffect(() => {
    if (!isActive || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isActive, onClose]);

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

  const groupedByMonth = useMemo(() => {
    const groups = new Map<
      string,
      { stays: DisplayStay[]; hasKickoff: boolean; hasFinale: boolean }
    >();
    for (const stay of displayStays) {
      const ym = stay.startDate.slice(0, 7);
      const existing = groups.get(ym);
      if (existing) {
        existing.stays.push(stay);
      } else {
        groups.set(ym, { stays: [stay], hasKickoff: false, hasFinale: false });
      }
    }
    if (normalizedKickoff) {
      const kickoffYm = normalizedKickoff.date.slice(0, 7);
      const existing = groups.get(kickoffYm);
      if (existing) {
        existing.hasKickoff = true;
      } else {
        groups.set(kickoffYm, { stays: [], hasKickoff: true, hasFinale: false });
      }
    }
    if (normalizedFinale) {
      const finaleYm = normalizedFinale.date.slice(0, 7);
      const existing = groups.get(finaleYm);
      if (existing) {
        existing.hasFinale = true;
      } else {
        groups.set(finaleYm, { stays: [], hasKickoff: false, hasFinale: true });
      }
    }
    return Array.from(groups.entries())
      .sort(([ymA], [ymB]) => ymA.localeCompare(ymB))
      .map(([ym, { stays, hasKickoff, hasFinale }]) => {
        const monthNum = Number(ym.slice(5, 7)) - 1;
        return {
          ym,
          monthName: MONTH_NAMES[monthNum] ?? ym,
          stays,
          hasKickoff,
          hasFinale,
        };
      });
  }, [displayStays, normalizedFinale, normalizedKickoff]);

  const initialMonthIndex = useMemo(() => getInitialMonthIndex(months), [months]);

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

  const defaultCalendarMonth = months[initialMonthIndex]?.name ?? '';
  const [activeCalendarMonth, setActiveCalendarMonth] = useState<string>(defaultCalendarMonth);
  const scrollSpyRafRef = useRef<number | null>(null);

  const updateCalendarScrollSpy = useCallback(() => {
    const container = calendarContainerRef.current;
    if (!container) return;
    const rows = container.querySelectorAll<HTMLElement>('[data-week-month]');
    if (rows.length === 0) return;

    if (container.scrollTop <= 8) {
      const firstMonth = rows[0].getAttribute('data-week-month');
      if (firstMonth) setActiveCalendarMonth(firstMonth);
      return;
    }

    if (container.scrollTop + container.clientHeight >= container.scrollHeight - 8) {
      const lastMonth = rows[rows.length - 1].getAttribute('data-week-month');
      if (lastMonth) setActiveCalendarMonth(lastMonth);
      return;
    }

    const probeY = container.getBoundingClientRect().top + container.clientHeight * 0.35;
    for (const row of rows) {
      const rect = row.getBoundingClientRect();
      if (rect.bottom >= probeY) {
        const monthLabel = row.getAttribute('data-week-month');
        if (monthLabel) setActiveCalendarMonth(monthLabel);
        break;
      }
    }
  }, []);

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
    if (!isActive || activeMode !== 'calendar') return;
    centerRowInScrollContainer(calendarContainerRef.current, currentCalendarRowRef.current);
    updateCalendarScrollSpy();
  }, [isActive, activeMode, continuousWeeks, todayIso, updateCalendarScrollSpy]);

  useLayoutEffect(() => {
    if (!isActive || activeMode !== 'list') return;
    centerRowInScrollContainer(listContainerRef.current, currentLegRowRef.current);
  }, [isActive, activeMode, currentStayKey, isFinaleCurrent, isKickoffCurrent]);

  if (!isActive) return null;

  return (
    <div
      data-testid="itinerary-panel"
      onClick={onClose ? (e) => e.stopPropagation() : undefined}
      className={`${className} rounded-2xl border border-slate-700/85 bg-slate-900/95 shadow-2xl overflow-hidden flex flex-col text-slate-100`}
    >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 border-b border-slate-800 shrink-0">
          {/* Calendar | List Toggle */}
          <div
            role="tablist"
            aria-label="Itinerary View"
            className="flex items-center rounded-lg border border-slate-800 bg-slate-950/80 p-0.5 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'calendar'}
              onClick={() => setActiveMode('calendar')}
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
              onClick={() => setActiveMode('list')}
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

          {/* Static Read-Only Status Key (Desktop inline) */}
          <div
            data-testid="itinerary-status-key-desktop"
            className="hidden sm:flex items-center gap-2.5 text-[11px] select-none cursor-default"
          >
            <ItineraryStatusKey mode={activeMode} />
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onClose ? (
              <>
                {activeMode === 'list' && (
                  <span className="hidden md:inline-block rounded bg-slate-800 px-2 py-0.5 text-xs font-mono text-slate-300">
                    {itinerary.length} stops
                  </span>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Itinerary"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            ) : (
              <span
                data-testid="itinerary-stops-count"
                className="inline-block rounded bg-slate-800 px-2 py-0.5 text-xs font-mono text-slate-300"
              >
                {itinerary.length} stops
              </span>
            )}
          </div>
        </div>

        {/* Static Read-Only Status Key (Mobile slim strip below header, keeping Close pinned top-right) */}
        <div
          data-testid="itinerary-status-key-mobile"
          className="flex sm:hidden items-center justify-center gap-3 px-3 py-1.5 border-b border-slate-800/80 bg-slate-950/50 text-[11px] select-none cursor-default shrink-0"
        >
          <ItineraryStatusKey mode={activeMode} />
        </div>

        {/* Calendar View (Scrollable Multi-Month Sections with Sticky Left Gutter) */}
        {activeMode === 'calendar' ? (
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
              data-testid="itinerary-calendar-scroll"
              onScroll={handleCalendarScroll}
              className="overflow-y-auto flex-1"
            >
              <div className="flex min-h-full">
                <StickyMonthGutter label={activeCalendarMonth} zClass="z-20" />
                <div className="flex-1 min-w-0 p-2 sm:p-2.5 space-y-1.5">
                  {continuousWeeks.map((week) => {
                    const todayCol = week.days.findIndex((day) => day.iso === todayIso);
                    const isTargetWeek = hasTodayInTrip
                      ? todayCol >= 0
                      : week.wStart === fallbackTargetWeekStart;
                    const weekBars = barsByWeekStart.get(week.wStart) ?? [];
                    const hasSplit = week.transitionCol > 0;
                    const kickoffExactCol = normalizedKickoff
                      ? week.days.findIndex((day) => day.iso === normalizedKickoff.date)
                      : -1;
                    const isKickoffWeek = kickoffExactCol >= 0;
                    const preLeaveEndCol = !normalizedKickoff || week.wStart > normalizedKickoff.date
                      ? -1
                      : week.wEnd <= normalizedKickoff.date
                        ? 6
                        : kickoffExactCol;
                    const finaleExactCol = normalizedFinale
                      ? week.days.findIndex((day) => day.iso === normalizedFinale.date)
                      : -1;
                    const isFinaleWeek = finaleExactCol >= 0;
                    const postLeaveStartCol = !normalizedFinale || week.wEnd < normalizedFinale.date
                      ? -1
                      : week.wStart >= normalizedFinale.date
                        ? 0
                        : finaleExactCol;
                    const showMonthSplit =
                      hasSplit && preLeaveEndCol < week.transitionCol && postLeaveStartCol !== 0;

                    return (
                      <div
                        key={week.wStart}
                        data-week-month={week.ownerMonthName}
                        ref={isTargetWeek ? currentCalendarRowRef : undefined}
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
                            data-testid={isKickoffWeek ? 'itinerary-pre-leave-boundary' : undefined}
                            className="pointer-events-none absolute inset-0 grid grid-cols-7"
                          >
                            <div
                              style={{
                                gridColumn: `1 / span ${preLeaveEndCol + 1}`,
                              }}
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
                            data-testid={isFinaleWeek ? 'itinerary-post-leave-boundary' : undefined}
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
                            const isKickoffDay = normalizedKickoff?.date === day.iso;
                            const isBeforeKickoff = Boolean(
                              normalizedKickoff && day.iso < normalizedKickoff.date
                            );
                            const isFinaleDay = normalizedFinale?.date === day.iso;
                            const isAfterFinale = Boolean(
                              normalizedFinale && day.iso > normalizedFinale.date
                            );
                            const isFirstOfMonth = day.dayNum === 1;
                            const isSplitBoundary = showMonthSplit && colIdx === week.transitionCol;
                            const isKickoffBoundary =
                              isKickoffWeek && colIdx === kickoffExactCol && colIdx < 6;
                            const isFinaleBoundary = isFinaleWeek && colIdx === finaleExactCol && colIdx > 0;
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

                        <div
                          className="relative z-10 grid grid-cols-7 gap-0.5 px-0.5 mt-0.5"
                          style={{ gridAutoFlow: 'dense' }}
                        >
                          {isKickoffWeek && normalizedKickoff && (
                            <div
                              data-testid="itinerary-kickoff-calendar"
                              style={{
                                gridColumn: `1 / span ${kickoffExactCol + 1}`,
                              }}
                              title={`${normalizedKickoff.label}: ${formatShortDayDate(normalizedKickoff.date)}`}
                              className="min-w-0 truncate rounded border border-amber-400/65 bg-amber-500/15 px-1.5 py-0.5 text-right text-[11px] sm:text-xs font-semibold text-amber-200 select-text flex items-center justify-end gap-1.5"
                            >
                              <span
                                className="inline-block h-2 w-2 rotate-45 rounded-[1px] bg-amber-400 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="truncate">{normalizedKickoff.label}</span>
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
                            const isIntraday = stay.nights === 0;
                            const barStyle = getCalendarBarClasses(stay.status, isIntraday, stay.idx);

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

                          {isFinaleWeek && normalizedFinale && (
                            <div
                              data-testid="itinerary-finale-calendar"
                              style={{
                                gridColumn: `${finaleExactCol + 1} / span ${7 - finaleExactCol}`,
                              }}
                              title={`${normalizedFinale.label}: ${formatShortDayDate(normalizedFinale.date)}`}
                              className="truncate rounded border border-amber-400/65 bg-amber-500/15 px-1.5 py-0.5 text-left text-[11px] sm:text-xs font-semibold text-amber-200 select-text flex items-center gap-1.5"
                            >
                              <span
                                className="inline-block h-2 w-2 rotate-45 rounded-[1px] bg-amber-400 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="truncate">{normalizedFinale.label}</span>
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
        ) : (
          /* List View (Monthly Agenda Timeline with Weekday M/D Dates) */
          <div
            ref={listContainerRef}
            data-testid="itinerary-list-scroll"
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
                    {hasKickoff && normalizedKickoff && (
                      <div
                        data-testid="itinerary-kickoff-list"
                        ref={isKickoffCurrent ? currentLegRowRef : undefined}
                        aria-current={isKickoffCurrent ? 'date' : undefined}
                        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs bg-amber-500/[0.08] ${
                          isMilestoneOnlySection && !hasFinale ? 'flex-1' : ''
                        } ${
                          isKickoffCurrent
                            ? 'ring-2 ring-inset ring-amber-400/90'
                            : ''
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="inline-block h-2.5 w-2.5 rotate-45 rounded-[2px] bg-amber-400 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-amber-200 truncate">
                            {normalizedKickoff.label}
                          </span>
                        </div>

                        <span className="font-mono text-[11px] sm:text-xs font-semibold text-amber-300 tabular-nums shrink-0">
                          {formatShortDayDate(normalizedKickoff.date)}
                        </span>
                      </div>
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
                            isCurrentStay
                              ? 'bg-sky-500/10 ring-2 ring-inset ring-sky-400/90'
                              : ''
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

                    {hasFinale && normalizedFinale && (
                      <div
                        data-testid="itinerary-finale-list"
                        ref={isFinaleCurrent ? currentLegRowRef : undefined}
                        aria-current={isFinaleCurrent ? 'date' : undefined}
                        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs bg-amber-500/[0.08] ${
                          isMilestoneOnlySection && !hasKickoff ? 'flex-1' : ''
                        } ${
                          isFinaleCurrent
                            ? 'ring-2 ring-inset ring-amber-400/90'
                            : ''
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="inline-block h-2.5 w-2.5 rotate-45 rounded-[2px] bg-amber-400 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-amber-200 truncate">
                            {normalizedFinale.label}
                          </span>
                        </div>

                        <span className="font-mono text-[11px] sm:text-xs font-semibold text-amber-300 tabular-nums shrink-0">
                          {formatShortDayDate(normalizedFinale.date)}
                        </span>
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
    </div>
  );
};

export const ItineraryModal: React.FC<ItineraryModalProps> = ({
  isOpen,
  itinerary,
  homeCityId,
  kickoff,
  finale,
  cities,
  legStatuses,
  liveCurrentLegId,
  todayIso,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Itinerary"
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/65 p-3 sm:p-4 backdrop-blur-[2px]"
    >
      <ItineraryPanel
        isActive={isOpen}
        itinerary={itinerary}
        homeCityId={homeCityId}
        kickoff={kickoff}
        finale={finale}
        cities={cities}
        legStatuses={legStatuses}
        liveCurrentLegId={liveCurrentLegId}
        todayIso={todayIso}
        onClose={onClose}
      />
    </div>
  );
};
