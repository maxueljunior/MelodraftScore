import { existsSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { ORACLE, ORACLE_PAGE_STARTS } from '../fixtures/oracle';

const FIXTURE = 'tests/fixtures/search-fixture.musicxml';
const FIXTURE_MSCZ = 'tests/fixtures/search-fixture.mscz';
const FIXTURE_ROUNDTRIP = 'tests/fixtures/search-fixture.roundtrip.musicxml';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

async function openScore(page: Page, file: string): Promise<void> {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.locator('.score-page').first().locator('svg').first()).toBeVisible({ timeout: 60_000 });
}

const status = (page: Page) => page.getByRole('status');
const find = (page: Page) => page.getByLabel('Find / Go to:');
const view = (page: Page) => page.locator('.score-view');

async function type(page: Page, query: string): Promise<void> {
  await page.keyboard.press(`${MOD}+F`);
  if (query) await page.keyboard.type(query);
  else await page.keyboard.press('Backspace');
}

/** Whether a selected element sits fully inside the scrolled view. */
async function isInView(page: Page, selector: string): Promise<boolean> {
  return page.evaluate((sel) => {
    const item = document.querySelector(sel)?.getBoundingClientRect();
    const box = document.querySelector('.score-view')!.getBoundingClientRect();
    return !!item && item.left >= box.left && item.right <= box.right && item.top >= box.top && item.bottom <= box.bottom;
  }, selector);
}

for (const [label, file] of [
  ['MusicXML', FIXTURE],
  ['native .mscz', FIXTURE_MSCZ],
  ['MusicXML exported by the real app', FIXTURE_ROUNDTRIP],
] as const) {
  test(`every query matches MuseScore Studio 4.7.6 (${label})`, async ({ page }) => {
    await openScore(page, file);
    await expect(page.locator('.score-page')).toHaveCount(4);

    const results: { query: string; actual: string; expected: string }[] = [];
    for (const row of ORACLE) {
      await type(page, row.query);
      const expected = row.deviation?.expected ?? row.status;
      await expect.poll(() => status(page).textContent()).toBe(expected);
      results.push({ query: row.query, actual: (await status(page).textContent()) ?? '', expected });
    }
    expect(results.filter((result) => result.actual !== result.expected)).toEqual([]);
  });
}

test('search runs per keystroke and clears the selection on no match', async ({ page }) => {
  await openScore(page, FIXTURE);
  await page.keyboard.press(`${MOD}+F`);
  await page.keyboard.type('1');
  await expect(status(page)).toContainText('Start measure: 1;');
  await page.keyboard.type('2');
  await expect(status(page)).toContainText('Start measure: 12;');
  await page.keyboard.type('x');
  await expect(status(page)).toHaveText('');
  await expect(page.locator('.selection-box')).toHaveCount(0);
});

test('bar lifecycle matches the real app', async ({ page }) => {
  await openScore(page, FIXTURE);
  const bar = page.getByRole('search');
  await expect(bar).toBeHidden();

  await page.keyboard.press(`${MOD}+F`);
  await expect(bar).toBeVisible();
  await expect(find(page)).toBeFocused();

  await page.keyboard.type('12');
  await expect(status(page)).toContainText('Start measure: 12;');

  // Enter closes, keeps the selection and returns focus to the score.
  await page.keyboard.press('Enter');
  await expect(bar).toBeHidden();
  await expect(view(page)).toBeFocused();
  await expect(status(page)).toContainText('Start measure: 12;');
  await expect(page.locator('.selection-box')).toHaveCount(1);

  // Reopening keeps the text, selected, so typing replaces it.
  await page.keyboard.press(`${MOD}+F`);
  await expect(find(page)).toHaveValue('12');
  const selected = await find(page).evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd]);
  expect(selected).toEqual([0, 2]);
  await page.keyboard.type('7');
  await expect(find(page)).toHaveValue('7');
  await expect(status(page)).toContainText('Start measure: 7;');

  // Escape closes the same way, and so does the close button.
  await page.keyboard.press('Escape');
  await expect(bar).toBeHidden();
  await expect(status(page)).toContainText('Start measure: 7;');

  await page.keyboard.press(`${MOD}+F`);
  await page.getByRole('button', { name: 'Close search' }).click();
  await expect(bar).toBeHidden();
  await expect(view(page)).toBeFocused();

  // Tab order is the input, then the close button.
  await page.keyboard.press(`${MOD}+F`);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Close search' })).toBeFocused();
});

