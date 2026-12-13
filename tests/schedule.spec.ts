import { expect, test } from '@playwright/test';
import { ITINERARY } from '../src/sites/gardenleave/config/itinerary.config';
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

function deriveExpectedCurrentMonth() {
  const seen = new Set<string>();
  const months: Array<{ ym: string; month: number; name: string }> = [];
  for (const leg of ITINERARY) {
    const ym = leg.startDate.slice(0, 7);
    if (seen.has(ym)) continue;
    seen.add(ym);
    const month = Number(ym.slice(5, 7)) - 1;
    months.push({ ym, month, name: MONTH_NAMES[month] });
  }
  const now = new Date();
  const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return (
    months.find((m) => m.ym === currentYm) ??
    months.find((m) => m.month === now.getMonth()) ??
    months[0]
  );
}

test.describe('Garden Leave Standalone Schedule (/gardenleave/schedule) — Desktop (1280x800)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('renders modal-style ItineraryPanel at /gardenleave/schedule without loading map topology or Close button', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    const topologyRequests: string[] = [];

    page.on('request', (req) => {
      if (req.url().includes('.topo.json')) {
        topologyRequests.push(req.url());
      }
    });

    // Exact shareable URL without trailing slash
    await page.goto('/gardenleave/schedule');

    await expect(page).toHaveTitle('Alan Ton @ Garden Leave — Schedule');

    const header = page.locator('header');
    await expect(header.getByRole('link', { name: 'Main' })).toHaveAttribute('href', '/');
    await expect(header.getByRole('heading', { name: 'Alan Ton @ Garden Leave' })).toBeVisible();
    await expect(header.getByRole('link', { name: 'Map' })).toHaveAttribute(
      'href',
      '/gardenleave/'
    );

    const panel = page.getByTestId('itinerary-panel');
    await expect(panel).toBeVisible();

    // Standalone schedule is not a dismissible dialog and omits Close (X) button
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Close Itinerary' })).toHaveCount(0);
    await expect(panel.getByTestId('itinerary-stops-count')).toHaveText(
      `${ITINERARY.length} stops`
    );

    // Pressing Escape does not dismiss the standalone schedule panel
    await page.keyboard.press('Escape');
    await expect(panel).toBeVisible();

    // Opens on Calendar view centered on the current month
    const calendarTab = panel.getByRole('tab', { name: 'Calendar' });
    const listTab = panel.getByRole('tab', { name: 'List' });
    await expect(calendarTab).toHaveAttribute('aria-selected', 'true');
    await expect(listTab).toHaveAttribute('aria-selected', 'false');

    const desktopKey = panel.getByTestId('itinerary-status-key-desktop');
    await expect(desktopKey).toBeVisible();
    await expect(desktopKey.getByText('Done', { exact: true })).toBeVisible();
    await expect(desktopKey.getByText('Booked', { exact: true })).toBeVisible();
    await expect(desktopKey.getByText('TBD', { exact: true })).toBeVisible();

    const expectedMonth = deriveExpectedCurrentMonth();
    await expect(panel.getByText(expectedMonth.name, { exact: true })).toBeVisible();

    // Scroll Calendar view to top to reveal August
    const calScroll = panel.getByTestId('itinerary-calendar-scroll');
    await calScroll.evaluate((el) => {
      el.scrollTop = 0;
    });
    await expect(panel.getByText('August', { exact: true })).toBeVisible();

    // Switch to List view and verify centered current stop row + status glyphs
    await listTab.click();
    await expect(listTab).toHaveAttribute('aria-selected', 'true');
    await expect(panel.locator('[aria-current="date"]')).toBeVisible();
    await expect(panel.getByText(expectedMonth.name, { exact: true })).toBeVisible();
    await expect(panel.locator('[data-status="done"]').first()).toBeVisible();
    await expect(panel.locator('[data-status="booked"]').first()).toBeVisible();
    await expect(panel.locator('[data-status="tbd"]').first()).toBeVisible();

    // Trailing slash URL and ?view=list query parameter also resolve cleanly
    await page.goto('/gardenleave/schedule/?view=list');
    await expect(page.getByTestId('itinerary-panel').getByRole('tab', { name: 'List' })).toHaveAttribute(
      'aria-selected',
      'true'
    );

    expect(topologyRequests).toEqual([]);
    expect(errors).toEqual([]);
  });
});

test.describe('Garden Leave Standalone Schedule (/gardenleave/schedule) — Mobile (390x844 & 360x740, touch)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('fits narrow 360px and 390px mobile viewports cleanly without header truncation or horizontal overflow', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/gardenleave/schedule');

    const header = page.locator('header');
    const mainLink = header.getByRole('link', { name: 'Main' });
    const heading = header.getByRole('heading', { name: 'Alan Ton @ Garden Leave' });
    const mapLink = header.getByRole('link', { name: 'Map' });

    const [mainBox, titleBox, mapBox] = await Promise.all([
      mainLink.boundingBox(),
      heading.boundingBox(),
      mapLink.boundingBox(),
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

    const panel = page.getByTestId('itinerary-panel');
    const mobileKey = panel.getByTestId('itinerary-status-key-mobile');
    await expect(mobileKey).toBeVisible();
    await expect(panel.getByTestId('itinerary-stops-count')).toBeVisible();

    await panel.getByRole('tab', { name: 'List' }).tap();
    await expect(panel.getByRole('tab', { name: 'List' })).toHaveAttribute('aria-selected', 'true');
    await expect(mobileKey).toBeVisible();

    const hasOverflow360 = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow360).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow390 = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow390).toBe(false);

    expect(errors).toEqual([]);
  });
});
