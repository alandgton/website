import { expect, test } from '@playwright/test';
import {
  GARDEN_LEAVE_FINALE,
  GARDEN_LEAVE_KICKOFF,
  ITINERARY,
} from '../src/sites/gardenleave/config/itinerary.config';
import { computeJourneyStatuses } from '../src/sites/gardenleave/utils/legStatus';
import { trackRuntimeErrors } from './helpers';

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

function deriveTripMonths() {
  let minYm = GARDEN_LEAVE_KICKOFF.date.slice(0, 7);
  let maxYm = GARDEN_LEAVE_FINALE.date.slice(0, 7);
  for (const leg of ITINERARY) {
    const sYm = leg.startDate.slice(0, 7);
    const eYm = leg.endDate.slice(0, 7);
    if (sYm < minYm) minYm = sYm;
    if (eYm > maxYm) maxYm = eYm;
  }

  const months: Array<{ ym: string; month: number; name: string }> = [];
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

test.describe('Garden Leave Travel Map — Mobile (390x844, touch)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('expanding and compacting photo during Journey Playback does not pause playback', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.goto('/gardenleave/');

    const playJourneyBtn = page.locator('button[title="Start Interactive Journey Playback"]');
    await expect(playJourneyBtn).toBeVisible();
    await expect(page.getByRole('button', { name: 'Schedule' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Itinerary' })).toHaveCount(0);

    await playJourneyBtn.tap();

    await page.getByRole('button', { name: '2x', exact: true }).tap();
    await page.locator('button[title="Play Journey"]').tap();

    const pauseBtn = page.locator('button[title="Pause Journey"]');
    await expect(pauseBtn).toBeVisible();

    const expandBtn = page.locator('button[aria-label="Expand photo"]');
    await expect(expandBtn).toBeVisible();
    await expandBtn.tap();

    const compactBtn = page.getByRole('button', { name: 'Compact' });
    await expect(compactBtn).toBeVisible();

    const scrubber = page.locator('input[type="range"]');
    const indexAtExpand = Number(await scrubber.inputValue());

    // At 2x speed (750ms/leg), waiting 1800ms must advance at least 2 legs while expanded.
    await page.waitForTimeout(1800);
    const indexWhileExpanded = Number(await scrubber.inputValue());

    expect(indexWhileExpanded).toBeGreaterThan(indexAtExpand);
    await expect(pauseBtn).toBeVisible();

    await compactBtn.tap();
    await expect(expandBtn).toBeVisible();

    await page.waitForTimeout(1000);
    const indexAfterCompact = Number(await scrubber.inputValue());

    expect(indexAfterCompact).toBeGreaterThan(indexWhileExpanded);
    await expect(pauseBtn).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Schedule modal pins Close button to top-right across Calendar and List views', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.goto('/gardenleave/');

    await page.getByRole('button', { name: 'Schedule' }).tap();

    const dialog = page.getByRole('dialog', { name: 'Schedule' });
    await expect(dialog).toBeVisible();

    const modalCard = dialog.locator('> div');
    const closeBtn = dialog.getByRole('button', { name: 'Close Schedule' });
    const tablistEl = dialog.getByRole('tablist', { name: 'Schedule View' });

    const cardCal = await modalCard.boundingBox();
    const closeCal = await closeBtn.boundingBox();
    const tablistCal = await tablistEl.boundingBox();
    expect(cardCal).not.toBeNull();
    expect(closeCal).not.toBeNull();
    expect(tablistCal).not.toBeNull();

    // Close button stays aligned on Row 1 at the top-right corner of the modal card
    expect(Math.abs(closeCal!.y - tablistCal!.y)).toBeLessThan(12);
    expect(closeCal!.x + closeCal!.width).toBeGreaterThan(cardCal!.x + cardCal!.width - 24);

    const relXCal = Math.round(closeCal!.x - cardCal!.x);
    const relYCal = Math.round(closeCal!.y - cardCal!.y);

    // Toggle to List view and confirm the Close button stays at the exact same top-right spot
    await dialog.getByRole('tab', { name: 'List' }).tap();
    const cardList = await modalCard.boundingBox();
    const closeList = await closeBtn.boundingBox();
    expect(cardList).not.toBeNull();
    expect(closeList).not.toBeNull();

    expect(Math.round(closeList!.x - cardList!.x)).toBe(relXCal);
    expect(Math.round(closeList!.y - cardList!.y)).toBe(relYCal);

    await closeBtn.tap();
    await expect(dialog).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('renders static Done/Booked/TBD unified bottom legend, mobile Schedule status key, and playback status pill without toggles', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.goto('/gardenleave/');

    // Unified Bottom Legend Card includes static read-only Done / Booked / TBD items (0 toggle buttons)
    const statusLegend = page.getByTestId('status-legend');
    await expect(statusLegend).toBeVisible();
    await expect(statusLegend.getByText('Done', { exact: true })).toBeVisible();
    await expect(statusLegend.getByText('Booked', { exact: true })).toBeVisible();
    await expect(statusLegend.getByText('TBD', { exact: true })).toBeVisible();
    await expect(statusLegend.locator('button')).toHaveCount(0);

    // Unified Bottom Legend Card fits inside 390px viewport with zero horizontal overflow
    const legendBox = await statusLegend.boundingBox();
    expect(legendBox).not.toBeNull();
    expect(legendBox!.x).toBeGreaterThanOrEqual(0);
    expect(legendBox!.x + legendBox!.width).toBeLessThanOrEqual(390);

    // Clicking Done/Booked/TBD legend text does not filter or hide any transit legs
    const totalLegsBefore = await page.locator('.transit-lines-layer > g').count();
    await statusLegend.getByText('Done', { exact: true }).tap();
    await statusLegend.getByText('TBD', { exact: true }).tap();
    expect(await page.locator('.transit-lines-layer > g').count()).toBe(totalLegsBefore);

    // Mobile Schedule modal renders static read-only status strip below header across Calendar & List
    await page.getByRole('button', { name: 'Schedule' }).tap();
    const dialog = page.getByRole('dialog', { name: 'Schedule' });
    const mobileKey = dialog.getByTestId('schedule-status-key-mobile');
    await expect(mobileKey).toBeVisible();
    await expect(mobileKey.locator('button')).toHaveCount(0);
    await expect(mobileKey.getByText('Done', { exact: true })).toBeVisible();
    await expect(mobileKey.getByText('Booked', { exact: true })).toBeVisible();
    await expect(mobileKey.getByText('TBD', { exact: true })).toBeVisible();

    await dialog.getByRole('tab', { name: 'List' }).tap();
    await expect(mobileKey).toBeVisible();
    await expect(dialog.locator('[data-status="tbd"]').first()).toBeVisible();
    await dialog.getByRole('button', { name: 'Close Schedule' }).tap();

    // Journey Playback leg banner shows compact read-only status pill across Done, Booked, and TBD legs
    await page.locator('button[title="Start Interactive Journey Playback"]').tap();
    const statusPill = page.getByTestId('playback-leg-status');
    await expect(statusPill).toBeVisible();
    await expect(statusPill).toHaveText('Done');

    // Scrub to last leg (Rusutsu — TBD)
    const scrubber = page.locator('input[type="range"]');
    await scrubber.fill(String(ITINERARY.length - 1));
    await expect(statusPill).toHaveText('TBD');

    // Scrub to Sapporo Jan leg (index length - 2 — Booked)
    await scrubber.fill(String(ITINERARY.length - 2));
    await expect(statusPill).toHaveText('Booked');

    expect(errors).toEqual([]);
  });

  test('RegionSelectorBar keeps Schedule tab visible without truncation or overflow on 360px mobile', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/gardenleave/');

    const scheduleBtn = page.getByRole('button', { name: 'Schedule' });
    await expect(scheduleBtn).toBeVisible();
    await expect(page.getByRole('button', { name: 'Itinerary' })).toHaveCount(0);

    const isTruncated = await scheduleBtn
      .locator('span')
      .evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(isTruncated).toBe(false);

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);
    expect(errors).toEqual([]);
  });
});

