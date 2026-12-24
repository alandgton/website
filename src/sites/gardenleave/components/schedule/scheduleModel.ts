import { calculateNightsBetween } from '../../config/itinerary.config';
import type {
  ItineraryLegConfig,
  ItineraryMilestoneConfig,
  LegStatus,
} from '../../config/types';
import { getLocalTodayIso } from '../../utils/legStatus';

export interface TripMonth {
  year: number;
  month: number; // 0-indexed (0 = January)
  ym: string; // YYYY-MM
  name: string;
}

export interface ContinuousDayCell {
  iso: string;
  dayNum: number;
  month: number; // 0-indexed (0 = January)
  monthShort: string;
  ym: string;
}

export interface ContinuousWeek {
  days: ContinuousDayCell[];
  wStart: string;
  wEnd: string;
  transitionCol: number;
  ownerMonthName: string;
  ownerYm: string;
}

export interface DisplayStay {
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

export interface MonthStayGroup {
  ym: string;
  monthName: string;
  stays: DisplayStay[];
  hasKickoff: boolean;
  hasFinale: boolean;
}

const MS_PER_DAY = 86_400_000;

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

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

export function normalizeMilestone(
  milestone?: ItineraryMilestoneConfig
): ItineraryMilestoneConfig | undefined {
  const date = milestone?.date.trim() ?? '';
  const label = milestone?.label.trim() ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !label) return undefined;
  return { date, label };
}

export function buildDisplayStays(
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
    const nights = calculateNightsBetween(block.startDate, block.endDate);
    const barStart = block.startDate;
    const barEnd = nights > 0 ? addDaysIso(block.endDate, -1) : block.startDate;
    const status: LegStatus =
      block.leg && (!block.hasMergedFutureGap || block.leg.booked)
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

export function groupStaysByMonth(
  displayStays: DisplayStay[],
  kickoff?: ItineraryMilestoneConfig,
  finale?: ItineraryMilestoneConfig
): MonthStayGroup[] {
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
  if (kickoff) {
    const kickoffYm = kickoff.date.slice(0, 7);
    const existing = groups.get(kickoffYm);
    if (existing) existing.hasKickoff = true;
    else groups.set(kickoffYm, { stays: [], hasKickoff: true, hasFinale: false });
  }
  if (finale) {
    const finaleYm = finale.date.slice(0, 7);
    const existing = groups.get(finaleYm);
    if (existing) existing.hasFinale = true;
    else groups.set(finaleYm, { stays: [], hasKickoff: false, hasFinale: true });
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
}

export function formatShortDayDate(iso: string): string {
  const ms = Date.parse(`${iso.trim()}T00:00:00Z`);
  if (Number.isNaN(ms)) return iso;
  const d = new Date(ms);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

export function formatDateRange(startIso: string, endIso: string): string {
  const start = startIso.trim();
  const end = endIso.trim();
  if (start === end) return formatShortDayDate(start);
  return `${formatShortDayDate(start)} – ${formatShortDayDate(end)}`;
}

export function buildContinuousMonths(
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

export function buildContinuousWeeks(months: TripMonth[]): ContinuousWeek[] {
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
  const gridEndMs = Date.UTC(lastMonth.year, lastMonth.month + 1, endOffset);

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

export function getInitialMonthIndex(months: TripMonth[], todayIso: string): number {
  if (months.length === 0) return 0;
  const match = /^(\d{4})-(\d{2})/.exec(todayIso.trim());
  const currentYm = match ? `${match[1]}-${match[2]}` : getLocalTodayIso().slice(0, 7);
  const exactMatch = months.findIndex((m) => m.ym === currentYm);
  if (exactMatch >= 0) return exactMatch;

  const currentMonth = Number(currentYm.slice(5, 7)) - 1;
  const monthMatch = months.findIndex((m) => m.month === currentMonth);
  if (monthMatch >= 0) return monthMatch;

  return 0;
}

export function centerRowInScrollContainer(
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

export function getCalendarBarClasses(
  status: LegStatus,
  isIntraday: boolean,
  idx: number
): string {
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
