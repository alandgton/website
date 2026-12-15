import { expect, test } from '@playwright/test';
import {
  GARDEN_LEAVE_FINALE,
  GARDEN_LEAVE_KICKOFF,
  ITINERARY,
} from '../src/sites/gardenleave/config/itinerary.config';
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

function deriveContinuousCalendarMonth() {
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

  const now = new Date();
  const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return (
    months.find((m) => m.ym === currentYm) ??
    months.find((m) => m.month === now.getMonth()) ??
    months[0]
  );
}

test.describe('Garden Leave Schedule Landing (/gardenleave) — Desktop (1280x800)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('renders SchedulePanel by default over live map, switches cleanly to Map and back, and redirects /gardenleave/schedule', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    // Extensionless /gardenleave lands directly on Schedule View
    await page.goto('/gardenleave');

    await expect(page).toHaveTitle('Alan Ton @ Garden Leave');

    const overlay = page.getByTestId('schedule-overlay');
    const header = overlay.locator('header');
    await expect(header.getByRole('link', { name: 'Main' })).toHaveAttribute('href', '/');
    await expect(header.getByRole('heading', { name: 'Alan Ton @ Garden Leave' })).toBeVisible();
    const mapBtn = header.getByRole('button', { name: 'Map' });
    await expect(mapBtn).toBeVisible();

    // Live vector map mounts behind Schedule View while Map HUD controls stay hidden
    await expect(page.locator('.countries-layer path').first()).toBeVisible();
    await expect(page.locator('button[title="Start Interactive Journey Playback"]')).toHaveCount(0);
    await expect(page.getByTestId('status-legend')).toHaveCount(0);

    const panel = page.getByTestId('schedule-panel');
    await expect(panel).toBeVisible();

    // Unified Schedule surface is non-dialog and omits Close (X) button
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Close Schedule' })).toHaveCount(0);
    await expect(panel.getByTestId('schedule-stops-count')).toHaveText(
      `${ITINERARY.length} stops`
    );

    // Pressing Escape does not dismiss Schedule View
    await page.keyboard.press('Escape');
    await expect(panel).toBeVisible();

    // Opens on Calendar view centered on the current month
    const calendarTab = panel.getByRole('tab', { name: 'Calendar' });
    const listTab = panel.getByRole('tab', { name: 'List' });
    await expect(calendarTab).toHaveAttribute('aria-selected', 'true');
    await expect(listTab).toHaveAttribute('aria-selected', 'false');

    const desktopKey = panel.getByTestId('schedule-status-key-desktop');
    await expect(desktopKey).toBeVisible();
    await expect(desktopKey.getByText('Done', { exact: true })).toBeVisible();
    await expect(desktopKey.getByText('Booked', { exact: true })).toBeVisible();
    await expect(desktopKey.getByText('TBD', { exact: true })).toBeVisible();

    const expectedMonth = deriveContinuousCalendarMonth();
    await expect(panel.getByText(expectedMonth.name, { exact: true })).toBeVisible();

    // Scroll Calendar view to top to reveal August, kickoff boundary & opening Sat 8/15 - Thu 8/20 NYC stay
    const calScroll = panel.getByTestId('schedule-calendar-scroll');
    await calScroll.evaluate((el) => {
      el.scrollTop = 0;
    });
    await expect(panel.getByText('August', { exact: true })).toBeVisible();
    await expect(panel.getByTestId('schedule-pre-leave-boundary')).toBeVisible();
    const calKickoff = panel.getByTestId('schedule-kickoff-calendar');
    await expect(calKickoff).toBeVisible();
    await expect(calKickoff).toHaveText(GARDEN_LEAVE_KICKOFF.label);
    await expect(
      panel.locator('[title="New York City (Done): Sat 8/15 – Thu 8/20"]').first()
    ).toBeVisible();

    // Scroll Calendar view to bottom to reveal continuous Thu 1/28 - Mon 4/19 NYC stay & April finale
    await calScroll.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect(panel.getByText('April', { exact: true })).toBeVisible();
    await expect(panel.getByTestId('schedule-post-leave-boundary')).toBeVisible();
    await expect(
      panel.locator('[title="New York City (TBD): Thu 1/28 – Mon 4/19"]').last()
    ).toBeVisible();
    const calFinale = panel.getByTestId('schedule-finale-calendar');
    await expect(calFinale).toBeVisible();
    await expect(calFinale).toHaveText(GARDEN_LEAVE_FINALE.label);

    // Switch to List view and verify centered current stop row, status glyphs, kickoff, home-base stays & finale
    await listTab.click();
    await expect(listTab).toHaveAttribute('aria-selected', 'true');
    await expect(panel.locator('[aria-current="date"]')).toBeVisible();
    await expect(panel.locator('[data-status="done"]').first()).toBeVisible();
    await expect(panel.locator('[data-status="booked"]').first()).toBeVisible();
    await expect(panel.locator('[data-status="tbd"]').first()).toBeVisible();

    const listScroll = panel.getByTestId('schedule-list-scroll');
    await listScroll.evaluate((el) => {
      el.scrollTop = 0;
    });
    const listKickoff = panel.getByTestId('schedule-kickoff-list');
    await expect(listKickoff).toBeVisible();
    await expect(listKickoff).toContainText(GARDEN_LEAVE_KICKOFF.label);
    await expect(listKickoff).toContainText('Fri 8/14');
    const openingNycListRow = listScroll
      .locator('[data-status]')
      .filter({ hasText: 'Sat 8/15 – Thu 8/20' });
    await expect(openingNycListRow).toBeVisible();
    await expect(openingNycListRow).toContainText('New York City');

    await listScroll.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    const trailingNycListRow = listScroll
      .locator('[data-status]')
      .filter({ hasText: 'Thu 1/28 – Mon 4/19' });
    await expect(trailingNycListRow).toBeVisible();
    await expect(trailingNycListRow).toContainText('New York City');
    await expect(
      listScroll.locator('[data-status]').filter({ hasText: 'Thu 1/28 – Sun 1/31' })
    ).toHaveCount(0);
    const listFinale = panel.getByTestId('schedule-finale-list');
    await expect(listFinale).toBeVisible();
    await expect(listFinale).toContainText(GARDEN_LEAVE_FINALE.label);
    await expect(listFinale).toContainText('Mon 4/19');

    // Clicking Map button transitions cleanly to Map View and pushes history
    await mapBtn.click();
    await expect(overlay).toHaveCount(0);
    await expect(page).toHaveURL(/\/gardenleave\/?\?view=map$/);
    await expect(page.locator('button[title="Start Interactive Journey Playback"]')).toBeVisible();
    await expect(page.getByTestId('status-legend')).toBeVisible();

    // Browser Back returns to Schedule View
    await page.goBack();
    await expect(panel).toBeVisible();
    await expect(page).toHaveURL(/\/gardenleave\/?\?view=list$/);

    // Clicking dimmed map backdrop outside SchedulePanel also opens Map View
    await page.mouse.click(24, 400);
    await expect(overlay).toHaveCount(0);
    await expect(page.locator('button[title="Start Interactive Journey Playback"]')).toBeVisible();

    // Clicking Schedule in RegionSelectorBar returns cleanly to Schedule View
    await page.getByRole('button', { name: 'Schedule' }).click();
    await expect(panel).toBeVisible();
    await expect(page.locator('button[title="Start Interactive Journey Playback"]')).toHaveCount(0);

    // Deep links (?view=list and ?view=map) resolve directly
    await page.goto('/gardenleave/?view=list');
    await expect(page.getByTestId('schedule-panel').getByRole('tab', { name: 'List' })).toHaveAttribute(
      'aria-selected',
      'true'
    );

    await page.goto('/gardenleave/?view=map');
    await expect(page.getByTestId('schedule-overlay')).toHaveCount(0);
    await expect(page.locator('button[title="Start Interactive Journey Playback"]')).toBeVisible();

    // Legacy /gardenleave/schedule URLs 301-redirect to /gardenleave/ (preserving ?view=list)
    await page.goto('/gardenleave/schedule');
    await expect(page).toHaveURL(/\/gardenleave\/$/);
    await expect(page.getByTestId('schedule-panel').getByRole('tab', { name: 'Calendar' })).toHaveAttribute(
      'aria-selected',
      'true'
    );

    await page.goto('/gardenleave/schedule?view=list');
    await expect(page).toHaveURL(/\/gardenleave\/\?view=list$/);
    await expect(page.getByTestId('schedule-panel').getByRole('tab', { name: 'List' })).toHaveAttribute(
      'aria-selected',
      'true'
    );

    await page.goto('/gardenleave/schedule/?view=list');
    await expect(page).toHaveURL(/\/gardenleave\/\?view=list$/);
    await expect(page.getByTestId('schedule-panel').getByRole('tab', { name: 'List' })).toHaveAttribute(
      'aria-selected',
      'true'
    );

    expect(errors).toEqual([]);
  });
});

