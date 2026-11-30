import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const pw = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const root = 'http://127.0.0.1:4179/tests/mobile/fixture.html';
const widths = [320, 375, 430];
const artifacts = 'mobile-smoke-artifacts';
await mkdir(artifacts, { recursive: true });
async function fits(page, label) {
  const size = await page.evaluate(() => ({ width: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth }));
  assert.ok(size.scroll <= size.width + 1, label + ': horizontal overflow ' + JSON.stringify(size));
}
async function touch(locator, label, minWidth = 44) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  assert.ok(box && box.height >= 43.5 && box.width >= minWidth - 0.5, label + ': touch target ' + JSON.stringify(box));
}
async function font(locator) {
  assert.ok(await locator.evaluate(el => parseFloat(getComputedStyle(el).fontSize)) >= 16, 'input could trigger Safari focus zoom');
}
async function selectRoutine(page) {
  await page.getByRole('radio', { name: /Day 1/ }).click();
  await page.getByRole('radio', { name: 'Good', exact: true }).click();
}

for (const engine of ['chromium', 'webkit']) {
  const browser = await pw[engine].launch({ headless: true });
  for (const width of widths) {
    const ctx = await browser.newContext({ viewport: { width, height: width === 320 ? 568 : 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    try {
      console.log(engine + ' ' + width + 'px: guided session');
      await page.goto(root);
      await selectRoutine(page);
      const first = page.getByRole('button', { name: 'Log Bench Press Top 1' });
      await first.waitFor();
      await fits(page, 'guided');
      await font(page.getByLabel('Bench Press Top 1 actual reps'));
      await touch(first, 'log');
      for (const label of ['No more reps', 'One more rep', 'Two more reps', 'Three more reps', 'Four or more reps']) {
        await touch(page.getByRole('button', { name: label, exact: true }), label);
      }
      await page.getByRole('button', { name: 'Two more reps', exact: true }).tap();
      await first.tap();
      await page.getByRole('timer').waitFor();
      await page.getByRole('button', { name: 'Log Bench Press Back-off 1' }).waitFor();
      await fits(page, 'rest and next');
      await page.getByRole('button', { name: 'Skip rest' }).tap();
      await page.getByRole('button', { name: 'Log Bench Press Back-off 1' }).tap();
      await page.getByRole('button', { name: 'Log Lateral Raise Set 1' }).waitFor();
      await page.getByRole('button', { name: 'Skip rest' }).tap();
      await page.getByRole('button', { name: 'Log Lateral Raise Set 1' }).tap();
      await page.getByRole('button', { name: 'Log Hammer Curl Set 1' }).waitFor();
      assert.equal(await page.getByRole('timer').count(), 0, 'rest must not start between partners');
      await page.getByRole('button', { name: 'Log Hammer Curl Set 1' }).tap();
      await page.getByRole('timer').waitFor();
      await page.getByRole('button', { name: 'All sets' }).tap();
      await fits(page, 'all sets/supersets');
      assert.equal(await page.getByRole('button', { name: 'Two more reps', exact: true }).first().getAttribute('aria-pressed'), 'true');
      await touch(page.getByRole('button', { name: 'Two more reps', exact: true }).nth(2), 'superset RIR');
      await page.reload();
      await page.getByRole('button', { name: 'All sets' }).tap();
      assert.equal(await page.getByRole('button', { name: 'Two more reps', exact: true }).first().getAttribute('aria-pressed'), 'true');
      console.log(engine + ' ' + width + 'px: routine editor');
      await page.getByRole('button', { name: 'SETTINGS', exact: true }).tap();
      await page.getByRole('button', { name: /Upper Push.*exercises/ }).tap();
      await fits(page, 'routine editor');
      await page.getByRole('button', { name: 'Edit Bench Press' }).tap();
      await font(page.getByLabel('Weight increment'));
      await page.getByLabel('Weight increment').fill('2.5');
      await page.getByRole('button', { name: 'Save', exact: true }).tap();
      await page.getByText('Weight increment: 2.5 lbs').waitFor();
      await page.getByRole('button', { name: 'Reorder' }).tap();
      await fits(page, 'reorder');
      await page.getByRole('button', { name: 'Move block 2 up' }).tap();
      await page.getByRole('button', { name: 'Done', exact: true }).tap();
      console.log(engine + ' ' + width + 'px: import preview');
      await page.getByRole('button', { name: 'Paste Workout' }).tap();
      await page.getByRole('button', { name: 'Load example' }).tap();
      await font(page.getByLabel('Workout text'));
      await page.getByRole('button', { name: 'Review workout' }).tap();
      await fits(page, 'paste preview');
      await page.getByRole('radio', { name: /Replace this tier/ }).tap();
      await page.getByRole('button', { name: 'Import workout', exact: true }).tap();
      const confirm = page.getByRole('button', { name: 'Confirm import' });
      await confirm.waitFor();
      await fits(page, 'import dialog');
      await touch(confirm, 'confirm import');
      await page.getByRole('button', { name: 'Cancel', exact: true }).tap();
      console.log(engine + ' ' + width + 'px: progression coach');
      await page.goto(root + '?screen=coach');
      // Resume state can retain the previous day/tier after navigating.
      if (!(await page.getByText('Progression coach', { exact: true }).isVisible())) {
        const day = page.getByRole('radio', { name: /Day 1/ });
        await day.waitFor();
        if (await day.getAttribute('aria-checked') !== 'true') await day.click();
        const tier = page.getByRole('radio', { name: 'Good', exact: true });
        if (await tier.getAttribute('aria-checked') !== 'true') await tier.click();
      }
      await page.getByText('Progression coach', { exact: true }).waitFor();
      await fits(page, 'coach');
      const review = page.getByRole('button', { name: 'Review change', exact: true }).first();
      await review.tap();
      await touch(page.getByRole('button', { name: 'Apply target' }), 'coach confirmation');
      await page.getByRole('button', { name: 'Cancel', exact: true }).tap();
      assert.deepEqual(errors, [], 'browser errors');
      console.log(engine + ' ' + width + 'px passed');
    } catch (error) {
      await page.screenshot({ path: artifacts + '/' + engine + '-' + width + '.png', fullPage: true }).catch(() => {});
      throw error;
    } finally { await ctx.close(); }
  }
  await browser.close();
}
