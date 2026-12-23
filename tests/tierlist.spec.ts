import { expect, test } from '@playwright/test';
import { resolveGardenLeaveTiers } from '../src/sites/gardenleave/tierlist/utils/resolveTravelTiers';
import { trackRuntimeErrors } from './helpers';

test.describe('Garden Leave Tier List (/gardenleave/tierlist) — Desktop (1280x800)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('links cleanly from /gardenleave/ header, defaults to Tier Board, switches tabs/views, and previews curves', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    const expectedPools = resolveGardenLeaveTiers();

    // /gardenleave/ Schedule & Map headers expose the Tiers link
    await page.goto('/gardenleave/');
    const scheduleTiersLink = page
      .getByTestId('schedule-overlay')
      .locator('header')
      .getByRole('link', { name: 'Tiers' });
    await expect(scheduleTiersLink).toBeVisible();
    await expect(scheduleTiersLink).toHaveAttribute('href', '/gardenleave/tierlist/');

    await page.getByRole('button', { name: 'Map' }).click();
    const mapTiersLink = page.locator('header').getByRole('link', { name: 'Tiers' });
    await expect(mapTiersLink).toBeVisible();
    await expect(mapTiersLink).toHaveAttribute('href', '/gardenleave/tierlist/');

    // Navigate via clean extensionless /gardenleave/tierlist
    await page.goto('/gardenleave/tierlist');
    await expect(page).toHaveTitle('Alan Ton @ Garden Leave · Tier List');

    // Defaults to Cities tab + Tier Board view
    await expect(page.getByRole('tab', { name: /Cities/ })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await expect(page.getByTestId('tier-board')).toBeVisible();
    await expect(page.getByTestId('tier-board-card')).toHaveCount(
      expectedPools.cities.rankedItems.length
    );

    // Cities Tier Board pills omit #rank numbering and nights spent
    const firstCityCard = page.getByTestId('tier-board-card').first();
    await expect(firstCityCard).not.toContainText(/#\d+/);
    await expect(firstCityCard).not.toContainText(/\b\d+n\b|\bnight/i);

    // Upcoming bench dynamically matches future Booked/TBD cities
    if (expectedPools.cities.upcomingItems.length > 0) {
      await expect(page.getByTestId('upcoming-bench')).toBeVisible();
      await expect(page.getByTestId('upcoming-bench-item')).toHaveCount(
        expectedPools.cities.upcomingItems.length
      );
    }

    // Clicking a board card opens details modal and Escape closes it
    await page.getByTestId('tier-board-card').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Toggle to Ranked List view
    await page.getByRole('button', { name: 'Ranked List' }).click();
    await expect(page.getByTestId('showcase-ranked-list')).toBeVisible();
    await expect(page.getByTestId('showcase-list-row')).toHaveCount(
      expectedPools.cities.rankedItems.length
    );

    // Explore Curves panel shows one-sentence descriptions for all 5 curves and resets to default
    await page.getByRole('button', { name: 'Explore Curves' }).click();
    const curvePanel = page.getByTestId('curve-explorer-panel');
    await expect(curvePanel).toBeVisible();
    const curveDescriptions = curvePanel.getByTestId('curve-descriptions');
    await expect(curveDescriptions).toBeVisible();
    for (const label of ['Bell Curve', 'Uniform', 'Pyramid', 'Generous', 'Harsh']) {
      await expect(curveDescriptions).toContainText(label);
    }
    await curvePanel.getByRole('button', { name: 'Uniform', exact: true }).first().click();
    await expect(page.getByText('Previewing custom curve')).toBeVisible();
    await page.getByRole('button', { name: 'Reset to Default' }).click();
    await expect(page.getByText('Previewing custom curve')).toHaveCount(0);

    // Switch to Countries & Experiences tabs
    await page.getByRole('button', { name: 'Tier Board' }).click();
    await page.getByRole('tab', { name: /Countries/ }).click();
    await expect(page.getByTestId('tier-board-card')).toHaveCount(
      expectedPools.countries.rankedItems.length
    );

    // Countries Tier Board pills omit #rank numbering and city-count text
    const firstCountryCard = page.getByTestId('tier-board-card').first();
    await expect(firstCountryCard).not.toContainText(/#\d+/);
    await expect(firstCountryCard).not.toContainText(/\bcit(y|ies)\b/i);

    await page.getByRole('tab', { name: /Experiences/ }).click();
    await expect(page.getByTestId('tier-board-card')).toHaveCount(
      expectedPools.experiences.rankedItems.length
    );

    // Landing page wheel remains untouched (no /gardenleave/tierlist link on /)
    await page.goto('/');
    await expect(page.locator('a[href*="tierlist"]')).toHaveCount(0);

    expect(errors).toEqual([]);
  });
});

test.describe('Garden Leave Tier List (/gardenleave/tierlist) — Mobile (360x740 & 390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('renders cleanly with zero horizontal overflow across 360px and 390px viewports', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/gardenleave/tierlist/');
    await expect(page.getByTestId('tier-board')).toBeVisible();

    // Header items fit cleanly inside 360px on a single row without overlap or clipping
    const header = page.locator('header');
    const [backBox, titleBox, rankerBox] = await Promise.all([
      header.getByRole('link', { name: 'Garden Leave' }).boundingBox(),
      header.getByRole('heading', { name: 'Tier List' }).boundingBox(),
      header.getByRole('link', { name: 'Ranker' }).boundingBox(),
    ]);
    expect(backBox && titleBox && rankerBox).toBeTruthy();
    if (backBox && titleBox && rankerBox) {
      expect(backBox.x).toBeGreaterThanOrEqual(0);
      expect(backBox.x + backBox.width).toBeLessThan(titleBox.x);
      expect(titleBox.x + titleBox.width).toBeLessThan(rankerBox.x);
      expect(rankerBox.x + rankerBox.width).toBeLessThanOrEqual(360);
    }

    const overflowBoard360 = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflowBoard360).toBe(false);

    await page.getByRole('button', { name: 'Ranked List' }).tap();
    await expect(page.getByTestId('showcase-ranked-list')).toBeVisible();
    const overflowList360 = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflowList360).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('tab', { name: /Experiences/ }).tap();
    const overflowExp390 = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflowExp390).toBe(false);

    expect(errors).toEqual([]);
  });
});