test('selection appearance matches the real app', async ({ page }) => {
  await openScore(page, FIXTURE);

  // 3-7 crosses a system break: one box per system, first staff only, mark included.
  await type(page, '3-7');
  await expect(page.locator('.selection-box')).toHaveCount(2);
  await expect(page.locator('.reh.is-selected')).toHaveCount(1);
  const staffCheck = await page.evaluate(() =>
    Array.from(document.querySelectorAll('.layer.is-selected')).map((layer) => {
      const staff = layer.parentElement!;
      const staves = Array.from(staff.parentElement!.children).filter((child) => child.classList.contains('staff'));
      return staves.indexOf(staff);
    }),
  );
  expect(staffCheck).toHaveLength(5);
  expect(new Set(staffCheck)).toEqual(new Set([0]));

  // A rehearsal mark is highlighted on its own.
  await type(page, 'bridge');
  await expect(page.locator('.selection-box')).toHaveCount(0);
  await expect(page.locator('.is-selected')).toHaveCount(1);
  await expect(page.locator('.reh.is-selected')).toContainText('Bridge');

  // A page is selected with no visible highlight.
  await type(page, 'p2');
  await expect(status(page)).toHaveText('Page');
  await expect(page.locator('.selection-box, .is-selected')).toHaveCount(0);
});

test('pans to the target and leaves a visible one alone', async ({ page }) => {
  await openScore(page, FIXTURE);
  const scroll = () => view(page).evaluate((el) => ({ x: el.scrollLeft, y: el.scrollTop }));
  await page.setViewportSize({ width: 1000, height: 640 });

  await type(page, '1');
  await expect(status(page)).toContainText('Start measure: 1;');
  await expect.poll(() => isInView(page, '.selection-box')).toBe(true);
  const before = await scroll();

  // Measure 2 sits on the same system, already on screen: nothing moves.
  await type(page, '2');
  await expect(status(page)).toContainText('Start measure: 2;');
  await expect.poll(scroll).toEqual(before);

  // p1 is already on screen, so it must not move the view either.
  await type(page, 'p1');
  await expect(status(page)).toHaveText('Page');
  await expect.poll(scroll).toEqual(before);

  // A jump to an off-screen page lands on that page's left edge.
  for (const [index, start] of ORACLE_PAGE_STARTS.entries()) {
    if (index > 0) {
      await type(page, `p${index + 1}`);
      await expect(status(page)).toHaveText('Page');
      await expect
        .poll(() => view(page).evaluate((el) => el.scrollLeft))
        .toBe(24 + index * (840 + 24));
    }

    await type(page, String(start));
    await expect.poll(() => isInView(page, '.selection-box')).toBe(true);
    const box = page.locator(`.score-page[data-page="${index + 1}"] .selection-box`);
    await expect(box).toHaveCount(1);
    await expect(page.locator(`.score-page[data-page="${index}"] .selection-box`)).toHaveCount(0);
  }

  await type(page, 'coda');
  await expect(status(page)).toContainText('Rehearsal mark: Coda');
  await expect.poll(() => isInView(page, '.reh.is-selected')).toBe(true);
});

test('zoom keeps go-to working', async ({ page }) => {
  await openScore(page, FIXTURE);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.locator('.zoom-label')).toHaveText('150%');
  await type(page, '30');
  await expect.poll(() => isInView(page, '.selection-box')).toBe(true);
});

