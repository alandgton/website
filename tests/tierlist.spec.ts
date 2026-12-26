import { expect, Page, test } from '@playwright/test';
import {
  SaveTierListRequest,
  TierListCategory,
  TierListCategoryData,
  TierListRevision,
} from '../src/sites/gardenleave/tierlist/types';
import { expectNoHorizontalOverflow, trackRuntimeErrors } from './helpers';

const TEST_PASSPHRASE = 'playwright-test-secret';

function createInitialMockStore(): Record<TierListCategory, TierListCategoryData> {
  const now = '2026-12-24T08:00:00.000Z';
  return {
    cities: {
      category: 'cities',
      version: 1,
      updatedAt: now,
      tierConfig: { tierCount: 5, distribution: 'normal', spreadZ: 2.0, pyramidRatio: 1.75 },
      items: [
        {
          id: 'Grindelwald',
          title: 'Grindelwald',
          city: 'Grindelwald',
          country: 'Switzerland',
          date: 'Sep 4 – Sep 9',
          flag: '🇨🇭',
          details: 'Picturesque alpine village with stunning mountain views.',
          createdAt: 1,
        },
        {
          id: 'Kyoto',
          title: 'Kyoto',
          city: 'Kyoto',
          country: 'Japan',
          date: 'Dec 3 – Dec 7',
          flag: '🇯🇵',
          details: 'Late-autumn temples, backstreets, and evening walks.',
          createdAt: 2,
        },
        {
          id: 'Tokyo',
          title: 'Tokyo',
          city: 'Tokyo',
          country: 'Japan',
          date: 'Dec 13 – Dec 27',
          flag: '🇯🇵',
          createdAt: 3,
        },
        {
          id: 'Vienna',
          title: 'Vienna',
          city: 'Vienna',
          country: 'Austria',
          date: 'Sep 9 – Sep 13',
          flag: '🇦🇹',
          createdAt: 4,
        },
        {
          id: 'Dubai',
          title: 'Dubai',
          city: 'Dubai',
          country: 'UAE',
          date: 'Oct 10 – Oct 12',
          flag: '🇦🇪',
          details: 'Giant shopping mall.',
          createdAt: 5,
        },
      ],
    },
    countries: {
      category: 'countries',
      version: 1,
      updatedAt: now,
      tierConfig: { tierCount: 5, distribution: 'normal', spreadZ: 2.0, pyramidRatio: 1.75 },
      items: [
        {
          id: 'Japan',
          title: 'Japan',
          country: 'Japan',
          date: 'Nov 27 – Dec 27',
          flag: '🇯🇵',
          details: 'Full month from Kyushu up to Hokkaido.',
          createdAt: 1,
        },
        {
          id: 'Switzerland',
          title: 'Switzerland',
          country: 'Switzerland',
          date: 'Sep 2 – Sep 9',
          flag: '🇨🇭',
          createdAt: 2,
        },
        {
          id: 'China',
          title: 'China',
          country: 'China',
          date: 'Oct 15 – Nov 18',
          flag: '🇨🇳',
          createdAt: 3,
        },
      ],
    },
    experiences: {
      category: 'experiences',
      version: 1,
      updatedAt: now,
      tierConfig: { tierCount: 5, distribution: 'pyramid', spreadZ: 2.0, pyramidRatio: 1.65 },
      items: [
        {
          id: 'exp-shimanami-kaido',
          title: 'Cycling the Shimanami Kaido',
          city: 'Onomichi → Imabari',
          country: 'Japan',
          date: '2026-12-08',
          tag: 'Outdoors',
          flag: '🚴',
          subtitle: 'Outdoors',
          details: 'Island-hopping ride over the Seto Inland Sea.',
          createdAt: 1,
        },
        {
          id: 'exp-chaozhou-hotpot',
          title: 'Chaozhou Hand-Cut Beef Hotpot',
          city: 'Chaozhou',
          country: 'China',
          date: '2026-11-13',
          tag: 'Food',
          flag: '🍲',
          subtitle: 'Food',
          details: 'Freshly carved cuts in clear savory bone broth.',
          createdAt: 2,
        },
        {
          id: 'exp-national-museum',
          title: 'Tokyo National Museum',
          city: 'Tokyo',
          country: 'Japan',
          date: '2026-12-16',
          tag: 'Museum',
          flag: '🏛️',
          subtitle: 'Museum',
          details: 'Japanese art, armor, and ceramics in Ueno Park.',
          createdAt: 3,
        },
        {
          id: 'exp-fukuoka-ramen',
          title: 'Late-Night Yatai Tonkotsu Ramen',
          city: 'Fukuoka',
          country: 'Japan',
          date: '2026-11-29',
          tag: 'Food',
          flag: '🍜',
          subtitle: 'Food',
          details: 'Steaming counter-side bowls along the Nakasu river.',
          createdAt: 4,
        },
        {
          id: 'exp-kyoto-morning-walk',
          title: 'Dawn Walk Through Higashiyama',
          city: 'Kyoto',
          country: 'Japan',
          date: '2026-12-04',
          flag: '⛩️',
          details: 'Quiet stone alleys before the crowds arrive.',
          createdAt: 5,
        },
      ],
    },
  };
}

