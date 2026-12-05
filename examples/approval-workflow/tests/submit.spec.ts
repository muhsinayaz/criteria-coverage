import { expect, test } from '@playwright/test';
import { isoDate, myRequestRow, reset, signIn } from './helpers';

test.beforeEach(async ({ request }) => reset(request));

test.describe('Submitting a request', () => {
  test('employee submits a complete request', { tag: ['@TR-01', '@TR-05'] }, async ({ page }) => {
    await signIn(page, 'alex');
    await page.getByLabel('Course name').fill('Writing acceptance criteria');
    await page.getByLabel('Provider').fill('BA School');
    await page.getByLabel('Cost').fill('750');
    await page.getByLabel('Start date').fill(isoDate(14));
    await page.getByRole('button', { name: 'Submit request' }).click();

    const row = myRequestRow(page, 'Writing acceptance criteria');
    await expect(row).toContainText('750');
    await expect(row).toContainText('Pending manager');
  });

  test('missing required fields are shown and nothing is saved', { tag: '@TR-02' }, async ({ page }) => {
    await signIn(page, 'alex');
    await page.getByRole('button', { name: 'Submit request' }).click();

    await expect(page.getByRole('alert')).toContainText('not saved');
    for (const field of ['Course name', 'Cost', 'Start date']) {
      await expect(page.getByLabel(field)).toHaveAttribute('aria-invalid', 'true');
    }
    await expect(page.getByLabel('Provider')).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('No requests yet.')).toBeVisible();
  });

  // Boundary values for the cost rule: just inside and just outside each edge.
  for (const { cost, valid } of [
    { cost: '0', valid: false },
    { cost: '-5', valid: false },
    { cost: 'abc', valid: false },
    { cost: '0.01', valid: true },
    { cost: '10000', valid: true },
    { cost: '10000.01', valid: false },
  ]) {
    test(`cost ${cost} is ${valid ? 'accepted' : 'rejected'}`, { tag: '@TR-03' }, async ({ page }) => {
      await signIn(page, 'alex');
      await page.getByLabel('Course name').fill(`Course costing ${cost}`);
      await page.getByLabel('Cost').fill(cost);
      await page.getByLabel('Start date').fill(isoDate(10));
      await page.getByRole('button', { name: 'Submit request' }).click();

      if (valid) {
        await expect(myRequestRow(page, `Course costing ${cost}`)).toBeVisible();
      } else {
        await expect(page.getByLabel('Cost')).toHaveAttribute('aria-invalid', 'true');
      }
    });
  }

  test('start date in the past is rejected, today is accepted', { tag: '@TR-04' }, async ({ page }) => {
    await signIn(page, 'alex');
    await page.getByLabel('Course name').fill('Yesterday course');
    await page.getByLabel('Cost').fill('100');
    await page.getByLabel('Start date').fill(isoDate(-1));
    await page.getByRole('button', { name: 'Submit request' }).click();
    await expect(page.locator('#startDate-error')).toHaveText('Start date cannot be in the past.');

    await page.getByLabel('Course name').fill('Today course');
    await page.getByLabel('Start date').fill(isoDate(0));
    await page.getByRole('button', { name: 'Submit request' }).click();
    await expect(myRequestRow(page, 'Today course')).toBeVisible();
  });
});
