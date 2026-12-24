import { expect, type Page, test } from '@playwright/test';
import {
  GARDEN_LEAVE_FINALE,
  GARDEN_LEAVE_KICKOFF,
  ITINERARY,
} from '../src/sites/gardenleave/config/itinerary.config';
import { computeJourneyStatuses } from '../src/sites/gardenleave/utils/legStatus';
import {
  deriveCurrentTripMonth,
  deriveRepresentativeTripDateIso,
  expectNoHorizontalOverflow,
  expectNotTruncated,
  findStatusLegIndices,
  trackRuntimeErrors,
} from './helpers';

async function assertPlaybackPinsInSafeZone(page: Page, legIndex: number): Promise<void> {
  const leg = ITINERARY[legIndex];
  const scrubber = page.locator('input[type="range"]');
  await scrubber.fill(String(legIndex));

  const header = page.locator('header').first();
  const footer = page.locator('footer').first();
  const postcard = page.locator('aside[aria-label^="Photos from"]');
  const sourcePin = page.locator(`.cities-layer g[data-city-id="${leg.source}"]`).first();
  const destPin = page.locator(`.cities-layer g[data-city-id="${leg.dest}"]`).first();

  await expect(sourcePin).toBeVisible();
  await expect(destPin).toBeVisible();

  await expect
    .poll(
      async () => {
        const [hBox, fBox, pBox, sBox, dBox] = await Promise.all([
          header.boundingBox(),
          footer.boundingBox(),
          postcard.isVisible().then((v) => (v ? postcard.boundingBox() : null)),
          sourcePin.boundingBox(),
          destPin.boundingBox(),
        ]);
        if (!hBox || !fBox || !sBox || !dBox) return false;
        const safeTop = hBox.y + hBox.height;
        const safeBottom = fBox.y;
        const safeLeft = pBox && pBox.width > 0 ? pBox.x + pBox.width : 0;
        const vp = page.viewportSize()!;

        const pinCenterInSafe = (b: { x: number; y: number; width: number; height: number }) => {
          const cx = b.x + b.width / 2;
          const cy = b.y + b.height / 2;
          return cx >= safeLeft && cx <= vp.width && cy >= safeTop && cy <= safeBottom;
        };

        return pinCenterInSafe(sBox) && pinCenterInSafe(dBox);
      },
      { timeout: 3500, intervals: [150, 250, 400] }
    )
    .toBe(true);
}

