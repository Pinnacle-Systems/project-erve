import assert from 'node:assert/strict';
import { jobId } from './factory-qa-fixtures.mjs';

const widths = [320, 360, 412];
const themes = ['light', 'dark'];
const task = '/factory-tasks/' + jobId;
const prepared = 'input[aria-label="Prepared M"]';

export async function factory(browser, state) {
  const { d, go, sees, capture, theme, check } = browser;
  await go('/factory-tasks');
  await sees('FIXTURE FIRST TASK');
  await d.waitFor(
    '[...document.querySelectorAll(".mobile-style-thumbnail img")].some(image => image.complete && image.naturalWidth > 0)',
  );
  await capture('active-tasks');
  await d.clickButton('Load more');
  await sees('FIXTURE ONLY');
  await d.clickButton('History');
  await sees('FIXTURE HISTORY');
  await capture('history');
  await go('/factory-tasks?search=NO-MATCH');
  await sees('No assigned tasks');
  await capture('empty-search');
  await go('/factory-tasks?view=confirmation');
  await sees('FIXTURE AWAITING CONFIRMATION');
  await capture('awaiting-confirmation');
  await go('/factory-tasks/fixture-confirmation#prepared');
  await sees('Entry is not available');
  await capture('prepared-locked');
  await d.clickButton('Review commercial terms');
  await check(
    'commercial terms must be acknowledged before confirming',
    '[...document.querySelectorAll("button")].find(button => button.innerText === "Confirm job order")?.disabled === true',
  );
  await capture('confirmation');

  for (const width of widths) {
    await d.viewport(width, 800, true);
    for (const mode of themes) {
      await theme(mode);
      await go(task + '#prepared');
      await d.waitFor('!!' + d.locator(prepared));
      await capture('prepared-' + mode + '-' + width);
    }
  }

  await d.viewport(320, 800, true);
  await go(task + '#production');
  await d.waitFor('document.activeElement.id === "production"');
  await capture('production-focus');
  await d.clickButton('Complete FINISHING');
  await d.fill('#production textarea', 'Fixture unsaved stage remark');
  await d.fill(prepared, '11');
  await d.clickButton('Review quantities');
  await capture('quantity-review');
  await d.clickButton('Save prepared quantities');
  await sees('Retry safely');
  await check('failed save retains the prepared quantity', d.locator(prepared) + '.value === "11"');
  await capture('failed-save');
  state.factoryMode = 'success';
  await d.clickButton('Retry safely');
  await sees('Prepared quantities saved');
  assert.equal(state.calls.length, 2);
  assert.ok(state.calls[0].key, 'Prepared save must use an idempotency key');
  assert.deepEqual(state.calls[0], state.calls[1], 'Retry must reuse the exact payload and key');
  await check(
    'save resets the quantity draft',
    'document.querySelector("#prepared").dataset.transactionDirty === "false"',
  );
  await check(
    'unrelated production draft stays dirty',
    'document.querySelector("#production").dataset.transactionDirty === "true"',
  );
  const tasksLink = d.locator('a[href="/factory-tasks"]') + '.click()';
  await d.evaluate(tasksLink);
  await sees('Leave this transaction?');
  await capture('unsaved-warning');
  await d.clickButton('Stay');
  await d.clickButton('Cancel action');
  await d.evaluate(tasksLink);
  await d.waitFor('location.pathname === "/factory-tasks"');

  await go(task + '#prepared');
  await d.waitFor('!!' + d.locator(prepared));
  await d.fill(prepared, '12');
  await d.clickButton('Review quantities');
  state.factoryMode = 'pending';
  await d.clickButton('Save prepared quantities');
  await d.evaluate(tasksLink);
  await sees('Wait for the save');
  await capture('pending-navigation');
  assert.equal(typeof state.releaseSave, 'function');
  state.releaseSave();
  await sees('Prepared quantities saved');
  await d.clickButton('Stay');

  state.factoryMode = 'stale';
  await d.fill(prepared, '13');
  await d.clickButton('Review quantities');
  await d.clickButton('Save prepared quantities');
  await sees('Refresh saved values');
  await d.clickButton('Refresh saved values');
  await check('refresh preserves the stale draft', d.locator(prepared) + '.value === "13"');
  await capture('stale-recovery');
  await d.clickButton('Discard draft and use refreshed values');
  await check(
    'explicit discard uses the authoritative quantity',
    d.locator(prepared) + '.value === "25"',
  );
}

