import { expect, test } from '@playwright/test';
import { myRequestRow, queueRow, reset, seedRequest, signIn } from './helpers';

test.beforeEach(async ({ request }) => reset(request));

test.describe('Budget limit', () => {
  test('above the limit the request goes to the learning team', { tag: '@TR-09' }, async ({ page, request }) => {
    const r = await seedRequest(request, 'alex', { cost: 2000.01, course: 'Cloud architecture' });
    await signIn(page, 'sam');
    await queueRow(page, r.course).getByRole('button', { name: 'Approve' }).click();

    await signIn(page, 'alex');
    await expect(myRequestRow(page, r.course)).toContainText('Pending learning team');
  });

  test('exactly at the limit no learning team step is needed', { tag: '@TR-10' }, async ({ page, request }) => {
    const r = await seedRequest(request, 'alex', { cost: 2000, course: 'Data modelling' });
    await signIn(page, 'sam');
    await queueRow(page, r.course).getByRole('button', { name: 'Approve' }).click();

    await signIn(page, 'alex');
    await expect(myRequestRow(page, r.course)).toContainText('Approved');
  });

  test('learning team approves a request over the limit', { tag: '@TR-11' }, async ({ page, request }) => {
    const r = await seedRequest(request, 'alex', { cost: 4500, course: 'Security fundamentals' });
    await signIn(page, 'sam');
    await queueRow(page, r.course).getByRole('button', { name: 'Approve' }).click();

    await signIn(page, 'kim');
    await queueRow(page, r.course).getByRole('button', { name: 'Approve' }).click();

    await signIn(page, 'alex');
    await expect(myRequestRow(page, r.course)).toContainText('Approved');
  });
});
