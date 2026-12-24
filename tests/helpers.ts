import { expect, type Locator, type Page } from '@playwright/test';
import {
  GARDEN_LEAVE_FINALE,
  GARDEN_LEAVE_KICKOFF,
  ITINERARY,
} from '../src/sites/gardenleave/config/itinerary.config';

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

export interface DerivedTripMonth {
  ym: string;
  month: number;
  name: string;
}

/**
 * Collects console errors (ignoring missing favicon.ico) and uncaught page errors
 * for assertion at the end of each Playwright test.
 */
export function trackRuntimeErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const url = msg.location()?.url ?? '';
      if (url.endsWith('/favicon.ico')) return;
      errors.push(`console.error: ${msg.text()}${url ? ` [${url}]` : ''}`);
    }
  });
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  return errors;
}

/** Asserts the document has zero horizontal overflow at the active viewport. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(hasOverflow).toBe(false);
}

/** Asserts a text element fits within its rendered width without ellipsis truncation. */
export async function expectNotTruncated(locator: Locator): Promise<void> {
  const isTruncated = await locator.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  expect(isTruncated).toBe(false);
}

/** Derives all trip calendar months spanned by kickoff, itinerary legs, and finale. */
export function deriveTripMonths(): DerivedTripMonth[] {
  let minYm = GARDEN_LEAVE_KICKOFF.date.slice(0, 7);
  let maxYm = GARDEN_LEAVE_FINALE.date.slice(0, 7);
  for (const leg of ITINERARY) {
    const sYm = leg.startDate.slice(0, 7);
    const eYm = leg.endDate.slice(0, 7);
    if (sYm < minYm) minYm = sYm;
    if (eYm > maxYm) maxYm = eYm;
  }

  const months: DerivedTripMonth[] = [];
  let curYear = Number(minYm.slice(0, 4));
  let curMonth = Number(minYm.slice(5, 7)) - 1;
  const endYear = Number(maxYm.slice(0, 4));
  const endMonth = Number(maxYm.slice(5, 7)) - 1;

  while (curYear < endYear || (curYear === endYear && curMonth <= endMonth)) {
    const ym = `${curYear}-${String(curMonth + 1).padStart(2, '0')}`;
    months.push({ ym, month: curMonth, name: MONTH_NAMES[curMonth] });
    curMonth += 1;
    if (curMonth > 11) {
      curMonth = 0;
      curYear += 1;
    }
  }
  return months;
}

/** Mirrors SchedulePanel's default active month resolution for a given ISO date or now. */
export function deriveCurrentTripMonth(todayIso?: string): DerivedTripMonth {
  const tripMonths = deriveTripMonths();
  const ref = todayIso
    ? todayIso.slice(0, 7)
    : (() => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      })();
  const refMonth = Number(ref.slice(5, 7)) - 1;
  return (
    tripMonths.find((m) => m.ym === ref) ??
    tripMonths.find((m) => m.month === refMonth) ??
    tripMonths[0]
  );
}

/**
 * Picks a stable ISO date inside the itinerary where at least one leg has started (Done),
 * plus upcoming Booked and TBD legs remain future-dated whenever present in ITINERARY.
 */
export function deriveRepresentativeTripDateIso(): string {
  for (const leg of ITINERARY) {
    const candidate = leg.startDate;
    const { doneIndex, bookedIndex, tbdIndex } = findStatusLegIndices(candidate);
    if (doneIndex >= 0 && bookedIndex >= 0 && tbdIndex >= 0) {
      return candidate;
    }
  }
  return ITINERARY[Math.max(0, Math.floor(ITINERARY.length / 2))]?.startDate ?? GARDEN_LEAVE_KICKOFF.date;
}

/** Finds indices of Done, Booked, and TBD legs for a given pinned ISO date. */
export function findStatusLegIndices(todayIso: string): {
  doneIndex: number;
  bookedIndex: number;
  tbdIndex: number;
} {
  return {
    doneIndex: ITINERARY.findIndex((leg) => leg.startDate <= todayIso),
    bookedIndex: ITINERARY.findIndex((leg) => leg.startDate > todayIso && leg.booked),
    tbdIndex: ITINERARY.findIndex((leg) => leg.startDate > todayIso && !leg.booked),
  };
}