test.describe('Garden Leave Travel Map — Desktop (1280x800)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('Journey Playback advances smoothly and desktop postcard Hold badge releases on mouse leave', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.goto('/gardenleave/');

    const playJourneyBtn = page.locator('button[title="Start Interactive Journey Playback"]');
    await expect(playJourneyBtn).toBeVisible();
    await expect(page.getByRole('button', { name: 'Schedule' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Itinerary' })).toHaveCount(0);

    await playJourneyBtn.click();
    await page.getByRole('button', { name: '2x', exact: true }).click();
    await page.locator('button[title="Play Journey"]').click();

    await expect(page.locator('button[title="Pause Journey"]')).toBeVisible();

    const postcard = page.locator('aside[aria-label^="Photos from"]');
    await expect(postcard).toBeVisible();

    // Hovering desktop postcard pauses playback and displays Hold badge
    await postcard.hover();
    const holdBadge = postcard.locator('span[title="Playback paused while inspecting photo"]');
    await expect(holdBadge).toBeVisible();

    const scrubber = page.locator('input[type="range"]');
    const indexBeforeUnhover = Number(await scrubber.inputValue());

    // Moving cursor off postcard clears Hold badge and resumes auto-advance
    await page.mouse.move(640, 300);
    await expect(holdBadge).toHaveCount(0);

    await page.waitForTimeout(1600);
    const indexAfterUnhover = Number(await scrubber.inputValue());

    expect(indexAfterUnhover).toBeGreaterThan(indexBeforeUnhover);
    expect(errors).toEqual([]);
  });

  test('Centered Schedule modal opens on current month Calendar, switches to List with Weekday M/D dates, and stays read-only', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.goto('/gardenleave/');

    const scheduleBtn = page.getByRole('button', { name: 'Schedule' });
    await scheduleBtn.click();

    const dialog = page.getByRole('dialog', { name: 'Schedule' });
    await expect(dialog).toBeVisible();

    const calendarTab = dialog.getByRole('tab', { name: 'Calendar' });
    const listTab = dialog.getByRole('tab', { name: 'List' });
    await expect(calendarTab).toHaveAttribute('aria-selected', 'true');
    await expect(listTab).toHaveAttribute('aria-selected', 'false');

    // Compute expected default month name dynamically from ITINERARY (matching getInitialMonthIndex)
    const tripMonths = deriveTripMonths();
    const now = new Date();
    const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const expectedMonth =
      tripMonths.find((m) => m.ym === currentYm) ??
      tripMonths.find((m) => m.month === now.getMonth()) ??
      tripMonths[0];

    await expect(dialog.getByText(expectedMonth.name, { exact: true })).toBeVisible();
    await expect(dialog.getByText(`${expectedMonth.name} ${expectedMonth.ym.slice(0, 4)}`)).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: /Previous month|Next month/i })).toHaveCount(0);

    // Scroll vertically to the top of the Calendar view to reveal August, kickoff milestone & opening NYC stay
    const calScroll = dialog.getByTestId('schedule-calendar-scroll');
    await calScroll.evaluate((el) => {
      el.scrollTop = 0;
    });
    await expect(dialog.getByText('August', { exact: true })).toBeVisible();
    await expect(dialog.getByTestId('schedule-kickoff-calendar')).toHaveText(
      GARDEN_LEAVE_KICKOFF.label
    );
    await expect(
      dialog.locator('[title="New York City (Done): Sat 8/15 – Thu 8/20"]').first()
    ).toBeVisible();

    // Scroll vertically to the bottom of the Calendar view to reveal continuous NYC stay & April finale
    await calScroll.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect(dialog.getByText('April', { exact: true })).toBeVisible();
    await expect(
      dialog.locator('[title="New York City (TBD): Thu 1/28 – Mon 4/19"]').last()
    ).toBeVisible();
    await expect(dialog.getByTestId('schedule-finale-calendar')).toHaveText(
      GARDEN_LEAVE_FINALE.label
    );

    // Switch to List view (Monthly Agenda Timeline) and verify it centers on the current row
    await listTab.click();
    await expect(listTab).toHaveAttribute('aria-selected', 'true');
    const currentRow = dialog.locator('[aria-current="date"]');
    await expect(currentRow).toBeVisible();

    // Clicking the centered current row keeps the modal open (read-only)
    await currentRow.click();
    await expect(dialog).toBeVisible();

    // Close via Escape
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    // Reopen and close via Close button
    await scheduleBtn.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Close Schedule' }).click();
    await expect(dialog).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('loads self-hosted countries + US/CA/CN Admin-1 TopoJSONs without external fetches or country flash', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    const externalTopologyRequests: string[] = [];
    let sawLocalCountriesRequest = false;
    let sawLocalAdmin1Request = false;
    let releaseAdmin1!: () => void;
    const admin1Gate = new Promise<void>((resolve) => {
      releaseAdmin1 = resolve;
    });

    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('raw.githubusercontent.com') || url.includes('cdn.jsdelivr.net')) {
        externalTopologyRequests.push(url);
      }
      if (url.includes('/gardenleave/countries-50m-jp10m.topo.json')) {
        sawLocalCountriesRequest = true;
      }
    });

    await page.route('**/gardenleave/admin1-50m.topo.json', async (route) => {
      sawLocalAdmin1Request = true;
      await admin1Gate;
      await route.continue();
    });

    await page.goto('/gardenleave/');

    // Wait for base country polygons to mount while Admin-1 is still held
    await expect(page.locator('.countries-layer path').first()).toBeVisible();
    expect(sawLocalCountriesRequest).toBe(true);
    expect(sawLocalAdmin1Request).toBe(true);

    // No whole-country highlight flash while Admin-1 is still loading in Subregion mode
    await expect(page.locator('.countries-layer path[fill="#183052"]')).toHaveCount(0);
    await expect(page.locator('.admin1-layer')).toHaveCount(0);

    // Release Admin-1 TopoJSON and verify US/CA/CN (95 features) + non-subdivided countries highlight together
    releaseAdmin1();

    await expect(page.locator('.admin1-layer path')).toHaveCount(95);
    await expect(page.locator('.admin1-layer path[fill="#183052"]').first()).toBeVisible();
    await expect(page.locator('.countries-layer path[fill="#183052"]').first()).toBeVisible();

    // Selecting a city opens its photo postcard, and clicking empty map background still clears selection
    await page.locator('.cities-layer g').first().click({ force: true });
    await expect(page.locator('aside[aria-label^="Photos from"]')).toBeVisible();
    await page.mouse.click(40, 400);
    await expect(page.locator('aside[aria-label^="Photos from"]')).toHaveCount(0);

    expect(externalTopologyRequests).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('encodes Done/Booked/TBD on lines, pins, landmass, and ScheduleModal while keeping MapHoverTooltip free of status pills', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.goto('/gardenleave/');
    await expect(page.locator('.cities-layer g').first()).toBeVisible();

    // Unified static bottom status legend has zero toggle buttons
    const statusLegend = page.getByTestId('status-legend');
    await expect(statusLegend).toBeVisible();
    await expect(statusLegend.locator('button')).toHaveCount(0);
    await expect(statusLegend.getByText('Done', { exact: true })).toBeVisible();
    await expect(statusLegend.getByText('Booked', { exact: true })).toBeVisible();
    await expect(statusLegend.getByText('TBD', { exact: true })).toBeVisible();

    // Map encodes Done, Booked, and TBD legs (with dashed stroke on TBD legs)
    expect(await page.locator('.transit-lines-layer g[data-leg-status="done"]').count()).toBeGreaterThan(0);
    expect(await page.locator('.transit-lines-layer g[data-leg-status="booked"]').count()).toBeGreaterThan(0);
    const tbdLeg = page.locator('.transit-lines-layer g[data-leg-status="tbd"]').first();
    await expect(tbdLeg).toBeVisible();
    const tbdDash = await tbdLeg.locator('path').last().getAttribute('stroke-dasharray');
    expect(tbdDash).toBeTruthy();

    // City pin statuses match computeJourneyStatuses dynamically across the configured itinerary
    const expectedStatuses = computeJourneyStatuses(ITINERARY, ITINERARY[0]?.source ?? 'NYC');
    for (const [cityId, expectedStatus] of Object.entries(expectedStatuses.cityStatuses)) {
      await expect(page.locator(`.cities-layer g[data-city-id="${cityId}"]`)).toHaveAttribute(
        'data-city-status',
        expectedStatus
      );
    }

    // Pulsing Now ring renders on the live active stop when today is inside the trip window
    const nowCity = page.locator('.cities-layer g[data-city-now="true"]');
    await expect(nowCity).toHaveCount(1);
    await expect(nowCity.locator('.animate-now-pulse-ring')).toHaveCount(1);

    // Booked landmass tier (#142540) renders cleanly alongside Done landmass (#183052)
    await expect(
      page
        .locator('.countries-layer path[fill="#142540"], .admin1-layer path[fill="#142540"]')
        .first()
    ).toBeVisible();

    // MapHoverTooltip intentionally omits Done/Booked/TBD status labels
    const firstDoneLegPath = page
      .locator('.transit-lines-layer g[data-leg-status="done"] path')
      .first();
    await firstDoneLegPath.dispatchEvent('mouseover', {
      bubbles: true,
      clientX: 400,
      clientY: 300,
    });
    const legTooltip = page.locator('div.pointer-events-none.absolute.z-30');
    await expect(legTooltip).toBeVisible();
    await expect(legTooltip).toContainText('Leg #');
    await expect(legTooltip).not.toContainText(/\b(Done|Booked|TBD)\b/);

    // City hover tooltip also intentionally omits Done/Booked/TBD status labels
    const vailPin = page.locator('.cities-layer g[data-city-id="Vail"] circle').first();
    await vailPin.dispatchEvent('mouseover', {
      bubbles: true,
      clientX: 400,
      clientY: 300,
    });
    await expect(legTooltip).toContainText('Vail');
    await expect(legTooltip).not.toContainText(/\b(Done|Booked|TBD)\b/);

    // Desktop Schedule modal shows inline static status key and status-styled Calendar/List items
    await page.getByRole('button', { name: 'Schedule' }).click();
    const dialog = page.getByRole('dialog', { name: 'Schedule' });
    const desktopKey = dialog.getByTestId('schedule-status-key-desktop');
    await expect(desktopKey).toBeVisible();
    await expect(desktopKey.locator('button')).toHaveCount(0);
    await expect(dialog.locator('[data-status="done"]').first()).toBeVisible();
    await expect(dialog.locator('[data-status="booked"]').first()).toBeVisible();

    await dialog.getByRole('tab', { name: 'List' }).click();
    await expect(desktopKey).toBeVisible();
    await expect(dialog.locator('[data-status="tbd"]').first()).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('RegionSelectorBar keeps Schedule tab visible without truncation or overflow on 360px mobile', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/gardenleave/');

    const scheduleBtn = page.getByRole('button', { name: 'Schedule' });
    await expect(scheduleBtn).toBeVisible();
    await expect(page.getByRole('button', { name: 'Itinerary' })).toHaveCount(0);

    const isTruncated = await scheduleBtn
      .locator('span')
      .evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(isTruncated).toBe(false);

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);
    expect(errors).toEqual([]);
  });
});