/**
 * Installs a stateful mock of Cloudflare Pages Functions + D1 (`/api/tierlist*`)
 * so Playwright tests run deterministically offline without committing production data to Git.
 */
async function mockTierListApi(page: Page) {
  const store = createInitialMockStore();
  let authenticated = false;
  let revIdCounter = 10;
  const revisions: Record<TierListCategory, TierListRevision[]> = {
    cities: [
      {
        id: 1,
        category: 'cities',
        version: 1,
        tierConfig: { ...store.cities.tierConfig },
        items: store.cities.items.map((i) => ({ ...i })),
        createdAt: store.cities.updatedAt,
      },
    ],
    countries: [
      {
        id: 2,
        category: 'countries',
        version: 1,
        tierConfig: { ...store.countries.tierConfig },
        items: store.countries.items.map((i) => ({ ...i })),
        createdAt: store.countries.updatedAt,
      },
    ],
    experiences: [
      {
        id: 3,
        category: 'experiences',
        version: 1,
        tierConfig: { ...store.experiences.tierConfig },
        items: store.experiences.items.map((i) => ({ ...i })),
        createdAt: store.experiences.updatedAt,
      },
    ],
  };

  await page.route('**/api/tierlist/auth', async (route) => {
    const method = route.request().method();
    if (method === 'POST') {
      const body = route.request().postDataJSON() as { passphrase?: string };
      if (body?.passphrase === TEST_PASSPHRASE) {
        authenticated = true;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ authenticated: true }),
        });
      }
      return route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Incorrect passphrase.' }),
      });
    }
    if (method === 'DELETE') {
      authenticated = false;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ authenticated: false }),
      });
    }
    return route.fallback();
  });

  await page.route('**/api/tierlist/revisions**', async (route) => {
    if (!authenticated) {
      return route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Unauthorized.' }),
      });
    }
    const url = new URL(route.request().url());
    const cat = url.searchParams.get('category') as TierListCategory;
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ revisions: revisions[cat] ?? [] }),
    });
  });

  await page.route('**/api/tierlist', async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ categories: store, authenticated }),
      });
    }
    if (method === 'PUT') {
      if (!authenticated) {
        return route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Unauthorized.' }),
        });
      }
      const body = route.request().postDataJSON() as SaveTierListRequest;
      const current = store[body.category];
      if (current.version !== body.expectedVersion) {
        return route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({
            error: 'Version conflict',
            currentVersion: current.version,
          }),
        });
      }
      const nextVersion = current.version + 1;
      const now = new Date().toISOString();
      store[body.category] = {
        category: body.category,
        tierConfig: body.tierConfig,
        items: body.items,
        version: nextVersion,
        updatedAt: now,
      };
      revisions[body.category].unshift({
        id: ++revIdCounter,
        category: body.category,
        version: nextVersion,
        tierConfig: body.tierConfig,
        items: body.items.map((i) => ({ ...i })),
        createdAt: now,
      });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          category: body.category,
          version: nextVersion,
          updatedAt: now,
        }),
      });
    }
    return route.fallback();
  });

  return { store };
}

