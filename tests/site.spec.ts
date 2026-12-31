import { expect, type Locator, type Page, test } from '@playwright/test';
import { HOME_PROFILE_CONFIG } from '../src/sites/home/config/home.config';
import { trackRuntimeErrors } from './helpers';

async function verifyCatPetAndOrbit(page: Page, catCard: Locator): Promise<void> {
  const canvas = catCard.locator('canvas');
  await expect(catCard).toHaveAttribute('data-cat-mood', 'relaxed');
  await expect(canvas).toBeVisible();

  const resetBtn = catCard.getByRole('button', { name: 'Reset camera view' });
  await expect(resetBtn).toBeDisabled();

  const canvasBox = await canvas.boundingBox();
  expect(canvasBox).not.toBeNull();
  const cx = canvasBox!.x + canvasBox!.width * 0.5;
  const headY = canvasBox!.y + canvasBox!.height * 0.4;
  await page.mouse.move(cx - 35, headY);
  await page.mouse.down();
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(cx + 40, headY + 10, { steps: 8 });
    await page.mouse.move(cx - 40, headY - 6, { steps: 8 });
  }
  await page.mouse.up();
  await expect(catCard).toHaveAttribute('data-cat-mood', /purring|blissful/);

  const orbitStartX = canvasBox!.x + 24;
  const orbitStartY = canvasBox!.y + canvasBox!.height * 0.5;
  await page.mouse.move(orbitStartX, orbitStartY);
  await page.mouse.down();
  await page.mouse.move(orbitStartX + 180, orbitStartY - 12, { steps: 10 });
  await page.mouse.up();
  await expect(resetBtn).toBeEnabled();
  await expect(resetBtn).toHaveCSS('opacity', '1');
  await resetBtn.click();
  await expect(resetBtn).toBeDisabled();
  await expect(resetBtn).toHaveCSS('opacity', '0');
}

