import { expect, test } from '@playwright/test';
import { myRequestRow, queueRow, reset, seedRequest, signIn } from './helpers';

test.beforeEach(async ({ request }) => reset(request));

test.describe('Withdrawing', () => {
  test('a pending request can be withdrawn', { tag: '@TR-12' }, async ({ page, request }) => {
    const r = await seedRequest(request, 'alex');
    await signIn(page, 'alex');
    await myRequestRow(page, r.course).getByRole('button', { name: 'Withdraw' }).click();
    await expect(myRequestRow(page, r.course)).toContainText('Withdrawn');

    await signIn(page, 'sam');
    await expect(queueRow(page, r.course)).toHaveCount(0);
  });

  test('a decided request cannot be withdrawn', { tag: '@TR-12' }, async ({ page, request }) => {
    const r = await seedRequest(request, 'alex');
    await signIn(page, 'sam');
    await queueRow(page, r.course).getByRole('button', { name: 'Approve' }).click();

    await signIn(page, 'alex');
    const row = myRequestRow(page, r.course);
    await expect(row.getByRole('button', { name: 'Withdraw' })).toHaveCount(0);
    const response = await page.request.post(`/requests/${r.id}/withdraw`);
    expect(response.status()).toBe(409);
  });
});