test.describe('Garden Leave Travel Map — Mobile (390x844, touch)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('expanding and compacting photo during Journey Playback does not pause playback', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.goto('/gardenleave/');
    await page.getByRole('button', { name: 'Map', exact: true }).tap();

    const playJourneyBtn = page.locator('button[title="Start Interactive Journey Playback"]');
    await expect(playJourneyBtn).toBeVisible();
    await expect(page.getByRole('button', { name: 'Schedule' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Itinerary' })).toHaveCount(0);

    await playJourneyBtn.tap();
    const pauseBtn = page.locator('button[title="Pause Journey"]');
    await expect(pauseBtn).toBeVisible();
    await page.getByRole('button', { name: '2x', exact: true }).tap();

    const expandBtn = page.locator('button[aria-label="Expand photo"]');
    await expect(expandBtn).toBeVisible();
    await expandBtn.tap();

    const compactBtn = page.getByRole('button', { name: 'Compact' });
    await expect(compactBtn).toBeVisible();

    const scrubber = page.locator('input[type="range"]');
    const indexAtExpand = Number(await scrubber.inputValue());

    await expect
      .poll(async () => Number(await scrubber.inputValue()), { timeout: 3500 })
      .toBeGreaterThan(indexAtExpand);
    await expect(pauseBtn).toBeVisible();

    const indexWhileExpanded = Number(await scrubber.inputValue());
    await compactBtn.tap();
    await expect(expandBtn).toBeVisible();

    await expect
      .poll(async () => Number(await scrubber.inputValue()), { timeout: 3000 })
      .toBeGreaterThan(indexWhileExpanded);
    await expect(pauseBtn).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('keeps both source and destination pins unobstructed during Journey Playback on mobile', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto('/gardenleave/?view=map');

    await page.locator('button[title="Start Interactive Journey Playback"]').tap();
    await assertPlaybackPinsInSafeZone(page, 0);
    await assertPlaybackPinsInSafeZone(page, Math.min(2, ITINERARY.length - 1));

    expect(errors).toEqual([]);
  });

  test('Schedule landing keeps stops badge pinned to top-right across Calendar and List views and transitions cleanly to Map and back', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.goto('/gardenleave/');

    await expect(page.getByRole('dialog')).toHaveCount(0);

    const panel = page.getByTestId('schedule-panel');
    await expect(panel).toBeVisible();

    const stopsBadge = panel.getByTestId('schedule-stops-count');
    const revealMapBtn = panel.getByRole('button', { name: 'Reveal map' });
    await expect(revealMapBtn).toBeVisible();
    const tablistEl = panel.getByRole('tablist', { name: 'Schedule View' });

    const cardCal = await panel.boundingBox();
    const badgeCal = await stopsBadge.boundingBox();
    const closeCal = await revealMapBtn.boundingBox();
    const tablistCal = await tablistEl.boundingBox();
    expect(cardCal && badgeCal && closeCal && tablistCal).toBeTruthy();

    expect(
      Math.abs(badgeCal!.y + badgeCal!.height / 2 - (tablistCal!.y + tablistCal!.height / 2))
    ).toBeLessThan(8);
    expect(closeCal!.x + closeCal!.width).toBeGreaterThan(cardCal!.x + cardCal!.width - 28);
    expect(badgeCal!.x + badgeCal!.width).toBeLessThanOrEqual(closeCal!.x);

    const relXCal = Math.round(badgeCal!.x - cardCal!.x);
    const relYCal = Math.round(badgeCal!.y - cardCal!.y);

    await panel.getByRole('tab', { name: 'List' }).tap();
    const cardList = await panel.boundingBox();
    const badgeList = await stopsBadge.boundingBox();
    const closeList = await revealMapBtn.boundingBox();
    expect(cardList && badgeList && closeList).toBeTruthy();
    expect(Math.round(badgeList!.x - cardList!.x)).toBe(relXCal);
    expect(Math.round(badgeList!.y - cardList!.y)).toBe(relYCal);
    expect(Math.round(closeList!.x - cardList!.x)).toBe(Math.round(closeCal!.x - cardCal!.x));

    await page.getByRole('button', { name: 'Map', exact: true }).tap();
    await expect(page.getByTestId('schedule-overlay')).toHaveCount(0);
    await expect(page.locator('button[title="Start Interactive Journey Playback"]')).toBeVisible();

    await page.getByRole('button', { name: 'Schedule' }).tap();
    await expect(panel).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('renders static Done/Booked/TBD unified bottom legend, mobile Schedule status key, and playback status pill without toggles', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    const pinnedIso = deriveRepresentativeTripDateIso();
    await page.clock.install({ time: new Date(`${pinnedIso}T12:00:00Z`) });

    const { doneIndex, bookedIndex, tbdIndex } = findStatusLegIndices(pinnedIso);
    expect(doneIndex).toBeGreaterThanOrEqual(0);
    expect(bookedIndex).toBeGreaterThanOrEqual(0);
    expect(tbdIndex).toBeGreaterThanOrEqual(0);

    await page.goto('/gardenleave/');

    const panel = page.getByTestId('schedule-panel');
    const mobileKey = panel.getByTestId('schedule-status-key-mobile');
    await expect(mobileKey).toBeVisible();
    await expect(mobileKey.locator('button')).toHaveCount(0);
    await expect(mobileKey.getByText('Done', { exact: true })).toBeVisible();
    await expect(mobileKey.getByText('Booked', { exact: true })).toBeVisible();
    await expect(mobileKey.getByText('TBD', { exact: true })).toBeVisible();

    await panel.getByRole('tab', { name: 'List' }).tap();
    await expect(mobileKey).toBeVisible();
    await expect(panel.locator('[data-status="tbd"]').first()).toBeVisible();

    await page.getByRole('button', { name: 'Map', exact: true }).tap();

    const statusLegend = page.getByTestId('status-legend');
    await expect(statusLegend).toBeVisible();
    await expect(statusLegend.getByText('Done', { exact: true })).toBeVisible();
    await expect(statusLegend.getByText('Booked', { exact: true })).toBeVisible();
    await expect(statusLegend.getByText('TBD', { exact: true })).toBeVisible();
    await expect(statusLegend.locator('button')).toHaveCount(0);

    const legendBox = await statusLegend.boundingBox();
    expect(legendBox).not.toBeNull();
    expect(legendBox!.x).toBeGreaterThanOrEqual(0);
    expect(legendBox!.x + legendBox!.width).toBeLessThanOrEqual(390);

    const totalLegsBefore = await page.locator('.transit-lines-layer > g').count();
    await statusLegend.getByText('Done', { exact: true }).tap();
    await statusLegend.getByText('TBD', { exact: true }).tap();
    expect(await page.locator('.transit-lines-layer > g').count()).toBe(totalLegsBefore);

    await page.locator('button[title="Start Interactive Journey Playback"]').tap();
    const statusPill = page.getByTestId('playback-leg-status');
    const scrubber = page.locator('input[type="range"]');

    await scrubber.fill(String(doneIndex));
    await expect(statusPill).toHaveText('Done');

    await scrubber.fill(String(bookedIndex));
    await expect(statusPill).toHaveText('Booked');

    await scrubber.fill(String(tbdIndex));
    await expect(statusPill).toHaveText('TBD');

    expect(errors).toEqual([]);
  });

  test('RegionSelectorBar keeps Schedule tab visible without truncation or overflow on 360px mobile', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/gardenleave/');
    await page.getByRole('button', { name: 'Map', exact: true }).tap();

    const scheduleBtn = page.getByRole('button', { name: 'Schedule' });
    await expect(scheduleBtn).toBeVisible();
    await expect(page.getByRole('button', { name: 'Itinerary' })).toHaveCount(0);

    await expectNotTruncated(scheduleBtn.locator('span'));
    await expectNoHorizontalOverflow(page);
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
    await page.getByRole('button', { name: 'Map', exact: true }).click();

    const playJourneyBtn = page.locator('button[title="Start Interactive Journey Playback"]');
    await expect(playJourneyBtn).toBeVisible();
    await expect(page.getByRole('button', { name: 'Schedule' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Itinerary' })).toHaveCount(0);

    await playJourneyBtn.click();
    await expect(page.locator('button[title="Pause Journey"]')).toBeVisible();
    await page.getByRole('button', { name: '2x', exact: true }).click();

    const postcard = page.locator('aside[aria-label^="Photos from"]');
    await expect(postcard).toBeVisible();

    await postcard.hover();
    const holdBadge = postcard.locator('span[title="Playback paused while inspecting photo"]');
    await expect(holdBadge).toBeVisible();

    const scrubber = page.locator('input[type="range"]');
    const indexBeforeUnhover = Number(await scrubber.inputValue());

    await page.mouse.move(640, 300);
    await expect(holdBadge).toHaveCount(0);

    await expect
      .poll(async () => Number(await scrubber.inputValue()), { timeout: 3500 })
      .toBeGreaterThan(indexBeforeUnhover);
    expect(errors).toEqual([]);
  });

  test('keeps both source and destination pins unobstructed during Journey Playback on desktop', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto('/gardenleave/?view=map');

    await page.locator('button[title="Start Interactive Journey Playback"]').click();
    await assertPlaybackPinsInSafeZone(page, 0);
    await assertPlaybackPinsInSafeZone(page, Math.min(2, ITINERARY.length - 1));

    expect(errors).toEqual([]);
  });

  test('Schedule landing opens on current month Calendar, switches to List with Weekday M/D dates, stays read-only, and switches cleanly to Map and back', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    const pinnedIso = deriveRepresentativeTripDateIso();
    await page.clock.install({ time: new Date(`${pinnedIso}T12:00:00Z`) });

    await page.goto('/gardenleave/');

    await expect(page.getByRole('dialog')).toHaveCount(0);
    const panel = page.getByTestId('schedule-panel');
    await expect(panel).toBeVisible();

    const calendarTab = panel.getByRole('tab', { name: 'Calendar' });
    const listTab = panel.getByRole('tab', { name: 'List' });
    await expect(calendarTab).toHaveAttribute('aria-selected', 'true');
    await expect(listTab).toHaveAttribute('aria-selected', 'false');

    const expectedMonth = deriveCurrentTripMonth(pinnedIso);
    await expect(panel.getByText(expectedMonth.name, { exact: true })).toBeVisible();
    await expect(
      panel.getByText(`${expectedMonth.name} ${expectedMonth.ym.slice(0, 4)}`)
    ).toHaveCount(0);
    await expect(panel.getByRole('button', { name: /Previous month|Next month/i })).toHaveCount(0);

    const calScroll = panel.getByTestId('schedule-calendar-scroll');
    await calScroll.evaluate((el) => {
      el.scrollTop = 0;
    });
    await expect(panel.getByText('August', { exact: true })).toBeVisible();
    await expect(panel.getByTestId('schedule-kickoff-calendar')).toHaveText(
      GARDEN_LEAVE_KICKOFF.label
    );

    await calScroll.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect(panel.getByText('April', { exact: true })).toBeVisible();
    await expect(panel.getByTestId('schedule-finale-calendar')).toHaveText(
      GARDEN_LEAVE_FINALE.label
    );

    await listTab.click();
    await expect(listTab).toHaveAttribute('aria-selected', 'true');
    const currentRow = panel.locator('[aria-current="date"]');
    await expect(currentRow).toBeVisible();

    await currentRow.click();
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeVisible();

    await page.getByRole('button', { name: 'Map', exact: true }).click();
    await expect(page.getByTestId('schedule-overlay')).toHaveCount(0);
    const playJourneyBtn = page.locator('button[title="Start Interactive Journey Playback"]');
    await expect(playJourneyBtn).toBeVisible();
    await playJourneyBtn.click();
    await expect(page.locator('button[title="Pause Journey"]')).toBeVisible();

    await page.getByRole('button', { name: 'Schedule' }).click();
    await expect(panel).toBeVisible();
    await expect(page.locator('button[title="Pause Journey"]')).toHaveCount(0);

    await page.getByRole('button', { name: 'Map', exact: true }).click();
    await expect(playJourneyBtn).toBeVisible();
    await expect(page.locator('button[title="Pause Journey"]')).toHaveCount(0);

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

    await expect(page.locator('.countries-layer path').first()).toBeVisible();
    expect(sawLocalCountriesRequest).toBe(true);
    expect(sawLocalAdmin1Request).toBe(true);

    await expect(page.locator('.countries-layer path[fill="#183052"]')).toHaveCount(0);
    await expect(page.locator('.admin1-layer')).toHaveCount(0);

    releaseAdmin1();

    await expect(page.locator('.admin1-layer path')).toHaveCount(95);
    await expect(page.locator('.admin1-layer path[fill="#183052"]').first()).toBeVisible();
    await expect(page.locator('.countries-layer path[fill="#183052"]').first()).toBeVisible();

    await page.getByRole('button', { name: 'Map', exact: true }).click();

    await page.locator('.cities-layer g').first().click({ force: true });
    await expect(page.locator('aside[aria-label^="Photos from"]')).toBeVisible();
    await page.mouse.click(40, 400);
    await expect(page.locator('aside[aria-label^="Photos from"]')).toHaveCount(0);

    expect(externalTopologyRequests).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('encodes Done/Booked/TBD on lines, pins, landmass, and SchedulePanel while keeping MapHoverTooltip clamped and status-free', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    const pinnedIso = deriveRepresentativeTripDateIso();
    await page.clock.install({ time: new Date(`${pinnedIso}T12:00:00Z`) });

    await page.goto('/gardenleave/');

    const panel = page.getByTestId('schedule-panel');
    const desktopKey = panel.getByTestId('schedule-status-key-desktop');
    await expect(desktopKey).toBeVisible();
    await expect(desktopKey.locator('button')).toHaveCount(0);
    await expect(panel.locator('[data-status="done"]').first()).toBeVisible();
    await expect(panel.locator('[data-status="booked"]').first()).toBeVisible();

    await panel.getByRole('tab', { name: 'List' }).click();
    await expect(desktopKey).toBeVisible();
    await expect(panel.locator('[data-status="tbd"]').first()).toBeVisible();

    await page.getByRole('button', { name: 'Map', exact: true }).click();
    await expect(page.locator('.cities-layer g').first()).toBeVisible();

    const statusLegend = page.getByTestId('status-legend');
    await expect(statusLegend).toBeVisible();
    await expect(statusLegend.locator('button')).toHaveCount(0);
    await expect(statusLegend.getByText('Done', { exact: true })).toBeVisible();
    await expect(statusLegend.getByText('Booked', { exact: true })).toBeVisible();
    await expect(statusLegend.getByText('TBD', { exact: true })).toBeVisible();

    expect(
      await page.locator('.transit-lines-layer g[data-leg-status="done"]').count()
    ).toBeGreaterThan(0);
    expect(
      await page.locator('.transit-lines-layer g[data-leg-status="booked"]').count()
    ).toBeGreaterThan(0);
    const tbdLeg = page.locator('.transit-lines-layer g[data-leg-status="tbd"]').first();
    await expect(tbdLeg).toBeVisible();
    const tbdDash = await tbdLeg.locator('path').last().getAttribute('stroke-dasharray');
    expect(tbdDash).toBeTruthy();

    const expectedStatuses = computeJourneyStatuses(
      ITINERARY,
      ITINERARY[0]?.source ?? 'NYC',
      pinnedIso,
      {
        kickoffDate: GARDEN_LEAVE_KICKOFF.date,
        finaleDate: GARDEN_LEAVE_FINALE.date,
      }
    );
    for (const [cityId, expectedStatus] of Object.entries(expectedStatuses.cityStatuses)) {
      await expect(page.locator(`.cities-layer g[data-city-id="${cityId}"]`)).toHaveAttribute(
        'data-city-status',
        expectedStatus
      );
    }

    const nowCity = page.locator('.cities-layer g[data-city-now="true"]');
    await expect(nowCity).toHaveCount(1);
    await expect(nowCity.locator('.animate-now-pulse-ring')).toHaveCount(1);

    await expect(
      page
        .locator('.countries-layer path[fill="#142540"], .admin1-layer path[fill="#142540"]')
        .first()
    ).toBeVisible();

    // MapHoverTooltip omits Done/Booked/TBD status labels and clamps within map container edges
    const firstDoneLegPath = page
      .locator('.transit-lines-layer g[data-leg-status="done"] path')
      .first();
    await firstDoneLegPath.dispatchEvent('mouseover', {
      bubbles: true,
      clientX: 400,
      clientY: 300,
    });
    const tooltip = page.getByTestId('map-hover-tooltip');
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText('Leg #');
    await expect(tooltip).not.toContainText(/\b(Done|Booked|TBD)\b/);

    const sampleCityId = ITINERARY[ITINERARY.length - 1].dest;
    const samplePin = page.locator(`.cities-layer g[data-city-id="${sampleCityId}"] circle`).first();
    await samplePin.dispatchEvent('mouseover', {
      bubbles: true,
      clientX: 1270,
      clientY: 790,
    });
    await expect(tooltip).toBeVisible();
    await expect(tooltip).not.toContainText(/\b(Done|Booked|TBD)\b/);

    const mapBox = await page.locator('main').boundingBox();
    const tooltipBox = await tooltip.boundingBox();
    expect(mapBox && tooltipBox).toBeTruthy();
    expect(tooltipBox!.x).toBeGreaterThanOrEqual(mapBox!.x);
    expect(tooltipBox!.y).toBeGreaterThanOrEqual(mapBox!.y);
    expect(tooltipBox!.x + tooltipBox!.width).toBeLessThanOrEqual(mapBox!.x + mapBox!.width);
    expect(tooltipBox!.y + tooltipBox!.height).toBeLessThanOrEqual(mapBox!.y + mapBox!.height);

    expect(errors).toEqual([]);
  });
});