test('the browser find shortcut is only taken over with a score open', async ({ page }) => {
  await page.goto('/');
  const prevented = await page.evaluate(() => {
    const event = new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, metaKey: true, bubbles: true, cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(false);
  await expect(page.getByRole('search')).toBeHidden();
});

test('recent scores search filters by name', async ({ page }) => {
  await openScore(page, FIXTURE);
  await page.getByRole('button', { name: 'Home' }).click();
  const list = page.locator('.score-list li');
  await expect(list).toHaveCount(1);

  const search = page.getByLabel('Search recent scores');
  await search.fill('FIXTURE');
  await expect(list).toHaveCount(1);
  await search.fill('nothing like this');
  await expect(list).toHaveCount(0);
  await expect(page.locator('.home-page').getByText('No results found')).toBeVisible();
  await search.fill('');
  await list.first().getByRole('button').first().click();
  await expect(page.locator('.score-page').first().locator('svg').first()).toBeVisible();
});

test('shortcuts search matches code, title and keys', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shortcuts' }).click();
  const search = page.getByLabel('Search shortcuts');
  const rows = page.locator('.shortcut-list li');
  await expect(rows).toHaveCount(19);
  await search.fill('zoomin');
  await expect(rows).toHaveCount(1);
  await search.fill('go to');
  await expect(rows).toHaveCount(1);
  await search.fill('xyz');
  await expect(rows).toHaveCount(0);
  await expect(page.getByRole('dialog').getByText('No results found')).toBeVisible();
});

test('a broken file reports an error and leaves the app usable', async ({ page }) => {
  await page.goto('/');
  const input = page.locator('input[type=file]');
  await input.setInputFiles({ name: 'broken.mscz', mimeType: 'application/octet-stream', buffer: Buffer.from('not a zip') });
  await expect(page.locator('.notice.is-error')).toContainText('Could not open broken.mscz');
  await input.setInputFiles(FIXTURE);
  await expect(page.locator('.score-page')).toHaveCount(4, { timeout: 60_000 });
  await expect(page.locator('.notice.is-error')).toBeHidden();
});

const BIG_SCORE = 'C:/Program Files/MuseScore 4/autobotscripts/data/Big_Score.mscz';
/** From the real app's `-o Big_Score.mpos`: 216 measures on 27 pages of 8. */
const BIG_SCORE_MEASURES = 216;
const BIG_SCORE_PAGES = 27;

test('a large real score paginates like the real app and every measure is reachable', async ({ page }) => {
  test.skip(!existsSync(BIG_SCORE), 'Needs a local install of the app');
  test.setTimeout(240_000);
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(BIG_SCORE);
  await expect(page.locator('.score-page').first().locator('svg').first()).toBeVisible({ timeout: 200_000 });
  await expect(page.locator('.score-page')).toHaveCount(BIG_SCORE_PAGES);
  await expect(page.locator('.notice')).toBeHidden();

  for (const [measure, pageNumber] of [[1, 1], [8, 1], [9, 2], [209, 27], [BIG_SCORE_MEASURES, BIG_SCORE_PAGES]]) {
    await type(page, String(measure));
    await expect(status(page)).toContainText(`Start measure: ${measure};`);
    await expect(page.locator(`.score-page[data-page="${pageNumber}"] .selection-box`)).toHaveCount(1, { timeout: 30_000 });
    await expect.poll(() => isInView(page, '.selection-box'), { timeout: 30_000 }).toBe(true);
  }

  await type(page, String(BIG_SCORE_MEASURES + 1));
  await expect(status(page)).toHaveText('');
  await type(page, `p${BIG_SCORE_PAGES}`);
  await expect(status(page)).toHaveText('Page');
  await type(page, `p${BIG_SCORE_PAGES + 1}`);
  await expect(status(page)).toHaveText('');
});