test.describe('Garden Leave Schedule Landing (/gardenleave) — Mobile (390x844 & 360x740, touch)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('fits narrow 360px and 390px mobile viewports cleanly without header truncation or horizontal overflow', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/gardenleave');

    const overlay = page.getByTestId('schedule-overlay');
    const header = overlay.locator('header');
    const mainLink = header.getByRole('link', { name: 'Main' });
    const heading = header.getByRole('heading', { name: 'Alan Ton @ Garden Leave' });
    const mapBtn = header.getByRole('button', { name: 'Map' });

    const [mainBox, titleBox, mapBox] = await Promise.all([
      mainLink.boundingBox(),
      heading.boundingBox(),
      mapBtn.boundingBox(),
    ]);
    expect(mainBox && titleBox && mapBox).toBeTruthy();
    if (mainBox && titleBox && mapBox) {
      expect(Math.abs(mainBox.y + mainBox.height / 2 - (titleBox.y + titleBox.height / 2))).toBeLessThan(6);
      expect(Math.abs(titleBox.y + titleBox.height / 2 - (mapBox.y + mapBox.height / 2))).toBeLessThan(6);
      expect(mainBox.x + mainBox.width).toBeLessThan(titleBox.x);
      expect(titleBox.x + titleBox.width).toBeLessThan(mapBox.x);
    }

    const titleTruncated = await heading.locator('span').evaluate(
      (el) => el.scrollWidth > el.clientWidth + 1
    );
    expect(titleTruncated).toBe(false);

    const panel = page.getByTestId('schedule-panel');
    const mobileKey = panel.getByTestId('schedule-status-key-mobile');
    await expect(mobileKey).toBeVisible();
    await expect(panel.getByTestId('schedule-stops-count')).toBeVisible();

    // Scroll Calendar to top and bottom on 360px mobile and verify kickoff & finale pills fit without truncation
    const calScroll = panel.getByTestId('schedule-calendar-scroll');
    await calScroll.evaluate((el) => {
      el.scrollTop = 0;
    });
    const calKickoffText = panel.getByTestId('schedule-kickoff-calendar').locator('span').last();
    await expect(calKickoffText).toBeVisible();
    const calKickoffTruncated = await calKickoffText.evaluate(
      (el) => el.scrollWidth > el.clientWidth + 1
    );
    expect(calKickoffTruncated).toBe(false);

    await calScroll.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    const calFinaleText = panel.getByTestId('schedule-finale-calendar').locator('span').last();
    await expect(calFinaleText).toBeVisible();
    const calFinaleTruncated = await calFinaleText.evaluate(
      (el) => el.scrollWidth > el.clientWidth + 1
    );
    expect(calFinaleTruncated).toBe(false);

    await panel.getByRole('tab', { name: 'List' }).tap();
    await expect(panel.getByRole('tab', { name: 'List' })).toHaveAttribute('aria-selected', 'true');
    await expect(mobileKey).toBeVisible();

    const listScroll = panel.getByTestId('schedule-list-scroll');
    await listScroll.evaluate((el) => {
      el.scrollTop = 0;
    });
    const listKickoff = panel.getByTestId('schedule-kickoff-list');
    await expect(listKickoff).toBeVisible();
    const listKickoffTruncated = await listKickoff
      .locator('span.truncate')
      .evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(listKickoffTruncated).toBe(false);

    await listScroll.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    const trailingNycListRow = listScroll
      .locator('[data-status]')
      .filter({ hasText: 'Thu 1/28 – Mon 4/19' });
    await expect(trailingNycListRow).toBeVisible();
    const trailingNycTruncated = await trailingNycListRow
      .locator('span.truncate')
      .evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(trailingNycTruncated).toBe(false);

    const listFinale = panel.getByTestId('schedule-finale-list');
    await expect(listFinale).toBeVisible();
    const listFinaleTruncated = await listFinale
      .locator('span.truncate')
      .evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(listFinaleTruncated).toBe(false);

    const hasOverflow360 = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow360).toBe(false);

    // Tapping Map transitions cleanly to Map View on narrow mobile and Schedule returns
    await mapBtn.tap();
    await expect(overlay).toHaveCount(0);
    await expect(page.locator('button[title="Start Interactive Journey Playback"]')).toBeVisible();
    await page.getByRole('button', { name: 'Schedule' }).tap();
    await expect(panel).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow390 = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow390).toBe(false);

    expect(errors).toEqual([]);
  });
});