export async function qa({ d, go, sees, capture, theme, check }) {
  await d.viewport(320, 800, true);
  await theme('dark');
  await go('/qa?formCode=PPM');
  await d.waitFor('!!document.querySelector(\'a[href^="/quality-work/"]\')');
  await sees('SIZE SET / PRE-PRODUCTION REPORT');
  await check(
    'PPM filter excludes sample activity',
    '!document.body.innerText.includes("PP Sample Approval")',
  );
  await d.waitFor(
    '[...document.querySelectorAll(".mobile-style-thumbnail img")].some(image => image.complete && image.naturalWidth > 0)',
  );
  await capture('ppm-queue');
  const target = await d.evaluate(
    'document.querySelector(\'a[href^="/quality-work/"]\').getAttribute("href")',
  );
  await go(target);
  await sees('Start PPM');
  await capture('ppm-start');
  await go('/quality-work/' + jobId + '/fixture-sample-activity');
  await sees('PP Sample Approval');
  await check(
    'sample start shows size and quantity',
    '!!' +
      d.locator('[aria-label="Sample size"]') +
      ' && !!' +
      d.locator('[aria-label="Sample quantity"]'),
  );
  await capture('sample-start');
  for (const filter of ['FAILED', 'RECONCILIATION_CONFLICT']) {
    await go('/qa?filter=' + filter);
    await sees('No Quality activities match this view');
    await capture('empty-' + filter.toLowerCase());
  }

  for (const width of widths) {
    await d.viewport(width, 800, true);
    for (const mode of themes) {
      await theme(mode);
      for (const form of ['ppm', 'inline', 'final']) {
        await go('/quality-executions/fixture-' + form);
        await sees('Save draft');
        await capture(form + '-' + mode + '-' + width);
      }
      await go('/qa/' + jobId + '?sessionId=fixture-sample-session&formId=fixture-sample-form');
      await sees('Save');
      await capture('sample-' + mode + '-' + width);
    }
  }
  await go('/quality-executions/fixture-ppm');
  await d.clickButton('Save draft');
  await sees('Fixture save unavailable');
  await capture('ppm-failed-save');
}

export async function distributor({ d, go, sees, capture, theme, check }) {
  const north = '?storeKey=S%3Anorth';
  const scoped = north + '&styleId=tee';
  for (const width of widths) {
    await d.viewport(width, 800, true);
    for (const mode of themes) {
      await theme(mode);
      await go('/dashboard');
      await sees('Report Sales');
      await capture('home-' + mode + '-' + width);
      await go('/distributor/inventory' + north);
      await sees('River tee');
      await capture('inventory-' + mode + '-' + width);
      await go('/distributor/sales' + scoped);
      await d.waitFor('!!document.querySelector("select")');
      await d.select('select', 'kid');
      await sees('Available for sale: 7');
      await capture('sale-' + mode + '-' + width);
    }
  }
  await go('/distributor/inventory');
  await sees('Fixture North Store');
  await sees('Fixture South Store');
  await capture('store-selection');
  await d.evaluate(d.locator('a[href$="?storeKey=S%3Asouth"]') + '.click()');
  await sees('Creek shirt');
  await capture('outright-inventory');
  await go('/distributor/history?tab=returns');
  await sees('FIXTURE-RETURN-01');
  await capture('return-history');
  await go('/distributor/history/returns/return-1');
  await sees('Source allocation');
  await sees('FIX-DISPATCH-01');
  await sees('FIX-DISPATCH-02');
  await capture('return-sources');
  await go('/distributor/returns' + scoped);
  await d.waitFor('!!document.querySelector("select")');
  await d.select('select', 'adult');
  await sees('Available for new return: 1');
  await d.select('select', 'zero');
  await sees('Available for new return: 0');
  await d.select('select', 'kid');
  await sees('Available for new return: 4');
  await sees('Stock received after this date is excluded');
  await capture('return-entry');
  await d.evaluate(d.locator('button[aria-label="Account menu"]') + '.click()');
  await d.clickButton('Log out');
  await sees('Confirm logout');
  await check(
    'logout confirmation keeps the unsaved return in place',
    'location.pathname === "/distributor/returns" && document.querySelector("select").value === "kid"',
  );
  await capture('unsaved-logout');
  await d.clickButton('Confirm logout');
  await d.waitFor('location.pathname === "/login"');
}

export async function merchandiser({ go, sees, capture, check }) {
  await go('/qa?formCode=PPM');
  await sees('SIZE SET / PRE-PRODUCTION REPORT');
  await capture('read-only-queue');
  await go('/quality-work/' + jobId + '/fixture-sample-activity');
  await sees('PP Sample Approval');
  await check(
    'merchandiser cannot start a sample',
    '![...document.querySelectorAll("button")].some(button => button.innerText.startsWith("Start "))',
  );
  await capture('read-only-activity');
}
