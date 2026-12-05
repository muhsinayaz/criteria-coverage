import { expect, type APIRequestContext, type Page } from '@playwright/test';

export type User = 'alex' | 'sam' | 'kim' | 'robin';

export function isoDate(daysFromToday: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromToday);
  return d.toISOString().slice(0, 10);
}

/** Start every test from an empty system. */
export async function reset(request: APIRequestContext): Promise<void> {
  await request.post('/api/reset');
}

/** Create test data through the API so a test only clicks through the part it checks. */
export async function seedRequest(
  request: APIRequestContext,
  owner: User,
  overrides: Partial<{ course: string; provider: string; cost: number; startDate: string }> = {},
): Promise<{ id: number; course: string }> {
  const response = await request.post('/api/requests', {
    data: { owner, course: 'Playwright for testers', provider: 'Test Academy', cost: 900, startDate: isoDate(30), ...overrides },
  });
  expect(response.status()).toBe(201);
  return response.json();
}

export async function signIn(page: Page, user: User): Promise<void> {
  await page.context().clearCookies();
  await page.goto('/');
  await page.getByRole('button', { name: new RegExp(`^${user}`, 'i') }).click();
}

export function myRequestRow(page: Page, course: string) {
  return page.getByRole('table', { name: 'My requests' }).getByRole('row').filter({ hasText: course });
}

export function queueRow(page: Page, course: string) {
  return page.getByRole('table', { name: 'Waiting for my decision' }).getByRole('row').filter({ hasText: course });
}
