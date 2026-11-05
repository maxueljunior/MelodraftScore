import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const FIXTURE = 'tests/fixtures/search-fixture.musicxml';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

async function openScore(page: Page, file = FIXTURE): Promise<void> {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.locator('.score-page').first().locator('svg').first()).toBeVisible({ timeout: 60_000 });
}

const status = (page: Page) => page.getByRole('status');
const paletteCell = (page: Page, name: string) => page.locator('.palette-cell', { hasText: name }).first();

async function selectBars(page: Page, query: string): Promise<void> {
  await page.keyboard.press(`${MOD}+F`);
  await page.keyboard.type(query);
  await page.keyboard.press('Enter');
  await expect(status(page)).toContainText('Range selection');
}

async function searchPalette(page: Page, query: string): Promise<void> {
  if (await page.getByRole('button', { name: 'Search palettes' }).isVisible()) {
    await page.getByRole('button', { name: 'Search palettes' }).click();
  }
  await page.getByLabel('Search palettes').fill(query);
}

/** Waits for the edit to reach the rendered score. */
async function applyCell(page: Page, query: string, name: string): Promise<void> {
  await searchPalette(page, query);
  await paletteCell(page, name).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await expect(page.locator('.notice.is-error')).toBeHidden();
}

test('clicking selects a bar on that staff, and shift+click extends it', async ({ page }) => {
  await openScore(page);
  // Clicks land in the gap between staff lines, on no painted shape at all.
  const staffGap = (bar: number, staff: number) =>
    page.locator('.score-page[data-page="1"] .measure').nth(bar).evaluate((measure, staffIndex) => {
      const staves = Array.from(measure.children).filter((c) => c.classList.contains('staff'));
      const lines = Array.from(staves[staffIndex].children).filter((c) => c.tagName.toLowerCase() === 'path');
      const top = lines[0].getBoundingClientRect();
      const next = lines[1].getBoundingClientRect();
      return { x: top.left + top.width * 0.97, y: (top.top + next.top) / 2 };
    }, staff);

  let point = await staffGap(1, 1);
  await page.mouse.click(point.x, point.y);
  await expect(status(page)).toHaveText(/^Range selection; Start measure: 2;/);
  const staves = await page.evaluate(() => {
    const layer = document.querySelector('.layer.is-selected')!;
    const staff = layer.parentElement!;
    return Array.from(staff.parentElement!.children).filter((c) => c.classList.contains('staff')).indexOf(staff);
  });
  expect(staves).toBe(1);

  point = await staffGap(3, 1);
  await page.keyboard.down('Shift');
  await page.mouse.click(point.x, point.y);
  await page.keyboard.up('Shift');
  await expect(status(page)).toContainText('End measure: 4;');

  // Clicking away from any staff deselects.
  const box = await page.locator('.score-page[data-page="1"]').boundingBox();
  await page.mouse.click(box!.x + 8, box!.y + 8);
  await expect(status(page)).toHaveText('');
  await expect(page.locator('.selection-box')).toHaveCount(0);
});

test('palette search follows the real app', async ({ page }) => {
  await openScore(page);
  await page.getByRole('button', { name: 'Search palettes' }).click();
  await expect(page.getByText('Start typing to search all palettes')).toBeVisible();
  await expect(page.locator('.palette-cell')).toHaveCount(0);

  await page.getByLabel('Search palettes').fill('STACCATISSIMO');
  await expect(page.locator('.palette-cell')).toHaveCount(2);
  await expect(page.locator('.palette summary')).toHaveText(['Articulations']);

  await page.getByLabel('Search palettes').fill('dynamics');
  await expect(page.locator('.palette-cell')).toHaveCount(18);

  await page.getByLabel('Search palettes').fill('zzzz');
  await expect(page.locator('.side-panel').getByText('No results found')).toBeVisible();

  await page.getByLabel('Search palettes').press('Escape');
  await expect(page.getByRole('button', { name: 'Search palettes' })).toBeVisible();
  await expect(page.locator('.palette summary').first()).toHaveText('Clefs');
});

test('a palette result changes the score, and undo and redo bring it back', async ({ page }) => {
  await openScore(page);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await selectBars(page, '2');
  const scroll = await page.locator('.score-view').evaluate((el) => el.scrollTop);

  await searchPalette(page, 'forte');
  await paletteCell(page, 'mf (Mezzo-forte)').click();
  await expect(page.locator('.score-page[data-page="1"] .dynam')).toHaveCount(1);
  await expect(page.locator('nav .tab').nth(1)).toHaveText('*search-fixture.musicxml');
  // The selection and position survive the reload.
  await expect(status(page)).toContainText('Start measure: 2;');
  await expect(page.locator('.selection-box')).toHaveCount(1);
  expect(await page.locator('.score-view').evaluate((el) => el.scrollTop)).toBe(scroll);

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.score-page[data-page="1"] .dynam')).toHaveCount(0);
  await expect(page.locator('nav .tab').nth(1)).toHaveText('search-fixture.musicxml');

  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(page.locator('.score-page[data-page="1"] .dynam')).toHaveCount(1);

  await page.locator('.score-view').focus();
  await page.keyboard.press(`${MOD}+Z`);
  await expect(page.locator('.score-page[data-page="1"] .dynam')).toHaveCount(0);
});

