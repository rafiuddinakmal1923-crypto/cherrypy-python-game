// Smoke test (TASKS.md M11): login → pass level 1 → reload → progress kept →
// export report and code. Also checks AC-12 (no request leaves localhost) and
// that nothing logs a console error. Runs in Edge against `vite preview`.
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const ORIGIN = 'http://localhost:4174';
const STUDENT = { name: 'Smoke Test', school: 'MRSM Ujian', klass: '4 Ujian' };
const CODE = 'print("Nasi Lemak RM3")';

/** Replace the whole editor document (CodeMirror 6 auto-closes quotes, so typing is unreliable). */
async function setEditorCode(page, code) {
  await page.locator('.cm-content').waitFor();
  await page.evaluate((text) => {
    let n = document.querySelector('.cm-content').cmTile;
    while (n && !n.view) n = n.parent;
    if (!n) throw new Error('CodeMirror view not found');
    n.view.dispatch({ changes: { from: 0, to: n.view.state.doc.length, insert: text } });
  }, code);
  await expect(page.locator('.cm-content')).toContainText(code);
}

test('login, pass level 1, reload keeps progress, export report and code', async ({ page }) => {
  const requests = [];
  const consoleErrors = [];
  page.on('request', (r) => requests.push(r.url()));
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));

  // 1. Login (Python loads in the worker meanwhile).
  await page.goto('/');
  await expect(page.getByText('Python is ready.').first()).toBeVisible({ timeout: 90_000 });
  await page.getByLabel('Your name').fill(STUDENT.name);
  await page.getByLabel('School').fill(STUDENT.school);
  await page.getByLabel('Class').fill(STUDENT.klass);
  await page.getByRole('button', { name: 'Start coding' }).click();
  await expect(page).toHaveURL(/#\/map$/);
  await expect(page.getByText('0 / 48 stars')).toBeVisible();

  // 2. Level 1: write the solution, Run, watch Robo, Continue, pass dialog.
  await page.getByRole('link', { name: 'Continue level 1' }).click();
  await expect(page).toHaveURL(/#\/level\/1$/);
  await setEditorCode(page, CODE);
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  const dialog = page.getByRole('dialog');
  // The dialog never opens by itself: the student sees the run, then chooses Continue.
  const cont1 = page.getByRole('button', { name: 'Continue', exact: true });
  await expect(cont1).toBeVisible({ timeout: 60_000 });
  await expect(dialog).toHaveCount(0);
  await cont1.click();
  await expect(dialog.getByRole('heading', { name: 'Level 1 passed!' })).toBeVisible({ timeout: 60_000 });
  await expect(dialog.getByRole('img', { name: '2 of 3 stars' })).toBeVisible();
  await expect(dialog.getByText('Progress saved on this PC')).toBeVisible();

  // 3. Next level, back to the map, reload, progress is kept.
  await dialog.getByRole('button', { name: /Next level/ }).click();
  await expect(page).toHaveURL(/#\/level\/2$/);
  await page.goto('/#/map');
  await expect(page.getByText('2 / 48 stars')).toBeVisible();
  await page.reload();

  // After a reload the app asks who is coding; "Continue as" restores the student.
  const cont = page.getByRole('button', { name: `Continue as ${STUDENT.name}` });
  await expect(cont).toBeVisible();
  await cont.click();
  await expect(page).toHaveURL(/#\/map$/);
  await expect(page.getByText('2 / 48 stars')).toBeVisible();
  await expect(page.getByRole('link', { name: /^Level 1, .*passed, 2 of 3 stars/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Continue level 2' })).toBeVisible();

  // 4. Report card: download the report and the code.
  await page.getByRole('link', { name: 'Report card' }).click();
  await expect(page).toHaveURL(/#\/report$/);

  const [reportDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download report' }).click(),
  ]);
  expect(reportDl.suggestedFilename()).toMatch(/^CherryPy_.*\.html$/);
  const reportHtml = await readFile(await reportDl.path(), 'utf8');
  expect(reportHtml).toContain('<!DOCTYPE html>');
  expect(reportHtml).toContain(STUDENT.name);
  expect(reportHtml).not.toContain('<script');

  const [codeDl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download code (.py)' }).click(),
  ]);
  expect(codeDl.suggestedFilename()).toMatch(/\.py$/);
  const py = await readFile(await codeDl.path(), 'utf8');
  expect(py.split('\n')).toContain(CODE);

  // 5. AC-12 and a clean console.
  const outside = requests.filter((u) => !u.startsWith(ORIGIN + '/') && !/^(blob|data):/.test(u));
  expect(outside, 'requests that left localhost').toEqual([]);
  expect(consoleErrors, 'console errors').toEqual([]);
});
