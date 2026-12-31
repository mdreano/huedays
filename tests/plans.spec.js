const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T12:00:00+01:00') });
  await page.goto('/');
});

const data = page => page.evaluate(() => JSON.parse(localStorage.getItem('habit-pixels')));
const sunday = page => page.locator('[data-date="2027-01-03"]');
const chooseReading = page => page.locator('[data-goal="3"]').click();

test('future plan shows an unfilled emoji pixel; cancel and undo work', async ({ page }) => {
  await chooseReading(page);
  await sunday(page).click();
  expect(await data(page)).toBeNull();
  await sunday(page).click();
  await expect(sunday(page)).toHaveClass(/planned/);
  await expect(sunday(page).locator('span')).toHaveText('📖');
  expect((await data(page)).log).toEqual({});
  expect((await data(page)).plans).toEqual({ '2027-01-03': { 3: true } });
  const fill = await sunday(page).evaluate(node =>
    getComputedStyle(node, '::before').backgroundColor);
  const background = await page.locator('body').evaluate(node => getComputedStyle(node).backgroundColor);
  expect(fill).toBe(background);
  await sunday(page).click();
  await expect(sunday(page)).not.toHaveClass(/planned/);
  await page.getByRole('button', { name: '↶ Undo' }).click();
  await expect(sunday(page)).toHaveClass(/planned/);
  await page.reload();
  await chooseReading(page);
  await expect(sunday(page)).toHaveClass(/planned/);
  await expect(sunday(page).locator('span')).toHaveText('📖');
});

test('date arrival never completes plans; recording a result replaces the plan', async ({ page }) => {
  await chooseReading(page);
  await sunday(page).click();
  await sunday(page).click();
  await page.clock.setFixedTime(new Date('2027-01-03T12:00:00+01:00'));
  await page.clock.runFor(30000);
  await expect(page.locator('#date')).toHaveValue('2027-01-03');
  await expect(sunday(page)).toHaveClass(/planned/);
  expect((await data(page)).log).toEqual({});
  await sunday(page).click();
  await expect(sunday(page)).not.toHaveClass(/planned/);
  expect((await data(page)).log).toEqual({ '2027-01-03': { 3: 1 } });
  expect((await data(page)).plans).toBeUndefined();
  await page.getByRole('button', { name: '↶ Undo' }).click();
  await expect(sunday(page)).toHaveClass(/planned/);
  expect((await data(page)).log).toEqual({});
});

test('deleting a goal removes its plans and undo restores them', async ({ page }) => {
  await chooseReading(page);
  await sunday(page).click();
  await sunday(page).click();
  await page.getByRole('button', { name: '✎ Edit' }).click();
  await page.locator('[data-goal="3"]').click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  expect((await data(page)).plans).toBeUndefined();
  await page.getByRole('button', { name: '↶ Undo' }).click();
  expect((await data(page)).plans).toEqual({ '2027-01-03': { 3: true } });
});

test('plans survive backup restore; old backups still work and invalid plans are rejected', async ({ page }) => {
  await chooseReading(page);
  await sunday(page).click();
  await sunday(page).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save backup', exact: true }).click();
  const download = await downloading;
  const backup = await fs.readFile(await download.path());
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#file').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: backup });
  await expect(page.locator('#settings')).not.toBeVisible();
  expect((await data(page)).plans).toEqual({ '2027-01-03': { 3: true } });
  expect(await page.evaluate(() => {
    const old = defaults();
    return [isValid(old), isValid({ ...old, plans: { '2027-01-03': { 3: true } } }),
      isValid({ ...old, plans: { '2027-01-03': { 3: 'yes' } } }),
      isValid({ ...old, plans: { '2027-01-03': { 999: true } } })];
  })).toEqual([true, true, false, false]);
});

test('year plans open their month without completing and the date picker allows future dates', async ({ page }) => {
  await page.locator('#date').fill('2027-02-07');
  await page.locator('#date').press('Tab');
  await chooseReading(page);
  await page.locator('[data-date="2027-02-07"]').click();
  await page.getByRole('button', { name: 'Year', exact: true }).click();
  await expect(page.locator('[data-date="2027-02-07"]')).toHaveClass(/planned/);
  await page.locator('[data-date="2027-02-07"]').click();
  await expect(page.locator('#month')).toHaveClass('month');
  expect((await data(page)).log).toEqual({});
  await expect(page.locator('[data-date="2027-02-07"] span')).toHaveText('📖');
});
