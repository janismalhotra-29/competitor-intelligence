import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('the opening screen: turn the wheel, open a card, show the list, go to the dashboard', async ({ page }) => {
  await page.goto('/');
  const intro = page.getByRole('dialog');
  await expect(intro.getByRole('heading', { name: '4 of your 5 competitors changed their website this week' })).toBeVisible();
  await expect(intro.locator('canvas')).toBeVisible();
  await intro.getByRole('button', { name: 'Stop it turning' }).click();
  await page.waitForTimeout(6000);

  const name = intro.locator('.front-name');
  const first = await name.getAttribute('aria-label');
  await page.keyboard.press('ArrowRight');
  await expect(name).not.toHaveAttribute('aria-label', first!);

  await name.click();
  await expect(intro.getByText('checks so far')).toBeVisible();
  // Escape goes back one step at a time
  await page.keyboard.press('Escape');
  await expect(name).toBeVisible();

  await intro.getByRole('button', { name: 'Show as a list' }).click();
  await expect(intro.getByRole('listitem')).toHaveCount(5);
  await expect(intro.getByRole('link', { name: /^kaam\.example.*\$6/ })).toBeVisible();

  await intro.getByRole('button', { name: 'Go to dashboard' }).click();
  await expect(intro).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Who is raising prices?' })).toBeVisible();

  // It plays again on the next visit, but a link to another page goes straight there
  await page.reload();
  await expect(intro).toBeVisible();
  await page.goto('/?direct#compare');
  await expect(page.getByRole('heading', { name: 'Compare two companies' })).toBeVisible();
  await expect(intro).toBeHidden();
});

test('the story starts by itself, shows every competitor, and leads to the dashboard', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('/');
  const story = page.getByRole('dialog', { name: 'What your competitors did' });
  await expect(story.locator('canvas')).toBeVisible({ timeout: 40_000 });
  const heading = story.getByRole('heading');
  await expect(heading).toHaveText('Every night, we open the websites of your 5 competitors.');

  await story.getByRole('button', { name: /^Step 2/ }).click();
  await expect(heading).toHaveText('northbeam.example raised its price.');
  for (const next of ['kaam.example raised', 'pactly.example raised', 'loomstead.example lowered', 'ridgeline.example lowered', '3 cost less than you, and 2 cost more.', 'You get a message']) {
    await page.keyboard.press('ArrowRight');
    await expect(heading).toContainText(next);
  }
  await expect(story.getByText('and 4 more messages')).toBeVisible();
  // Plays to the end by itself; slowly here, as there is no graphics card
  await story.getByRole('button', { name: 'Go to dashboard' }).click({ timeout: 60_000 });
  await expect(story).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Who is raising prices?' })).toBeVisible();
});

test('the story waits for whoever looks at the wheel first', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'The story starts by itself' })).toBeVisible({ timeout: 40_000 });
  await page.getByRole('button', { name: 'Stop it turning' }).click();
  await page.waitForTimeout(5000);
  await page.getByRole('button', { name: 'Watch the 20-second story' }).click();
  await expect(page.getByRole('dialog', { name: 'What your competitors did' })).toBeVisible();
});

