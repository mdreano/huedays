const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T12:00:00+01:00') });
  await page.goto('/');
});

const day = page => page.locator('#month button.selected');
const goal = page => page.locator('#goals button').first();
const value = page => page.evaluate(() =>
  JSON.parse(localStorage.getItem('habit-pixels') || '{"log":{}}').log['2027-01-01']?.[1] || 0);

for (const target of ['day', 'goal']) {
  test(`${target}: double-click counts both clicks`, async ({ page }) => {
    const button = target === 'day' ? day(page) : goal(page);
    await button.dblclick({ delay: 50 });
    expect(await value(page)).toBe(2);
  });

  test(`${target}: every rapid click cycles and undo restores it`, async ({ page }) => {
    const button = target === 'day' ? day(page) : goal(page);
    for (const level of [1, 2, 3, 0, 1]) {
      await button.click({ delay: 0 });
      expect(await value(page)).toBe(level);
    }
    await page.getByRole('button', { name: '↶ Undo' }).click();
    expect(await value(page)).toBe(0);
    await page.reload();
    expect(await value(page)).toBe(0);
  });

  test(`${target}: a render during a press must not swallow the click`, async ({ page }) => {
    const button = target === 'day' ? day(page) : goal(page);
    const box = await button.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.evaluate(() => render());
    await page.mouse.up();
    expect(await value(page)).toBe(1);
  });
}

test('touch taps cycle calendar and goal colors', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'touch', 'Requires a touch screen');
  await day(page).tap();
  expect(await value(page)).toBe(1);
  await goal(page).tap();
  expect(await value(page)).toBe(2);
  await day(page).tap();
  expect(await value(page)).toBe(3);
});

test('custom palette wraps; week edits and year opens without changing history', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('habit-pixels', JSON.stringify({
      goals: [{ id: 1, name: 'Piano', emoji: '🎹', colors: ['#123456', '#abcdef'] }],
      log: {},
    }));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Week', exact: true }).click();
  for (const level of [1, 2, 0]) {
    await day(page).click();
    expect(await value(page)).toBe(level);
  }
  await page.getByRole('button', { name: 'Year', exact: true }).click();
  await expect(page.locator('#month button')).toHaveCount(365);
  await day(page).click();
  await expect(page.locator('#month')).toHaveClass('month');
  expect(await value(page)).toBe(0);
});

test('switching goals selects first, then calendar taps edit only that goal', async ({ page }) => {
  await page.locator('#goals button').nth(1).click();
  expect(await value(page)).toBe(0);
  await expect(day(page).locator('span')).toHaveText('💪');
  await day(page).click();
  const logged = await page.evaluate(() => JSON.parse(localStorage.getItem('habit-pixels')).log['2027-01-01']);
  expect(logged).toEqual({ 2: 1 });
});

test('future dates plan instead of logging; past dates select before cycling', async ({ page }) => {
  const future = page.locator('#month button').nth(1);
  await future.click();
  await future.click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('habit-pixels')).log)).toEqual({});
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('habit-pixels')).plans['2027-01-02'])).toEqual({ 1: true });
  await page.getByRole('button', { name: 'Previous month' }).click();
  const past = page.locator('#month button').nth(1);
  await past.click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('habit-pixels')).log)).toEqual({});
  await past.click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('habit-pixels')).log['2026-12-02'])).toEqual({ 1: 1 });
});

test('crossing midnight while open updates today without requiring a reload', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-01T23:59:59+01:00'));
  await page.reload();
  await page.clock.setFixedTime(new Date('2027-01-02T00:00:01+01:00'));
  await page.clock.runFor(60000);
  await expect(page.locator('#date')).toHaveValue('2027-01-02');
  await day(page).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('habit-pixels')).log['2027-01-02'])).toEqual({ 1: 1 });
});