test.describe('alanton.at — Landing, Home & Document Titles', () => {
  test('landing page renders NeuralMeshBackground, thumb-wheel picker, and toggles animation cleanly', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto('/');

    await expect(page).toHaveTitle('Alan Ton @ _____');
    await expect(page.getByRole('heading', { name: 'Alan Ton @' })).toBeVisible();
    await expect(page.locator('canvas')).toBeVisible();

    const animBtn = page.getByRole('button', { name: /Animation:/ });
    await expect(animBtn).toHaveAttribute('aria-pressed', 'false');
    await animBtn.click();
    await expect(animBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(animBtn).toContainText('Animation: ON');
    await animBtn.click();
    await expect(animBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(animBtn).toContainText('Animation: OFF');

    const homeLink = page.getByRole('link', { name: 'Home' });
    const workLink = page.getByRole('link', { name: 'Work' });
    const gardenLeaveLink = page.getByRole('link', { name: 'Garden Leave' });
    const goLink = page.getByRole('link', { name: 'Go', exact: true });

    // All three options visible on load with Work selected by default
    await expect(homeLink).toBeVisible();
    await expect(workLink).toBeVisible();
    await expect(gardenLeaveLink).toBeVisible();
    await expect(homeLink).toHaveAttribute('href', '/home/');
    await expect(workLink).toHaveAttribute('href', '/work/');
    await expect(gardenLeaveLink).toHaveAttribute('href', '/gardenleave/');
    await expect(workLink).toHaveAttribute('aria-current', 'true');
    await expect(goLink).toHaveAttribute('href', '/work/');
    await expect(page.getByText('alanton.at/work')).toBeVisible();

    // Go button is positioned directly below the scroll wheel
    const wheelNavBox = await page.getByRole('navigation', { name: 'Choose destination' }).boundingBox();
    const goBox = await goLink.boundingBox();
    expect(wheelNavBox).not.toBeNull();
    expect(goBox).not.toBeNull();
    expect(goBox!.y).toBeGreaterThan(wheelNavBox!.y + wheelNavBox!.height);
    expect(Math.abs((goBox!.x + goBox!.width / 2) - (wheelNavBox!.x + wheelNavBox!.width / 2))).toBeLessThan(2);

    // Clicking an adjacent option selects it without immediately navigating away
    await homeLink.click();
    await expect(page).toHaveURL(/\/$/);
    await expect(homeLink).toHaveAttribute('aria-current', 'true');
    await expect(goLink).toHaveAttribute('href', '/home/');
    await expect(page.getByText('alanton.at/home')).toBeVisible();

    // Next chevron steps cleanly to Work then Garden Leave
    const nextBtn = page.getByRole('button', { name: 'Next destination' });
    await nextBtn.click();
    await expect(workLink).toHaveAttribute('aria-current', 'true');
    await nextBtn.click();
    await expect(gardenLeaveLink).toHaveAttribute('aria-current', 'true');
    await expect(goLink).toHaveAttribute('href', '/gardenleave/');
    await expect(page.getByText('alanton.at/gardenleave')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('landing page keeps thumb-wheel and Go button centered on narrow mobile without overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const errors = trackRuntimeErrors(page);
    await page.goto('/');

    const homeLink = page.getByRole('link', { name: 'Home' });
    const workLink = page.getByRole('link', { name: 'Work' });
    const gardenLeaveLink = page.getByRole('link', { name: 'Garden Leave' });
    const goLink = page.getByRole('link', { name: 'Go', exact: true });

    await expect(homeLink).toBeVisible();
    await expect(workLink).toBeVisible();
    await expect(gardenLeaveLink).toBeVisible();
    await expect(workLink).toHaveAttribute('aria-current', 'true');
    await expect(goLink).toHaveAttribute('href', '/work/');

    const wheelNavBox = await page.getByRole('navigation', { name: 'Choose destination' }).boundingBox();
    const goBox = await goLink.boundingBox();
    expect(wheelNavBox).not.toBeNull();
    expect(goBox).not.toBeNull();
    expect(goBox!.y).toBeGreaterThan(wheelNavBox!.y + wheelNavBox!.height);
    expect(Math.abs((goBox!.x + goBox!.width / 2) - 180)).toBeLessThan(4);

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);

    // Horizontal scroll is strictly restricted inside the wheel and across the landing viewport
    const scrollLock = await page.evaluate(() => {
      const wheel = document.querySelector<HTMLElement>('.wheel-scroll');
      if (!wheel) return null;
      wheel.scrollTo({ left: 100 });
      const htmlStyle = getComputedStyle(document.documentElement);
      const bodyStyle = getComputedStyle(document.body);
      const wheelStyle = getComputedStyle(wheel);
      return {
        wheelHasHorizontalOverflow: wheel.scrollWidth > wheel.clientWidth,
        wheelScrollLeft: wheel.scrollLeft,
        wheelOverflowX: wheelStyle.overflowX,
        wheelTouchAction: wheelStyle.touchAction,
        wheelOverscrollX: wheelStyle.overscrollBehaviorX,
        htmlOverflowX: htmlStyle.overflowX,
        htmlOverscrollX: htmlStyle.overscrollBehaviorX,
        bodyOverflowX: bodyStyle.overflowX,
        bodyOverscrollX: bodyStyle.overscrollBehaviorX,
      };
    });
    expect(scrollLock).toEqual({
      wheelHasHorizontalOverflow: false,
      wheelScrollLeft: 0,
      wheelOverflowX: 'hidden',
      wheelTouchAction: 'pan-y',
      wheelOverscrollX: 'none',
      htmlOverflowX: 'clip',
      htmlOverscrollX: 'none',
      bodyOverflowX: 'clip',
      bodyOverscrollX: 'none',
    });

    expect(errors).toEqual([]);
  });

  test('home page renders minimalist profile card on narrow mobile without overflow, hobbies, or map', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const errors = trackRuntimeErrors(page);
    await page.goto('/home/');

    await expect(page).toHaveTitle('Alan Ton @ Home');
    const header = page.locator('header');
    await expect(header.getByRole('link', { name: 'Main' })).toHaveAttribute('href', '/');
    await expect(header.getByRole('heading', { name: 'Alan Ton @ Home' })).toBeVisible();

    const profile = page.getByRole('region', { name: 'Profile' });
    const avatar = profile.getByRole('img', { name: HOME_PROFILE_CONFIG.photoAlt });
    await expect(avatar).toBeVisible();
    if (HOME_PROFILE_CONFIG.photoUrl) {
      await expect(avatar).toHaveAttribute('src', HOME_PROFILE_CONFIG.photoUrl);
      const loadedWidth = await avatar.evaluate((el) => (el as HTMLImageElement).naturalWidth);
      expect(loadedWidth).toBeGreaterThan(0);
    }
    await expect(profile.getByRole('heading', { name: 'Alan Ton' })).toBeVisible();
    await expect(profile.getByText(HOME_PROFILE_CONFIG.subtitle)).toBeVisible();
    await expect(profile.getByRole('link')).toHaveCount(0);

    // No WIP placeholder, hobbies, Garden Leave copy, social links, or map SVG on /home/
    const bodyText = await page.locator('main').innerText();
    expect(bodyText).not.toMatch(/Work in Progress|Garden Leave|guitar|snowboard|scuba|LinkedIn|Instagram/i);
    await expect(page.locator('main svg[role="img"]')).toHaveCount(0);

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);
    expect(errors).toEqual([]);
  });

  test('home page positions single horizontal profile pill near the top on desktop', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const errors = trackRuntimeErrors(page);
    await page.goto('/home/');

    const headerBox = await page.locator('header').boundingBox();
    const profile = page.getByRole('region', { name: 'Profile' });
    const profileBox = await profile.boundingBox();
    const avatarBox = await profile.getByRole('img', { name: HOME_PROFILE_CONFIG.photoAlt }).boundingBox();
    expect(headerBox).not.toBeNull();
    expect(profileBox).not.toBeNull();
    expect(avatarBox).not.toBeNull();
    // Profile pill sits cleanly below the header near the top of the viewport, leaving space below
    expect(profileBox!.y).toBeGreaterThan(headerBox!.y + headerBox!.height);
    expect(profileBox!.y - (headerBox!.y + headerBox!.height)).toBeLessThan(40);
    await expect(profile.getByRole('navigation', { name: 'Social links' })).toHaveCount(0);

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);
    expect(errors).toEqual([]);
  });

  test('home page renders interactive Three.js calico cat card and responds to petting & orbit', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const errors = trackRuntimeErrors(page);
    await page.goto('/home/');

    const profile = page.getByRole('region', { name: 'Profile' });
    const catCard = page.getByRole('region', { name: /Candy — Interactive Calico Cat/ });
    const canvas = catCard.locator('canvas');

    await expect(catCard).toBeVisible();
    await expect(catCard.getByRole('heading', { name: 'Candy' })).toBeVisible();
    await expect(catCard).toHaveAttribute('data-cat-state', 'ready', { timeout: 10_000 });
    await expect(catCard.getByTestId('cat-loading-overlay')).toHaveCount(0);
    await expect(canvas).toBeVisible();
    await expect(catCard).toHaveAttribute('data-cat-mood', 'relaxed');

    // Cat card aligns with the Profile column directly beneath it
    const profileBox = await profile.boundingBox();
    const catBox = await catCard.boundingBox();
    const canvasBox = await canvas.boundingBox();
    expect(profileBox).not.toBeNull();
    expect(catBox).not.toBeNull();
    expect(canvasBox).not.toBeNull();
    expect(catBox!.y).toBeGreaterThan(profileBox!.y + profileBox!.height);
    expect(Math.abs(catBox!.width - profileBox!.width)).toBeLessThan(2);
    expect(canvasBox!.width).toBeGreaterThan(300);
    expect(canvasBox!.height).toBeGreaterThan(300);

    await verifyCatPetAndOrbit(page, catCard);

    expect(errors).toEqual([]);
  });

  test('home page shows loading screen while Candy 3D layer initializes on mobile and fades into ready canvas', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = trackRuntimeErrors(page);

    let releaseSceneChunk: (() => void) | null = null;
    const sceneChunkGate = new Promise<void>((resolve) => {
      releaseSceneChunk = resolve;
    });

    await page.route(/CatScene/, async (route) => {
      await sceneChunkGate;
      await route.continue();
    });

    await page.goto('/home/');

    const catCard = page.getByRole('region', { name: /Candy — Interactive Calico Cat/ });
    const loadingOverlay = catCard.getByTestId('cat-loading-overlay');

    await expect(catCard).toHaveAttribute('data-cat-state', 'loading');
    await expect(loadingOverlay).toBeVisible();
    await expect(loadingOverlay.getByText('Waking up Candy…')).toBeVisible();
    await expect(catCard.getByTestId('cat-mood-badge')).toHaveText('Loading');

    releaseSceneChunk?.();

    await expect(catCard).toHaveAttribute('data-cat-state', 'ready', { timeout: 10_000 });
    await expect(loadingOverlay).toHaveCount(0);
    await expect(catCard.locator('canvas')).toBeVisible();
    await expect(catCard.getByTestId('cat-mood-badge')).toHaveText('Relaxed');
    expect(errors).toEqual([]);
  });

  test('home page defaults to Candy tab and switches cleanly across Gilbert, Yumi, and back', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const errors = trackRuntimeErrors(page);
    await page.goto('/home/');

    const candyTab = page.getByRole('tab', { name: 'Candy' });
    const gilbertTab = page.getByRole('tab', { name: 'Gilbert' });
    const yumiTab = page.getByRole('tab', { name: 'Yumi' });

    await expect(candyTab).toHaveAttribute('aria-selected', 'true');
    await expect(gilbertTab).toHaveAttribute('aria-selected', 'false');
    await expect(yumiTab).toHaveAttribute('aria-selected', 'false');

    const candyCard = page.getByRole('region', { name: /Candy — Interactive Calico Cat/ });
    await expect(candyCard).toHaveAttribute('data-cat-id', 'candy');
    await expect(candyCard).toHaveAttribute('data-cat-state', 'ready', { timeout: 10_000 });

    // Observe that switching to Gilbert paints the "Waking up Gilbert…" loading screen before ready
    await page.evaluate(() => {
      (window as unknown as Record<string, unknown>).__gilbertLoadingSeen = false;
      const main = document.querySelector('main');
      if (!main) return;
      const check = () => {
        const card = main.querySelector('[data-cat-id="gilbert"][data-cat-state="loading"]');
        const overlay = card?.querySelector('[data-testid="cat-loading-overlay"]');
        if (card && overlay?.textContent?.includes('Waking up Gilbert…')) {
          (window as unknown as Record<string, unknown>).__gilbertLoadingSeen = true;
        }
      };
      const obs = new MutationObserver(check);
      obs.observe(main, { childList: true, subtree: true, attributes: true });
      (window as unknown as Record<string, unknown>).__gilbertLoadingObs = obs;
    });

    // Switch to Gilbert tab
    await gilbertTab.click();
    await expect(gilbertTab).toHaveAttribute('aria-selected', 'true');
    await expect(candyTab).toHaveAttribute('aria-selected', 'false');
    await expect(yumiTab).toHaveAttribute('aria-selected', 'false');
    await expect(page).toHaveURL(/\/home\/\?cat=gilbert$/);

    const gilbertCard = page.getByRole('region', { name: /Gilbert — Interactive Bicolor Cat/ });
    await expect(gilbertCard).toHaveAttribute('data-cat-id', 'gilbert');
    await expect(gilbertCard.getByRole('heading', { name: 'Gilbert' })).toBeVisible();
    await expect(gilbertCard).toHaveAttribute('data-cat-state', 'ready', { timeout: 10_000 });
    const sawGilbertLoading = await page.evaluate(() => {
      const w = window as unknown as {
        __gilbertLoadingSeen?: boolean;
        __gilbertLoadingObs?: MutationObserver;
      };
      w.__gilbertLoadingObs?.disconnect();
      return Boolean(w.__gilbertLoadingSeen);
    });
    expect(sawGilbertLoading).toBe(true);
    await verifyCatPetAndOrbit(page, gilbertCard);

    // Observe that switching to Yumi paints the "Waking up Yumi…" loading screen before ready
    await page.evaluate(() => {
      (window as unknown as Record<string, unknown>).__yumiLoadingSeen = false;
      const main = document.querySelector('main');
      if (!main) return;
      const check = () => {
        const card = main.querySelector('[data-cat-id="yumi"][data-cat-state="loading"]');
        const overlay = card?.querySelector('[data-testid="cat-loading-overlay"]');
        if (card && overlay?.textContent?.includes('Waking up Yumi…')) {
          (window as unknown as Record<string, unknown>).__yumiLoadingSeen = true;
        }
      };
      const obs = new MutationObserver(check);
      obs.observe(main, { childList: true, subtree: true, attributes: true });
      (window as unknown as Record<string, unknown>).__yumiLoadingObs = obs;
    });

    // Switch to Yumi tab
    await yumiTab.click();
    await expect(yumiTab).toHaveAttribute('aria-selected', 'true');
    await expect(gilbertTab).toHaveAttribute('aria-selected', 'false');
    await expect(candyTab).toHaveAttribute('aria-selected', 'false');
    await expect(page).toHaveURL(/\/home\/\?cat=yumi$/);

    const yumiCard = page.getByRole('region', { name: /Yumi — Interactive Orange Tabby Cat/ });
    await expect(yumiCard).toHaveAttribute('data-cat-id', 'yumi');
    await expect(yumiCard.getByRole('heading', { name: 'Yumi' })).toBeVisible();
    await expect(yumiCard).toHaveAttribute('data-cat-state', 'ready', { timeout: 10_000 });
    const sawYumiLoading = await page.evaluate(() => {
      const w = window as unknown as {
        __yumiLoadingSeen?: boolean;
        __yumiLoadingObs?: MutationObserver;
      };
      w.__yumiLoadingObs?.disconnect();
      return Boolean(w.__yumiLoadingSeen);
    });
    expect(sawYumiLoading).toBe(true);
    await verifyCatPetAndOrbit(page, yumiCard);

    // Switching back to Candy removes ?cat query param and loads Candy again
    await candyTab.click();
    await expect(candyTab).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(/\/home\/$/);
    await expect(candyCard).toHaveAttribute('data-cat-id', 'candy');
    await expect(candyCard).toHaveAttribute('data-cat-state', 'ready', { timeout: 10_000 });

    expect(errors).toEqual([]);
  });

  test('home page supports ?cat=gilbert deep-link on narrow mobile without horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const errors = trackRuntimeErrors(page);
    await page.goto('/home/?cat=gilbert');

    const gilbertTab = page.getByRole('tab', { name: 'Gilbert' });
    const gilbertCard = page.getByRole('region', { name: /Gilbert — Interactive Bicolor Cat/ });

    await expect(gilbertTab).toHaveAttribute('aria-selected', 'true');
    await expect(gilbertCard).toHaveAttribute('data-cat-id', 'gilbert');
    await expect(gilbertCard).toHaveAttribute('data-cat-state', 'ready', { timeout: 10_000 });

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);
    expect(errors).toEqual([]);
  });

  test('home page supports ?cat=yumi deep-link on narrow mobile without horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const errors = trackRuntimeErrors(page);
    await page.goto('/home/?cat=yumi');

    const yumiTab = page.getByRole('tab', { name: 'Yumi' });
    const yumiCard = page.getByRole('region', { name: /Yumi — Interactive Orange Tabby Cat/ });

    await expect(yumiTab).toHaveAttribute('aria-selected', 'true');
    await expect(yumiCard).toHaveAttribute('data-cat-id', 'yumi');
    await expect(yumiCard).toHaveAttribute('data-cat-state', 'ready', { timeout: 10_000 });

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);
    expect(errors).toEqual([]);
  });

  test('gardenleave page aligns document title and keeps horizontal map panning enabled', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto('/gardenleave/');

    await expect(page).toHaveTitle('Alan Ton @ Garden Leave');
    await page.getByRole('button', { name: 'Map', exact: true }).click();

    const svg = page.locator('main svg.touch-none');
    await expect(svg).toBeVisible();
    await expect(svg).toHaveCSS('touch-action', 'none');

    const getTranslateX = () =>
      page.evaluate(() => {
        const g = document.querySelector('main svg.touch-none g[transform]');
        const t = g?.getAttribute('transform') ?? '';
        const match = t.match(/translate\(([-0-9.]+)[,\s]+([-0-9.]+)\)/);
        return match ? Number(match[1]) : 0;
      });

    const box = await svg.boundingBox();
    expect(box).not.toBeNull();
    const cx = box!.x + box!.width / 2;
    const cy = box!.y + box!.height / 2;

    const initialX = await getTranslateX();

    // Drag right to pan map horizontally
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 160, cy, { steps: 8 });
    await page.mouse.up();
    const pannedRightX = await getTranslateX();
    expect(pannedRightX).toBeGreaterThan(initialX + 40);

    // Drag left to pan map back horizontally
    await page.mouse.move(cx + 160, cy);
    await page.mouse.down();
    await page.mouse.move(cx - 80, cy, { steps: 8 });
    await page.mouse.up();
    const pannedLeftX = await getTranslateX();
    expect(pannedLeftX).toBeLessThan(pannedRightX - 40);

    expect(errors).toEqual([]);
  });
});