test('palettes ask for a selection first', async ({ page }) => {
  await openScore(page);
  await searchPalette(page, 'forte');
  await paletteCell(page, 'f (Forte)').click();
  await expect(page.locator('.notice.is-error')).toHaveText('Select one or more measures first.');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

test('a rehearsal mark added from a palette can be found by Find / Go to', async ({ page }) => {
  await openScore(page);
  await selectBars(page, '4');
  await applyCell(page, 'rehearsal', 'Rehearsal mark');
  await page.keyboard.press(`${MOD}+F`);
  await page.keyboard.type('c');
  await expect(status(page)).toHaveText(/^Rehearsal mark: C; Measure: 4;/);
});

test('instrument search adds a real part to the score', async ({ page }) => {
  await openScore(page);
  await page.getByRole('button', { name: 'Instruments' }).click();
  await expect(page.locator('.part-list li')).toHaveText(['Flute', 'Cello']);

  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.pick-list li')).toHaveCount(616);

  await dialog.getByLabel('Search instruments').fill('zzzz');
  await expect(dialog.getByText('No results found')).toBeVisible();
  await dialog.getByLabel('Search instruments').fill('PIANO');
  const first = dialog.locator('.pick-list li').first();
  await expect(first).toContainText('Piano');
  await first.getByRole('button').click();

  await expect(page.locator('.part-list li')).toHaveText(['Flute', 'Cello', 'Piano']);
  await expect(page.locator('.score-page[data-page="1"] .measure').first().locator('> .staff')).toHaveCount(4);
  await page.keyboard.press(`${MOD}+F`);
  await page.keyboard.type('40');
  await expect(status(page)).toContainText('Start measure: 40;');

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.part-list li')).toHaveText(['Flute', 'Cello']);
});

test('template search opens a new score from a real template', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New score' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.pick-list li')).toHaveCount(41);
  await dialog.getByLabel('Search templates').fill('choral');
  const choral = await dialog.locator('.pick-list li').count();
  expect(choral).toBeGreaterThan(1);
  await dialog.getByLabel('Search templates').fill('zzzz');
  await expect(dialog.getByText('No results found')).toBeVisible();

  await dialog.getByLabel('Search templates').fill('satb');
  await dialog.locator('.pick-list li').first().getByRole('button').click();
  await expect(page.locator('.score-page').first().locator('svg').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.notice.is-error')).toBeHidden();
  await page.getByRole('button', { name: 'Instruments' }).click();
  await expect(page.locator('.part-list li')).toHaveCount(4);
});

test('saving downloads the edited score, which opens again', async ({ page }) => {
  await openScore(page);
  await selectBars(page, '2-3');
  await applyCell(page, 'forte', 'mf (Mezzo-forte)');

  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save' }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe('search-fixture.musicxml');
  const path = await download.path();
  await expect(page.locator('nav .tab').nth(1)).toHaveText('search-fixture.musicxml');

  await page.reload();
  await page.locator('input[type=file]').setInputFiles({ name: 'saved.musicxml', mimeType: 'application/xml', buffer: readFileSync(path) });
  await expect(page.locator('.score-page[data-page="1"] .dynam')).toHaveCount(1, { timeout: 60_000 });
});

/** Writes a score using every kind of edit, for checking in the real app. */
test('every kind of edit, exported for the real app', async ({ page }) => {
  await openScore(page);
  const steps: [string, string, string][] = [
    ['2', 'forte', 'mf (Mezzo-forte)'],
    ['3', 'forte', 'f (Forte)'],
    ['4', 'staccato above', 'Staccato above'],
    ['5', 'marcato', 'Marcato above'],
    ['7', 'tenuto', 'Tenuto above'],
    ['8', 'up bow', 'Up bow'],
    ['9-10', 'slur', 'Slur'],
    ['14', 'alto clef', 'Alto clef'],
    ['15', 'G major', 'G major / E minor'],
    ['16', 'allegro', 'Allegro'],
    ['19', 'staff text', 'Staff text'],
    ['20', 'pizz', 'Pizzicato'],
    ['21', 'rehearsal', 'Rehearsal mark'],
    ['22', 'final barline', 'Final barline'],
    ['25-26', 'repeat sign', 'Left (start) repeat sign'],
    ['29', 'double barline', 'Double barline'],
  ];
  for (const [bars, query, name] of steps) {
    await selectBars(page, bars);
    await searchPalette(page, query);
    await paletteCell(page, name).click();
    await expect(page.locator('.notice.is-error')).toBeHidden();
    await expect(status(page)).toContainText('Range selection');
    await page.getByLabel('Search palettes').press('Escape');
    await page.waitForTimeout(150);
  }
  await page.getByRole('button', { name: 'Instruments' }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Search instruments').fill('Horn');
  await page.getByRole('dialog').locator('.pick-list button', { hasText: 'Horn' }).first().click();
  await expect(page.locator('.part-list li')).toHaveCount(3);
  await page.getByRole('button', { name: 'Palettes' }).click();

  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save' }).click();
  const download = await pending;
  mkdirSync('test-results', { recursive: true });
  writeFileSync('test-results/edited.musicxml', readFileSync(await download.path()));
});
