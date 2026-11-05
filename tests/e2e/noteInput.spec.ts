import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const BASE = 'tests/fixtures/note-input/base.musicxml';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

async function openScore(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(BASE);
  await expect(page.locator('.score-page').first().locator('svg').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.score-page[data-page="1"] .measure').first()).toBeVisible();
}

const status = (page: Page) => page.getByRole('status');
const firstBar = (page: Page) => page.locator('.score-page[data-page="1"] .measure').first();

/** Saves, and returns the notes of one bar as `C5 quarter` strings. */
async function savedBar(page: Page, index: number): Promise<string[]> {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save' }).click();
  const xml = readFileSync(await (await pending).path(), 'utf8');
  return page.evaluate(
    ({ xml, index }) => {
      const doc = new DOMParser().parseFromString(xml, 'application/xml');
      const bar = doc.getElementsByTagName('measure')[index];
      return Array.from(bar.getElementsByTagName('note')).map((note) => {
        const text = (name: string): string => note.getElementsByTagName(name)[0]?.textContent ?? '';
        const what = note.getElementsByTagName('rest').length ? 'r' : `${text('step')}${text('octave')}`;
        return `${what} ${text('type')}`.trim();
      });
    },
    { xml, index },
  );
}

test('types notes with the keyboard and draws them', async ({ page }) => {
  await openScore(page);
  await page.keyboard.press('n');
  await expect(status(page)).toContainText('Note input; Measure: 1');
  await expect(page.locator('.input-cursor')).toHaveCount(1);

  for (const key of ['5', 'c', 'd', 'e', 'f']) await page.keyboard.press(key);
  await expect(firstBar(page).locator('.note')).toHaveCount(4);
  await expect(status(page)).toContainText('Measure: 2');

  expect(await savedBar(page, 0)).toEqual(['C5 quarter', 'D5 quarter', 'E5 quarter', 'F5 quarter']);
});

test('keeps every key when typing faster than the score redraws', async ({ page }) => {
  await openScore(page);
  await page.keyboard.press('n');
  await page.keyboard.type('5cdefgabc', { delay: 0 });
  await expect(status(page)).toContainText('Measure: 3');
  await expect(page.locator('.score-page[data-page="1"] .measure').nth(1).locator('.note')).toHaveCount(4);
  // Each note takes the octave closest to the one before.
  expect(await savedBar(page, 1)).toEqual(['G5 quarter', 'A5 quarter', 'B5 quarter', 'C6 quarter']);
});

test('undo removes the last note and puts the cursor back', async ({ page }) => {
  await openScore(page);
  await page.keyboard.press('n');
  for (const key of ['5', 'c', 'd']) await page.keyboard.press(key);
  await expect(firstBar(page).locator('.note')).toHaveCount(2);
  await page.keyboard.press(`${MOD}+Z`);
  await expect(firstBar(page).locator('.note')).toHaveCount(1);
  await page.keyboard.press('e');
  await expect(firstBar(page).locator('.note')).toHaveCount(2);
  expect(await savedBar(page, 0)).toEqual(['C5 quarter', 'E5 quarter', 'r half']);
});

test('the toolbar shows and sets the input state', async ({ page }) => {
  await openScore(page);
  const toolbar = page.getByRole('toolbar', { name: 'Note input' });
  const quarter = toolbar.getByRole('button', { name: /^Quarter note/ });
  const half = toolbar.getByRole('button', { name: /^Half note/ });
  await expect(quarter).toBeDisabled();

  await toolbar.getByRole('button', { name: 'Note input' }).click();
  await expect(quarter).toHaveClass(/is-active/);
  await half.click();
  await expect(half).toHaveClass(/is-active/);
  await expect(quarter).not.toHaveClass(/is-active/);

  // Focus returned to the score, so typing still enters notes.
  await page.keyboard.press('c');
  await expect(firstBar(page).locator('.note')).toHaveCount(1);
  expect(await savedBar(page, 0)).toEqual(['C5 half', 'r half']);
});

test('Ctrl+3 makes a triplet, and the toolbar menu makes the others', async ({ page }) => {
  await openScore(page);
  await page.keyboard.press('n');
  for (const key of ['5', `${MOD}+3`]) await page.keyboard.press(key);
  await expect(status(page)).toContainText('Duration: eighth');
  for (const key of ['c', 'd', 'e']) await page.keyboard.press(key);
  await expect(firstBar(page).locator('.note')).toHaveCount(3);
  await expect(firstBar(page).locator('.tuplet')).toHaveCount(1);

  await page.keyboard.press('5');
  await page.getByRole('toolbar', { name: 'Note input' }).getByRole('combobox', { name: 'Tuplet' }).selectOption({ label: `Quintuplet (${MOD === 'Meta' ? 'Cmd' : 'Ctrl'}+5)` });
  await expect(status(page)).toContainText('Duration: 16th');
  await page.keyboard.press('f');
  await expect(firstBar(page).locator('.tuplet')).toHaveCount(2);
  expect(await savedBar(page, 0)).toEqual(['C5 eighth', 'D5 eighth', 'E5 eighth', 'F5 16th', 'r 16th', 'r 16th', 'r 16th', 'r 16th', 'r half']);
});

test('letters in the search field stay text, and Find ends note input', async ({ page }) => {
  await openScore(page);
  await page.keyboard.press('n');
  await page.keyboard.press(`${MOD}+F`);
  await page.keyboard.type('3');
  await expect(page.getByRole('textbox').or(page.getByRole('searchbox')).first()).toHaveValue('3');
  await expect(status(page)).toContainText('Range selection');
  await expect(page.locator('.input-cursor')).toHaveCount(0);
});

test('Delete clears the selected bar to a full-bar rest', async ({ page }) => {
  await openScore(page);
  await page.keyboard.press('n');
  for (const key of ['5', 'c', 'd']) await page.keyboard.press(key);
  await expect(firstBar(page).locator('.note')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await page.keyboard.press(`${MOD}+F`);
  await page.keyboard.type('1');
  await page.keyboard.press('Enter');
  await expect(status(page)).toContainText('Range selection');
  // The bar closes just after Enter, and until then Delete belongs to its text field.
  await expect(page.getByRole('search')).toBeHidden();
  await page.keyboard.press('Delete');
  await expect(firstBar(page).locator('.note')).toHaveCount(0);
  await expect(firstBar(page).locator('.mRest')).toHaveCount(1);
});

test('a click in note input enters the note at that position', async ({ page }) => {
  await openScore(page);
  await page.keyboard.press('n');
  await page.keyboard.press('5');
  // The third staff line from the top, on the bar's only rest.
  const point = await firstBar(page).evaluate((measure) => {
    const staff = Array.from(measure.children).find((child) => child.classList.contains('staff'))!;
    const lines = Array.from(staff.children).filter((child) => child.tagName.toLowerCase() === 'path');
    const middle = lines[2].getBoundingClientRect();
    return { x: middle.left + middle.width / 2, y: middle.top + middle.height / 2 };
  });
  await page.mouse.click(point.x, point.y);
  await expect(firstBar(page).locator('.note')).toHaveCount(1);
  expect(await savedBar(page, 0)).toEqual(['B4 quarter', 'r quarter', 'r half']);
});

test('the cursor sits on the right voice after entering a second one', async ({ page }) => {
  await openScore(page);
  await page.keyboard.press('n');
  for (const key of ['5', 'c', 'd', 'e', 'f', 'ArrowLeft', 'ArrowLeft']) await page.keyboard.press(key);
  await page.keyboard.press(`${MOD}+Alt+2`);
  await expect(status(page)).toContainText('Voice: 2');
  await page.keyboard.press('g');
  await expect(firstBar(page).locator('.note')).toHaveCount(5);
  await expect(firstBar(page).locator('.layer')).toHaveCount(2);
  await expect(page.locator('.input-cursor')).toHaveCount(1);
});

test('a score that opens view-only has no note input', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'view.mei',
    mimeType: 'application/xml',
    buffer: Buffer.from(
      '<mei xmlns="http://www.music-encoding.org/ns/mei" meiversion="5.0"><music><body><mdiv><score><scoreDef><staffGrp><staffDef n="1" lines="5" clef.shape="G" clef.line="2"/></staffGrp></scoreDef><section><measure n="1"><staff n="1"><layer n="1"><note pname="c" oct="4" dur="1"/></layer></staff></measure></section></score></mdiv></body></music></mei>',
    ),
  });
  await expect(page.locator('.score-page').first().locator('svg').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('toolbar', { name: 'Note input' })).toBeHidden();
  await page.keyboard.press('n');
  await expect(page.locator('.notice.is-error')).toContainText('view');
});
