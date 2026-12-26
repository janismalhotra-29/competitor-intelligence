import { expect, test } from '@playwright/test';

test('the opening screen: set a competitor aside, pop out the list, open the dashboard', async ({ page }) => {
  await page.goto('/');
  const intro = page.getByRole('dialog');
  await expect(intro.getByRole('heading', { name: '4 of your 5 competitors moved this week' })).toBeVisible();
  await page.getByRole('button', { name: 'Stop them moving' }).click();
  await page.waitForTimeout(4000);

  const competitor = intro.getByRole('button', { name: /^kaam\.example/ });
  const box = (await competitor.locator('b').boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 5);
  await page.mouse.down();
  await page.mouse.move(70, 330, { steps: 8 });
  await page.mouse.up();
  await intro.getByRole('button', { name: 'Bring it back' }).click();
  await expect(intro.getByRole('button', { name: 'Set it aside' })).toBeVisible();

  await intro.getByRole('button', { name: 'Show everyone', exact: true }).click();
  await expect(intro.getByRole('listitem')).toHaveCount(5);
  await expect(intro.getByRole('link', { name: /^kaam\.example.*\$6/ })).toBeVisible();

  await intro.getByRole('button', { name: 'Open the dashboard' }).click();
  await expect(intro).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Who changed, and when' })).toBeVisible();
  await expect(intro).toBeHidden();
});

test('without 3D, the opening screen shows the list straight away', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(5);
});

test.describe('dashboard', () => {
  test.beforeEach(async ({ page }) => {
    // The opening screen has its own test
    await page.addInitScript(() => sessionStorage.setItem('intro-seen', '1'));
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('changed this week');
    expect(errors).toEqual([]);
  });

  test('a check finds a change and updates the whole page', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('4 of 5 competitors changed this week');
    await page.getByRole('button', { name: 'Check ridgeline.example now' }).click();
    await expect(page.getByText('ridgeline.example changed', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('5 of 5 competitors changed this week');
  });

  test('a change can be read as text and as 3D layers', async ({ page }) => {
    await page.getByRole('button', { name: 'See what changed' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('ins').first()).toBeVisible();
    await dialog.getByRole('button', { name: 'Screenshots' }).click();
    await dialog.getByRole('button', { name: '3D layers' }).click();
    await expect(dialog.getByText('What differs')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('the 3D chart draws, and has a flat version', async ({ page }) => {
    await expect(page.locator('.scene canvas')).toBeVisible();
    await page.getByRole('button', { name: 'Flat' }).click();
    await expect(page.locator('.stage .activity')).toBeVisible();
  });

  test('the pages have their own links', async ({ page }) => {
    await page.getByRole('link', { name: 'Compare' }).click();
    await expect(page.getByText('kaam.example is $9 a month cheaper to start.')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Who changed, and when' })).toBeVisible();
    await page.goto('/#competitor-northbeam');
    await expect(page.getByRole('heading', { name: 'Plans and prices' })).toBeVisible();
  });

  test('the theme is remembered', async ({ page }) => {
    await page.getByRole('button', { name: 'Switch between light and dark' }).click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('nothing is cut off on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const view of ['overview', 'changes', 'compare', 'digest']) {
      await page.goto(`/#${view}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), view).toBe(true);
    }
  });
});
