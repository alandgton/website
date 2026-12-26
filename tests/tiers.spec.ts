import { expect, Page, test } from '@playwright/test';
import { expectNoHorizontalOverflow, trackRuntimeErrors } from './helpers';

async function addItemViaModal(
  page: Page,
  item: { title: string; details?: string; city?: string; country?: string; date?: string }
) {
  await page.locator('header').getByRole('button', { name: 'Add Item' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add Item' });
  await expect(dialog).toBeVisible();

  await dialog.getByLabel(/Title/).fill(item.title);
  if (item.details !== undefined) {
    await dialog.getByLabel('Details').fill(item.details);
  }
  if (item.city !== undefined) {
    await dialog.getByLabel('City').fill(item.city);
  }
  if (item.country !== undefined) {
    await dialog.getByLabel('Country').fill(item.country);
  }
  if (item.date !== undefined) {
    await dialog.getByLabel('Date').fill(item.date);
  }

  await dialog.getByRole('button', { name: 'Add Item' }).click();
  await expect(dialog).toHaveCount(0);
}

async function readOrderedTitles(page: Page): Promise<string[]> {
  return page.getByTestId('row-title').allInnerTexts();
}

async function readQuotaSum(page: Page): Promise<number> {
  const texts = await page
    .locator('[data-testid^="quota-item-"]')
    .allInnerTexts();
  return texts.reduce((sum, text) => {
    const match = /:\s*(\d+)\s*$/.exec(text);
    return sum + (match ? Number(match[1]) : 0);
  }, 0);
}

test.describe('Statistical Tier List Ranker (/tiers/) — Desktop (1280x800)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('remains unlisted on / landing page and loads cleanly at /tiers/', async ({ page }) => {
    const errors = trackRuntimeErrors(page);

    await page.goto('/');
    await expect(page.locator('a[href*="/tiers"]')).toHaveCount(0);

    await page.goto('/tiers/');
    await expect(page).toHaveTitle(/Tier List/);
    await expect(page.getByRole('heading', { name: 'Tier List Ranker' })).toBeVisible();
    await expect(page.getByTestId('empty-state')).toBeVisible();
    await expect(page.locator('header a[href="/"]')).toHaveCount(0);

    await page.getByTestId('methodology-trigger').click();
    const methodologyDialog = page.getByRole('dialog', { name: 'Methodology' });
    await expect(methodologyDialog).toBeVisible();
    await expect(methodologyDialog).toContainText('Ranked List');
    await expect(methodologyDialog).toContainText('Tier Board');
    await expect(methodologyDialog).toContainText('Statistical Curves');
    await methodologyDialog.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(methodologyDialog).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('inserts each newly added item at Math.floor(N / 2) and supports editing/deleting', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto('/tiers/');

    // N=0 -> idx 0: [Alpha]
    await addItemViaModal(page, {
      title: 'Alpha',
      details: 'First item',
      city: 'Kyoto',
      country: 'Japan',
      date: '2026-12-04',
    });
    expect(await readOrderedTitles(page)).toEqual(['Alpha']);

    // N=1 -> idx Math.floor(1/2)=0: [Beta, Alpha]
    await addItemViaModal(page, { title: 'Beta', city: 'Tokyo', country: 'Japan' });
    expect(await readOrderedTitles(page)).toEqual(['Beta', 'Alpha']);

    // N=2 -> idx Math.floor(2/2)=1: [Beta, Gamma, Alpha]
    await addItemViaModal(page, { title: 'Gamma', city: 'Seoul', country: 'South Korea' });
    expect(await readOrderedTitles(page)).toEqual(['Beta', 'Gamma', 'Alpha']);
    await expect(page.getByTestId('new-mid-pill')).toBeVisible();

    // N=3 -> idx Math.floor(3/2)=1: [Beta, Delta, Gamma, Alpha]
    await addItemViaModal(page, { title: 'Delta', city: 'Prague', country: 'Czechia' });
    expect(await readOrderedTitles(page)).toEqual(['Beta', 'Delta', 'Gamma', 'Alpha']);

    // N=4 -> idx Math.floor(4/2)=2: [Beta, Delta, Epsilon, Gamma, Alpha]
    await addItemViaModal(page, { title: 'Epsilon', city: 'Vienna', country: 'Austria' });
    expect(await readOrderedTitles(page)).toEqual(['Beta', 'Delta', 'Epsilon', 'Gamma', 'Alpha']);

    // Edit in-place preserves rank position
    await page.getByRole('button', { name: 'Edit Epsilon' }).click();
    const editDialog = page.getByRole('dialog', { name: 'Edit Item' });
    await editDialog.getByLabel(/Title/).fill('Epsilon Edited');
    await editDialog.getByRole('button', { name: 'Save Changes' }).click();
    expect(await readOrderedTitles(page)).toEqual([
      'Beta',
      'Delta',
      'Epsilon Edited',
      'Gamma',
      'Alpha',
    ]);

    // Delete updates list & item count immediately, and Undo toast restores original index
    await page.getByRole('button', { name: 'Delete Delta' }).click();
    expect(await readOrderedTitles(page)).toEqual(['Beta', 'Epsilon Edited', 'Gamma', 'Alpha']);
    await expect(page.getByTestId('item-count-badge')).toHaveText('4 items');

    const undoToast = page.getByTestId('status-toast');
    await expect(undoToast).toContainText('Removed "Delta"');
    await undoToast.getByRole('button', { name: 'Undo' }).click();
    expect(await readOrderedTitles(page)).toEqual([
      'Beta',
      'Delta',
      'Epsilon Edited',
      'Gamma',
      'Alpha',
    ]);
    await expect(page.getByTestId('item-count-badge')).toHaveText('5 items');

    // Wait until the debounced IndexedDB save flushes, then reload once and verify restoration
    const expectedTitles = ['Beta', 'Delta', 'Epsilon Edited', 'Gamma', 'Alpha'];
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            return await new Promise<string[] | null>((resolve) => {
              const req = indexedDB.open('alanton_tiers_ephemeral_db', 1);
              req.onerror = () => resolve(null);
              req.onsuccess = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('sessions')) {
                  db.close();
                  return resolve(null);
                }
                const tx = db.transaction('sessions', 'readonly');
                const getReq = tx.objectStore('sessions').get('active_session_v1');
                getReq.onerror = () => {
                  db.close();
                  resolve(null);
                };
                getReq.onsuccess = () => {
                  db.close();
                  const val = getReq.result as { items?: Array<{ title: string }> } | undefined;
                  resolve(val?.items ? val.items.map((i) => i.title) : null);
                };
              };
            });
          }),
        { timeout: 4000, intervals: [100, 150, 250] }
      )
      .toEqual(expectedTitles);

    await page.reload();
    await expect(page.getByTestId('row-title')).toHaveText(expectedTitles);

    expect(errors).toEqual([]);
  });

  test('clears image URL cleanly when editing an item in ItemFormModal', async ({ page }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto('/tiers/');

    // Stub external image request so preview renders offline with zero network errors
    const dataImg =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    await page.route('https://example.com/kyoto.webp', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from(dataImg.split(',')[1], 'base64'),
      })
    );

    // Add item with an external URL image
    await page.locator('header').getByRole('button', { name: 'Add Item' }).click();
    const addDialog = page.getByRole('dialog', { name: 'Add Item' });
    await addDialog.getByLabel(/Title/).fill('Kyoto Photo Test');
    await addDialog
      .getByPlaceholder('Or paste an image URL (https://…)')
      .fill('https://example.com/kyoto.webp');
    await addDialog.getByRole('button', { name: 'Add Item' }).click();
    await expect(addDialog).toHaveCount(0);

    await expect(page.getByTestId('ranked-list-row').first().locator('img')).toHaveCount(1);

    // Edit and clear URL via Clear image button, save, and verify thumbnail disappears
    await page.getByRole('button', { name: 'Edit Kyoto Photo Test' }).click();
    const editDialog = page.getByRole('dialog', { name: 'Edit Item' });
    await editDialog.getByRole('button', { name: 'Clear image' }).click();
    await editDialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(editDialog).toHaveCount(0);

    await expect(page.getByTestId('ranked-list-row').first().locator('img')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('imports RFC 4180 CSV (quoted commas & newlines) and JSON arrays accurately', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto('/tiers/');

    // 1. Bulk CSV with quoted commas, escaped quotes, embedded newline, and 1 blank-title row
    const csvPayload = [
      'title,details,date,city_name,countryName',
      '"Shimanami Kaido, Ride","6 islands, ""great"" views\n70 km coastal route",2026-12-08,Onomichi,Japan',
      '"Chaozhou Hotpot","Clear broth, fresh beef",2026-11-13,Chaozhou,China',
      ',Missing title row should be skipped,2026-10-01,SkipCity,Nowhere',
    ].join('\n');

    await page.locator('header').getByRole('button', { name: 'Bulk Upload' }).click();
    const bulkDialog = page.getByRole('dialog', { name: /Bulk Upload/ });
    await bulkDialog.locator('textarea').fill(csvPayload);
    await bulkDialog.getByRole('button', { name: 'Import Items' }).click();

    expect(await readOrderedTitles(page)).toEqual(['Shimanami Kaido, Ride', 'Chaozhou Hotpot']);
    await expect(page.getByTestId('status-toast')).toContainText('Imported 2 items (1 row skipped');

    // 2. Bulk JSON array inserted at Middle (N=2 -> index 1)
    const jsonPayload = JSON.stringify([
      { title: 'Grindelwald Hike', city: 'Grindelwald', country: 'Switzerland' },
      { title: 'Niseko Powder', city: 'Niseko', country: 'Japan' },
    ]);
    await page.locator('header').getByRole('button', { name: 'Bulk Upload' }).click();
    await bulkDialog.getByRole('button', { name: 'JSON', exact: true }).click();
    await bulkDialog.locator('textarea').fill(jsonPayload);
    await bulkDialog.getByRole('button', { name: 'Import Items' }).click();

    expect(await readOrderedTitles(page)).toEqual([
      'Shimanami Kaido, Ride',
      'Grindelwald Hike',
      'Niseko Powder',
      'Chaozhou Hotpot',
    ]);
    expect(errors).toEqual([]);
  });

  test('recomputes statistical distributions across K=3..7 and preserves order across Live List & Tier Board', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto('/tiers/');

    await page.getByRole('button', { name: 'Load Sample Items' }).click();
    await expect(page.getByTestId('quota-strip')).not.toContainText('%');
    const initialTitles = await readOrderedTitles(page);
    const total = initialTitles.length;
    expect(total).toBeGreaterThanOrEqual(10);

    // Check every K (3..7) and every distribution keeps sum(counts) === N
    const tierSelect = page.getByLabel('Number of tiers');
    for (const k of ['3', '4', '5', '6', '7']) {
      await tierSelect.selectOption(k);
      expect(await readQuotaSum(page)).toBe(total);
    }

    await tierSelect.selectOption('5');
    for (const distLabel of ['Bell Curve', 'Uniform', 'Pyramid']) {
      await page.getByRole('button', { name: distLabel, exact: true }).click();
      expect(await readQuotaSum(page)).toBe(total);
    }
    await expect(page.getByRole('button', { name: 'Generous', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Harsh', exact: true })).toHaveCount(0);

    // Reorder #2 up to #1 via quick step button and verify rank update
    const secondTitle = initialTitles[1];
    await page.getByRole('button', { name: `Move ${secondTitle} up` }).click();
    const afterReorder = await readOrderedTitles(page);
    expect(afterReorder[0]).toBe(secondTitle);
    expect(afterReorder[1]).toBe(initialTitles[0]);

    // Drag #1 down past #3 via the dedicated pointer drag handle
    const firstHandle = page.getByTestId('drag-handle').nth(0);
    const thirdRow = page.getByTestId('ranked-list-row').nth(2);
    const hBox = await firstHandle.boundingBox();
    const tBox = await thirdRow.boundingBox();
    expect(hBox && tBox).toBeTruthy();
    if (hBox && tBox) {
      await page.mouse.move(hBox.x + hBox.width / 2, hBox.y + hBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(tBox.x + tBox.width / 2, tBox.y + tBox.height - 4, { steps: 10 });
      await page.mouse.up();
    }
    const afterDrag = await readOrderedTitles(page);
    expect(afterDrag[0]).toBe(initialTitles[0]);
    expect(afterDrag.indexOf(secondTitle)).toBeGreaterThanOrEqual(2);

    // Toggle to Tier Board and confirm every item is rendered in exact rank order
    await page.getByRole('button', { name: 'Tier Board' }).click();
    await expect(page.getByTestId('tier-board')).toBeVisible();
    await expect(page.getByTestId('tier-board-card')).toHaveCount(total);

    const firstBoardCard = page.getByTestId('tier-board-card').first();
    await expect(firstBoardCard).toHaveAttribute('data-rank', '1');
    await expect(firstBoardCard).not.toContainText('#1');
    await expect(firstBoardCard).toContainText(afterDrag[0]);

    // Toggle back to Live List preserves ordering
    await page.getByRole('button', { name: 'Live List' }).click();
    expect(await readOrderedTitles(page)).toEqual(afterDrag);

    expect(errors).toEqual([]);
  });
});

test.describe('Statistical Tier List Ranker (/tiers/) — Mobile (390x844, touch)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('renders >= 44x44px touch-safe drag handles and zero horizontal overflow on mobile', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto('/tiers/');

    await page.getByRole('button', { name: 'Load Sample Items' }).tap();
    await expect(page.getByTestId('live-ranked-list')).toBeVisible();

    const firstHandle = page.getByTestId('drag-handle').first();
    await expect(firstHandle).toBeVisible();
    await expect(firstHandle).toHaveCSS('touch-action', 'none');

    const handleBox = await firstHandle.boundingBox();
    expect(handleBox).not.toBeNull();
    expect(handleBox!.width).toBeGreaterThanOrEqual(44);
    expect(handleBox!.height).toBeGreaterThanOrEqual(44);

    // Zero horizontal overflow in Live List view
    await expectNoHorizontalOverflow(page);

    // BulkUploadModal renders as mobile bottom sheet with >= 16px textarea (no iOS zoom)
    await page.locator('header').getByRole('button', { name: 'Bulk Upload' }).tap();
    const bulkDialog = page.getByRole('dialog', { name: /Bulk Upload/ });
    await expect(bulkDialog).toBeVisible();
    const textareaFontSize = await bulkDialog
      .locator('textarea')
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(textareaFontSize).toBeGreaterThanOrEqual(16);
    await bulkDialog.getByRole('button', { name: 'Close bulk upload' }).tap();
    await expect(bulkDialog).toHaveCount(0);

    // Toggle to Tier Board and confirm zero horizontal overflow
    await page.getByRole('button', { name: 'Tier Board' }).tap();
    await expect(page.getByTestId('tier-board')).toBeVisible();
    await expectNoHorizontalOverflow(page);

    // Methodology modal renders cleanly on mobile with zero overflow
    await page.getByTestId('methodology-trigger').tap();
    const mobileMethodology = page.getByRole('dialog', { name: 'Methodology' });
    await expect(mobileMethodology).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await mobileMethodology.getByRole('button', { name: 'Close methodology' }).tap();
    await expect(mobileMethodology).toHaveCount(0);

    expect(errors).toEqual([]);
  });
});