test.describe('Garden Leave Tier List (/gardenleave/tierlist) — Desktop (1280x800)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('loads live D1 showcase, links from /gardenleave/, switches tabs/views, and previews curves', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    const { store } = await mockTierListApi(page);

    // /gardenleave/ Schedule & Map headers expose the Tiers link
    await page.goto('/gardenleave/');
    const scheduleTiersLink = page
      .getByTestId('schedule-overlay')
      .locator('header')
      .getByRole('link', { name: 'Tiers' });
    await expect(scheduleTiersLink).toBeVisible();
    await expect(scheduleTiersLink).toHaveAttribute('href', '/gardenleave/tierlist/');

    await page.getByRole('button', { name: 'Map', exact: true }).click();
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
    await expect(page.getByTestId('quota-strip')).not.toContainText('%');
    await expect(page.getByTestId('tier-board-card')).toHaveCount(store.cities.items.length);

    // Clicking a board card opens details modal and Escape closes it
    await page.getByTestId('tier-board-card').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Methodology button at the bottom opens the rationale & manifesto modal
    await page.getByTestId('methodology-trigger').click();
    const methodologyDialog = page.getByRole('dialog', { name: 'Methodology' });
    await expect(methodologyDialog).toBeVisible();
    await expect(methodologyDialog).toContainText('Ranked List');
    await expect(methodologyDialog).toContainText('Tier Board');
    await expect(methodologyDialog).toContainText('Statistical Curves');
    await page.keyboard.press('Escape');
    await expect(methodologyDialog).toHaveCount(0);

    // Toggle to Ranked List view
    await page.getByRole('button', { name: 'Ranked List' }).click();
    await expect(page.getByTestId('showcase-ranked-list')).toBeVisible();
    await expect(page.getByTestId('showcase-list-row')).toHaveCount(store.cities.items.length);

    // Explore Curves panel previews & resets cleanly
    await page.getByRole('button', { name: 'Explore Curves' }).click();
    const curvePanel = page.getByTestId('curve-explorer-panel');
    await expect(curvePanel).toBeVisible();
    await expect(curvePanel.getByRole('button', { name: 'Generous', exact: true })).toHaveCount(0);
    await expect(curvePanel.getByRole('button', { name: 'Harsh', exact: true })).toHaveCount(0);
    await curvePanel.getByRole('button', { name: 'Uniform', exact: true }).first().click();
    await expect(page.getByText('Previewing custom curve')).toBeVisible();
    await page.getByRole('button', { name: 'Reset to Default' }).click();
    await expect(page.getByText('Previewing custom curve')).toHaveCount(0);

    // Switch to Countries & Experiences tabs
    await page.getByRole('button', { name: 'Tier Board' }).click();
    await page.getByRole('tab', { name: /Countries/ }).click();
    await expect(page.getByTestId('tier-board-card')).toHaveCount(store.countries.items.length);

    await page.getByRole('tab', { name: /Experiences/ }).click();
    await expect(page.getByTestId('tier-board-card')).toHaveCount(store.experiences.items.length);
    await expect(page.getByTestId('tier-board-card').nth(0)).toContainText('Onomichi → Imabari');
    await expect(page.getByTestId('tier-board-card').nth(0)).not.toContainText('Outdoors');
    await expect(page.getByTestId('tier-board-card').nth(1)).toContainText('Chaozhou');
    await expect(page.getByTestId('tier-board-card').nth(1)).not.toContainText('Food');

    // Landing page wheel remains untouched (no /gardenleave/tierlist link on /)
    await page.goto('/');
    await expect(page.locator('a[href*="tierlist"]')).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('unlocks inline Edit Mode, adds/edits/reorders/deletes items, saves to D1, restores revisions, and locks', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await mockTierListApi(page);

    await page.goto('/gardenleave/tierlist/');
    await expect(page.getByTestId('tier-board')).toBeVisible();

    // Open Unlock modal and verify invalid passphrase rejection
    await page.getByTestId('edit-mode-toggle').click();
    const unlockDialog = page.getByRole('dialog', { name: 'Unlock Edit Mode' });
    await expect(unlockDialog).toBeVisible();
    await unlockDialog.getByLabel('Passphrase').fill('wrong-password');
    await unlockDialog.getByRole('button', { name: 'Unlock', exact: true }).click();
    await expect(unlockDialog.getByRole('alert')).toContainText('Incorrect passphrase');

    // Unlock with valid passphrase
    await unlockDialog.getByLabel('Passphrase').fill(TEST_PASSPHRASE);
    await unlockDialog.getByRole('button', { name: 'Unlock', exact: true }).click();
    await expect(unlockDialog).toHaveCount(0);
    await expect(page.getByTestId('edit-mode-toolbar')).toBeVisible();
    await expect(page.getByTestId('edit-mode-toolbar')).toContainText('Synced');
    await expect(page.getByTestId('edit-mode-toolbar')).not.toContainText(/\bv\d+\b/);
    await expect(page.getByTestId('live-ranked-list')).toBeVisible();

    // Add Item inserts at median (N=5 -> index 2, rank #3)
    await page.getByTestId('edit-mode-toolbar').getByRole('button', { name: 'Add Item' }).click();
    const addDialog = page.getByRole('dialog', { name: 'Add Item' });
    const flagInput = addDialog.getByLabel('Flag / Emoji');
    await expect(flagInput).toHaveValue('');
    expect(await flagInput.getAttribute('placeholder')).toBeFalsy();
    await addDialog.getByLabel(/Title/).fill('Lisbon');
    await flagInput.fill('🇵🇹');
    await addDialog.getByLabel('Country').fill('Portugal');
    await addDialog.getByLabel('Notes / Description').fill('Sunny hills and trams.');
    await addDialog.getByRole('button', { name: 'Add Item' }).click();
    await expect(addDialog).toHaveCount(0);

    const titlesAfterAdd = await page.getByTestId('row-title').allInnerTexts();
    expect(titlesAfterAdd).toEqual(['Grindelwald', 'Kyoto', 'Lisbon', 'Tokyo', 'Vienna', 'Dubai']);

    // Edit Lisbon in-place
    await page.getByRole('button', { name: 'Edit Lisbon' }).click();
    const editDialog = page.getByRole('dialog', { name: 'Edit Item' });
    await editDialog.getByLabel(/Title/).fill('Lisbon (Alfama)');
    await editDialog.getByRole('button', { name: 'Update Item' }).click();
    await expect(editDialog).toHaveCount(0);

    // Move Lisbon (Alfama) up one rank (#3 -> #2)
    await page.getByRole('button', { name: 'Move Lisbon (Alfama) up' }).click();

    // Delete Dubai
    await page.getByRole('button', { name: 'Delete Dubai' }).click();

    const titlesBeforeSave = await page.getByTestId('row-title').allInnerTexts();
    expect(titlesBeforeSave).toEqual(['Grindelwald', 'Lisbon (Alfama)', 'Kyoto', 'Tokyo', 'Vienna']);
    await expect(page.getByTestId('edit-mode-toolbar')).toContainText('Unsaved changes');
    await expect(page.getByTestId('edit-mode-toolbar')).not.toContainText(/\bv\d+\b/);

    // Save Changes to D1 (bumps internal version without surfacing vX text in UI)
    await page.getByTestId('edit-mode-toolbar').getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByTestId('status-toast')).toContainText('Saved Cities to D1');
    await expect(page.getByTestId('status-toast')).not.toContainText(/\bv\d+\b/);

    // Reload page and confirm persisted changes survive reload
    await page.reload();
    await expect(page.getByTestId('tier-board-card')).toHaveCount(5);
    await expect(page.getByTestId('tier-board')).toContainText('Lisbon (Alfama)');
    await expect(page.getByTestId('tier-board')).not.toContainText('Dubai');

    // Re-enter Edit Mode (cookie still active -> no passphrase prompt) and check Revision History
    await page.getByTestId('edit-mode-toggle').click();
    await expect(page.getByTestId('edit-mode-toolbar')).toBeVisible();
    await page.getByTestId('edit-mode-toolbar').getByRole('button', { name: 'History' }).click();
    const historyDialog = page.getByRole('dialog', { name: /Cities Revision History/ });
    await expect(historyDialog).toBeVisible();
    await expect(historyDialog.getByRole('button', { name: 'Load' })).toHaveCount(2);
    await expect(historyDialog).not.toContainText(/\bv\d+\b/);

    // Restore older snapshot into draft
    await historyDialog.getByRole('button', { name: 'Load' }).last().click();
    await expect(historyDialog).toHaveCount(0);
    await expect(page.getByTestId('status-toast')).toContainText('Loaded snapshot into draft');
    await expect(page.getByTestId('status-toast')).not.toContainText(/\bv\d+\b/);
    expect(await page.getByTestId('row-title').allInnerTexts()).toContain('Dubai');

    // Lock returns to clean public view
    await page.getByTestId('edit-mode-toolbar').getByRole('button', { name: 'Lock' }).click();
    await expect(page.getByTestId('edit-mode-toolbar')).toHaveCount(0);

    // Only the intentional invalid-passphrase 401 is expected in this test
    const unexpectedErrors = errors.filter(
      (msg) => !msg.includes('401 (Unauthorized) [http://127.0.0.1:4173/api/tierlist/auth]')
    );
    expect(unexpectedErrors).toEqual([]);
  });

  test('preserves unsaved drafts across Edit toggle, supports Delete Undo, and recovers from 409 conflicts', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    const { store } = await mockTierListApi(page);

    await page.goto('/gardenleave/tierlist/');
    await page.getByTestId('edit-mode-toggle').click();
    const unlockDialog = page.getByRole('dialog', { name: 'Unlock Edit Mode' });
    await unlockDialog.getByLabel('Passphrase').fill(TEST_PASSPHRASE);
    await unlockDialog.getByRole('button', { name: 'Unlock', exact: true }).click();
    await expect(page.getByTestId('edit-mode-toolbar')).toBeVisible();

    // Delete Dubai (index 4) then restore via Undo toast
    await page.getByRole('button', { name: 'Delete Dubai' }).click();
    const toast = page.getByTestId('status-toast');
    await expect(toast).toContainText('Removed "Dubai"');
    await toast.getByRole('button', { name: 'Undo' }).click();
    expect(await page.getByTestId('row-title').allInnerTexts()).toEqual([
      'Grindelwald',
      'Kyoto',
      'Tokyo',
      'Vienna',
      'Dubai',
    ]);

    // Edit Grindelwald and toggle Editing off then back on — unsaved draft stays intact
    await page.getByRole('button', { name: 'Edit Grindelwald' }).click();
    const editDialog = page.getByRole('dialog', { name: 'Edit Item' });
    await editDialog.getByLabel(/Title/).fill('Grindelwald Draft');
    await editDialog.getByRole('button', { name: 'Update Item' }).click();

    await page.getByTestId('edit-mode-toggle').click();
    await expect(page.getByTestId('edit-mode-toolbar')).toHaveCount(0);
    await page.getByTestId('edit-mode-toggle').click();
    expect(await page.getByTestId('row-title').first().innerText()).toBe('Grindelwald Draft');

    // Simulate concurrent server bump so Save returns 409 Conflict -> Reload Latest recovers
    store.cities.version = 5;
    await page.getByTestId('edit-mode-toolbar').getByRole('button', { name: 'Save Changes' }).click();
    const conflictAlert = page.getByRole('alert');
    await expect(conflictAlert).toContainText(/version|conflict/i);
    await conflictAlert.getByRole('button', { name: 'Reload Latest' }).click();
    await expect(page.getByTestId('row-title').first()).toHaveText('Grindelwald');

    const unexpectedErrors = errors.filter(
      (msg) => !msg.includes('409 (Conflict)')
    );
    expect(unexpectedErrors).toEqual([]);
  });

  test('filters Experiences by single-select tag pills, re-tiers subset, syncs URL, and clears in Edit Mode', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    const { store } = await mockTierListApi(page);

    await page.goto('/gardenleave/tierlist/');
    await expect(page.getByTestId('tier-board')).toBeVisible();

    // Filter bar is hidden on Cities and Countries tabs
    await expect(page.getByTestId('experience-tag-filter')).toHaveCount(0);
    await page.getByRole('tab', { name: /Countries/ }).click();
    await expect(page.getByTestId('experience-tag-filter')).toHaveCount(0);

    // Switch to Experiences -> tag filter bar appears with All + present presets + Untagged
    await page.getByRole('tab', { name: /Experiences/ }).click();
    const filterBar = page.getByTestId('experience-tag-filter');
    await expect(filterBar).toBeVisible();
    await expect(filterBar.getByRole('button', { name: /^All/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(filterBar.getByRole('button', { name: /^Outdoors/ })).toContainText('1');
    await expect(filterBar.getByRole('button', { name: /^Food/ })).toContainText('2');
    await expect(filterBar.getByRole('button', { name: /^Museum/ })).toContainText('1');
    await expect(filterBar.getByRole('button', { name: /^Untagged/ })).toContainText('1');
    await expect(filterBar.getByRole('button', { name: /^Stay/ })).toHaveCount(0);

    // Global ranks before filtering: Chaozhou is #2, Fukuoka Ramen is #4
    await expect(
      page.locator('[data-testid="tier-board-card"][data-item-id="exp-chaozhou-hotpot"]')
    ).toHaveAttribute('data-rank', '2');
    await expect(
      page.locator('[data-testid="tier-board-card"][data-item-id="exp-fukuoka-ramen"]')
    ).toHaveAttribute('data-rank', '4');

    // Select Food -> re-tiered subset of 2 items (#1 and #2) + URL synced
    await filterBar.getByRole('button', { name: /^Food/ }).click();
    await expect(filterBar.getByRole('button', { name: /^Food/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(page).toHaveURL(/tab=experiences&tag=Food/);
    await expect(page.getByText(`2 of ${store.experiences.items.length} ranked`)).toBeVisible();
    await expect(page.getByTestId('tier-board-card')).toHaveCount(2);
    await expect(
      page.locator('[data-testid="tier-board-card"][data-item-id="exp-chaozhou-hotpot"]')
    ).toHaveAttribute('data-rank', '1');
    await expect(
      page.locator('[data-testid="tier-board-card"][data-item-id="exp-fukuoka-ramen"]')
    ).toHaveAttribute('data-rank', '2');

    // Inspecting a filtered card steps strictly within the re-tiered subset
    await page.getByTestId('tier-board-card').first().click();
    const inspectDialog = page.getByRole('dialog', { name: 'Chaozhou Hand-Cut Beef Hotpot' });
    await expect(inspectDialog).toBeVisible();
    await expect(inspectDialog).toContainText('Rank #1 of 2 · Food');
    await inspectDialog.getByRole('button', { name: 'Next item' }).click();
    await expect(
      page.getByRole('dialog', { name: 'Late-Night Yatai Tonkotsu Ramen' })
    ).toContainText('Rank #2 of 2 · Food');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Ranked List view also reflects the re-tiered Food subset
    await page.getByRole('button', { name: 'Ranked List' }).click();
    await expect(page.getByTestId('showcase-list-row')).toHaveCount(2);
    await expect(page.getByTestId('showcase-list-row').nth(0)).toHaveAttribute('data-rank', '1');
    await expect(page.getByTestId('showcase-list-row').nth(1)).toHaveAttribute('data-rank', '2');

    // Clicking the active tag pill again toggles back to All
    await filterBar.getByRole('button', { name: /^Food/ }).click();
    await expect(filterBar.getByRole('button', { name: /^All/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(page.getByTestId('showcase-list-row')).toHaveCount(
      store.experiences.items.length
    );
    expect(new URL(page.url()).searchParams.get('tag')).toBeNull();

    // Direct navigation with case-insensitive ?tab=experiences&tag=food hydrates cleanly
    await page.goto('/gardenleave/tierlist/?tab=experiences&tag=food');
    await expect(page.getByTestId('tier-board-card')).toHaveCount(2);
    await expect(page).toHaveURL(/tab=experiences&tag=Food/);

    // Unlocking Edit Mode hides & clears the filter so the full global list is edited
    await page.getByTestId('edit-mode-toggle').click();
    const unlockDialog = page.getByRole('dialog', { name: 'Unlock Edit Mode' });
    await unlockDialog.getByLabel('Passphrase').fill(TEST_PASSPHRASE);
    await unlockDialog.getByRole('button', { name: 'Unlock', exact: true }).click();
    await expect(page.getByTestId('edit-mode-toolbar')).toBeVisible();
    await expect(page.getByTestId('experience-tag-filter')).toHaveCount(0);
    await expect(page.getByTestId('ranked-list-row')).toHaveCount(store.experiences.items.length);
    expect(new URL(page.url()).searchParams.get('tag')).toBeNull();

    // Exiting Edit Mode restores the filter bar reset to All
    await page.getByTestId('edit-mode-toggle').click();
    await expect(page.getByTestId('experience-tag-filter')).toBeVisible();
    await expect(
      page.getByTestId('experience-tag-filter').getByRole('button', { name: /^All/ })
    ).toHaveAttribute('aria-pressed', 'true');

    expect(errors).toEqual([]);
  });
});

test.describe('Garden Leave Tier List (/gardenleave/tierlist) — Mobile (360x740 & 390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('renders cleanly with zero horizontal overflow in public view and Edit Mode', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await mockTierListApi(page);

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

    await expectNoHorizontalOverflow(page);

    // Card inspection opens as a mobile bottom sheet with Prev / Next stepping
    await page.getByTestId('tier-board-card').first().tap();
    const firstInspect = page.getByRole('dialog', { name: 'Grindelwald' });
    await expect(firstInspect).toBeVisible();
    await firstInspect.getByRole('button', { name: 'Next item' }).tap();
    const secondInspect = page.getByRole('dialog', { name: 'Kyoto' });
    await expect(secondInspect).toBeVisible();
    await secondInspect.getByRole('button', { name: 'Previous item' }).tap();
    await expect(page.getByRole('dialog', { name: 'Grindelwald' })).toBeVisible();
    await page.getByRole('button', { name: 'Close details' }).tap();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Methodology button opens mobile bottom sheet with zero overflow
    await page.getByTestId('methodology-trigger').tap();
    const mobileMethodology = page.getByRole('dialog', { name: 'Methodology' });
    await expect(mobileMethodology).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await mobileMethodology.getByRole('button', { name: 'Close methodology' }).tap();
    await expect(mobileMethodology).toHaveCount(0);

    await page.getByRole('button', { name: 'Ranked List' }).tap();
    await expect(page.getByTestId('showcase-ranked-list')).toBeVisible();
    await expectNoHorizontalOverflow(page);

    // Experiences tag filter bar fits cleanly at 360px with zero horizontal overflow
    await page.getByRole('tab', { name: /Experiences/ }).tap();
    const mobileTagBar = page.getByTestId('experience-tag-filter');
    await expect(mobileTagBar).toBeVisible();
    await mobileTagBar.getByRole('button', { name: /^Food/ }).tap();
    await expect(page.getByTestId('showcase-list-row')).toHaveCount(2);
    await expectNoHorizontalOverflow(page);
    await page.getByRole('tab', { name: /Cities/ }).tap();
    await expect(page.getByTestId('experience-tag-filter')).toHaveCount(0);

    // Unlock Edit Mode on 360px first and verify zero horizontal overflow
    await page.getByTestId('edit-mode-toggle').tap();
    const unlockDialog = page.getByRole('dialog', { name: 'Unlock Edit Mode' });
    await unlockDialog.getByLabel('Passphrase').fill(TEST_PASSPHRASE);
    await unlockDialog.getByRole('button', { name: 'Unlock', exact: true }).tap();
    await expect(page.getByTestId('edit-mode-toolbar')).toBeVisible();
    await expectNoHorizontalOverflow(page);

    // Switch to 390px mobile and verify sticky bottom bar, hidden inline delete,
    // >= 16px inputs (no iOS zoom), >= 44x44px drag handles, edit-sheet delete & zero overflow
    await page.setViewportSize({ width: 390, height: 844 });
    const editToolbar = page.getByTestId('edit-mode-toolbar');
    await expect(editToolbar).toBeVisible();
    const toolbarBox = await editToolbar.boundingBox();
    expect(toolbarBox && toolbarBox.y + toolbarBox.height >= 840).toBe(true);

    // Mobile overflow menu shows sync status without vX version prefix
    await editToolbar.getByRole('button', { name: 'More edit actions' }).tap();
    await expect(editToolbar).toContainText('Synced');
    await expect(editToolbar).not.toContainText(/\bv\d+\b/);
    await editToolbar.getByRole('button', { name: 'More edit actions' }).tap();

    // Inline Delete buttons are hidden on mobile rows to prevent accidental taps
    await expect(
      page.getByTestId('live-ranked-list').getByRole('button', { name: /^Delete / })
    ).toHaveCount(0);

    const firstHandle = page.getByTestId('drag-handle').first();
    await expect(firstHandle).toBeVisible();
    const handleBox = await firstHandle.boundingBox();
    expect(handleBox && handleBox.width >= 44 && handleBox.height >= 44).toBe(true);

    // Add Item sheet uses >= 16px font size on mobile inputs to prevent iOS Safari zoom
    await editToolbar.getByRole('button', { name: 'Add Item' }).tap();
    const addDialog = page.getByRole('dialog', { name: 'Add Item' });
    await expect(addDialog).toBeVisible();
    for (const label of ['City', 'Notes / Description']) {
      const fontSize = await addDialog
        .getByLabel(label)
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(fontSize).toBeGreaterThanOrEqual(16);
    }
    await addDialog.getByRole('button', { name: 'Close item modal' }).tap();
    await expect(addDialog).toHaveCount(0);

    // Delete safely from inside the Edit sheet on mobile
    await page.getByRole('button', { name: 'Edit Dubai' }).tap();
    const editDubaiDialog = page.getByRole('dialog', { name: 'Edit Item' });
    await expect(editDubaiDialog).toBeVisible();
    await editDubaiDialog.getByRole('button', { name: 'Delete Dubai' }).tap();
    await expect(editDubaiDialog).toHaveCount(0);
    expect(await page.getByTestId('row-title').allInnerTexts()).not.toContain('Dubai');

    await expectNoHorizontalOverflow(page);
    expect(errors).toEqual([]);
  });
});