test('a link can start with the story, also without 3D', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/#story');
  const story = page.getByRole('dialog', { name: 'What your competitors did' });
  await expect(story.getByRole('img')).toBeVisible();
  for (let step = 0; step < 8; step++) await story.getByRole('button', { name: 'Next' }).click();
  await story.getByRole('button', { name: 'Open northbeam.example' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'northbeam.example' })).toBeVisible();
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
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    await page.goto('/');
    // The opening screen has its own test
    await page.getByRole('button', { name: 'Go to dashboard' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('this week');
    expect(errors).toEqual([]);
  });

  test('a check finds a change and updates the whole page', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('4 of 5 competitors changed their website this week');
    await page.getByRole('button', { name: 'Check ridgeline.example now' }).click();
    await expect(page.getByText('ridgeline.example changed', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('5 of 5 competitors changed their website this week');
  });

  test('the 3D model plays 12 weeks and tells the story of a company', async ({ page }) => {
    const model = page.getByRole('region', { name: 'Who is raising prices?' });
    await expect(model.locator('canvas')).toBeVisible();
    await expect(model.getByText('Today', { exact: true })).toBeVisible({ timeout: 40_000 });
    await expect(model.locator('.rise-tag')).toHaveCount(6);

    await model.getByRole('button', { name: /^northbeam/ }).click();
    await expect(model.getByText('Its price went up by $5, from $10 to $15.')).toBeVisible();
    await expect(model.getByText('It costs $2 more than you.')).toBeVisible();

    await model.getByLabel('Week').fill('0');
    await expect(model.locator('.rise-tag', { hasText: 'northbeam' })).toContainText('$10');
  });

  test('a change can be read as text and as 3D layers', async ({ page }) => {
    await page.getByRole('button', { name: 'See what changed' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('ins').first()).toBeVisible();
    await dialog.getByRole('button', { name: 'Screenshots' }).click();
    await dialog.getByRole('button', { name: '3D layers' }).click();
    await expect(dialog.getByText('What differs')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('the 3D chart draws, and has a flat version', async ({ page }) => {
    await page.goto('/#changes');
    await expect(page.locator('.scene canvas')).toBeVisible();
    await page.getByRole('button', { name: 'Flat' }).click();
    await expect(page.locator('.stage .activity')).toBeVisible();
  });

  test('the pages have their own links', async ({ page }) => {
    await page.getByRole('link', { name: 'Compare' }).click();
    await expect(page.getByText('kaam.example is $9 a month cheaper to start.')).toBeVisible();
    await expect(page.locator('.versus-track').first()).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Who is raising prices?' })).toBeVisible();
    await page.goto('/#competitor-northbeam');
    await expect(page.getByRole('heading', { name: 'Plans and prices' })).toBeVisible();
  });

  test('the website of a company can be seen as it was', async ({ page }) => {
    await page.goto('/#competitor-kaam');
    const stage = page.getByRole('region', { name: 'Their website today' });
    await expect(stage.locator('canvas')).toBeVisible();
    await expect(stage.getByText('Page 4 of 4')).toBeVisible();
    await expect(stage.locator('.rise-tag', { hasText: 'Growth' })).toContainText('$18', { timeout: 20_000 });

    await stage.getByRole('button', { name: 'Older page' }).click();
    await page.getByRole('button', { name: 'Older page' }).click();
    await expect(page.getByText('Page 2 of 4')).toBeVisible();
    await expect(page.locator('.rise-tag', { hasText: 'Growth' })).toContainText('$14', { timeout: 20_000 });
    await expect(page.getByText(/Added a careers link/).first()).toBeVisible();
  });

  test('your own company is compared with the others', async ({ page }) => {
    await page.goto('/#compare');
    await expect(page.getByText('Fieldnote starts at $13 a month.')).toBeVisible();
    await page.getByRole('button', { name: 'Edit your company' }).click();
    await page.getByLabel('Name').fill('Inkwell');
    await page.getByLabel('Cheapest paid plan, per month').fill('$2');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Inkwell starts at $2 a month, less than every competitor.')).toBeVisible();

    const missing = page.locator('.stand-missing');
    await expect(missing.getByText('Audit log')).toBeVisible();
    await page.getByLabel('You offer Audit log').check();
    await expect(missing.getByText('Audit log')).toBeHidden();
  });

  test('a watch word raises an alert when it appears', async ({ page }) => {
    await page.getByRole('button', { name: /^Alerts/ }).click();
    await page.getByRole('button', { name: 'Choose words to watch' }).click();
    await page.getByLabel('Word or phrase').fill('agency');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByText('"agency" is already on the list.')).toBeVisible();
    await page.getByLabel('Word or phrase').fill('customers will');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('button', { name: 'Stop watching free trial' }).click();
    await expect(page.getByRole('list', { name: 'Your watch words' }).getByRole('listitem')).toHaveText(['Agency', 'customers will']);
    await page.getByRole('group', { name: 'Ideas' }).getByRole('button', { name: 'refund' }).click();
    await expect(page.getByRole('list', { name: 'Your watch words' })).toContainText('refund');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Check ridgeline.example now' }).click();
    await expect(page.getByText('ridgeline.example changed', { exact: true })).toBeVisible();
    // The list of alerts refreshes every 20 seconds
    await page.getByRole('button', { name: /^Alerts/ }).click();
    await expect(page.getByText('"customers will" now appears on this page.')).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText('"Agency" now appears on this page.')).toBeVisible();
  });

  test('changes can be searched and downloaded', async ({ page }) => {
    await page.goto('/#changes');
    const items = page.locator('.day li');
    const all = await items.count();
    await page.getByLabel('Search changes').fill('plan');
    await expect(items).not.toHaveCount(all);
    const found = await items.count();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV' }).click();
    const text = readFileSync(await (await download).path(), 'utf8');
    expect(text.split('\r\n')).toHaveLength(found + 1);

    await page.getByLabel('Search changes').fill('zzz');
    await page.getByRole('button', { name: 'Show all changes' }).click();
    await expect(items).toHaveCount(all);
  });

  test('the theme is remembered', async ({ page }) => {
    await page.getByRole('button', { name: 'Switch between light and dark' }).click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  for (const [device, size] of Object.entries({ 'a phone': { width: 390, height: 844 }, 'a laptop': { width: 1366, height: 768 } })) {
    test(`nothing is cut off on ${device}`, async ({ page }) => {
      await page.setViewportSize(size);
      for (const view of ['overview', 'changes', 'compare', 'digest']) {
        await page.goto(`/#${view}`);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), view).toBe(true);
      }
    });
  }
});
