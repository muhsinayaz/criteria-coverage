import { expect, test } from '@playwright/test';
import { myRequestRow, queueRow, reset, seedRequest, signIn } from './helpers';

test.beforeEach(async ({ request }) => reset(request));

test.describe('Manager decision', () => {
  test('manager approves a request from their team', { tag: '@TR-06' }, async ({ page, request }) => {
    const r = await seedRequest(request, 'alex');
    await signIn(page, 'sam');
    await queueRow(page, r.course).getByRole('button', { name: 'Approve' }).click();
    await expect(page.getByText('Nothing to decide.')).toBeVisible();

    await signIn(page, 'alex');
    await expect(myRequestRow(page, r.course)).toContainText('Approved');
  });

  test('rejecting without a comment is refused', { tag: ['@TR-06', '@TR-07'] }, async ({ page, request }) => {
    const r = await seedRequest(request, 'alex');
    await signIn(page, 'sam');
    await queueRow(page, r.course).getByRole('button', { name: 'Reject' }).click();
    await expect(page.getByRole('alert')).toHaveText('A comment is required to reject a request.');
    await expect(queueRow(page, r.course)).toContainText('Pending manager');
  });

  test('employee sees the rejection comment', { tag: '@TR-07' }, async ({ page, request }) => {
    const r = await seedRequest(request, 'alex');
    await signIn(page, 'sam');
    const row = queueRow(page, r.course);
    await row.getByLabel('Comment').fill('Please pick a course after the release.');
    await row.getByRole('button', { name: 'Reject' }).click();

    await signIn(page, 'alex');
    const mine = myRequestRow(page, r.course);
    await expect(mine).toContainText('Rejected');
    await expect(mine).toContainText('Please pick a course after the release.');
  });

  test('requester cannot decide on their own request', { tag: '@TR-08' }, async ({ page, request }) => {
    const r = await seedRequest(request, 'sam');
    await signIn(page, 'sam');
    await expect(queueRow(page, r.course)).toHaveCount(0);

    // Even a direct POST, skipping the UI, is refused.
    const response = await page.request.post(`/requests/${r.id}/decide`, { form: { decision: 'approve' } });
    expect(response.status()).toBe(409);
  });

  test("a manager's own request goes to their manager", { tag: '@TR-08' }, async ({ page, request }) => {
    const r = await seedRequest(request, 'sam', { course: 'Leading test teams' });
    await signIn(page, 'robin');
    await queueRow(page, r.course).getByRole('button', { name: 'Approve' }).click();

    await signIn(page, 'sam');
    await expect(myRequestRow(page, r.course)).toContainText('Approved');
  });
});
