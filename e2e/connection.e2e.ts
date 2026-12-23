import type { Page } from '@playwright/test';

import { dataRows, expect, test } from './dashboard';

const connection = (page: Page) => page.getByRole('contentinfo').getByRole('status');
const metric = (page: Page, name: string) =>
  page.getByRole('contentinfo').locator('dl > div').filter({ hasText: name }).locator('dd');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(connection(page)).toHaveText('Connected');
  await expect(dataRows(page).first()).toBeVisible();
});

test('a dropped connection is restored', async ({ page }) => {
  await page.getByRole('button', { name: 'disconnect' }).click();
  await expect(metric(page, 'Reconnects')).toHaveText('1', { timeout: 15_000 });
  await expect(connection(page)).toHaveText('Connected');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('lost events are noticed and the list is reloaded', async ({ page }) => {
  await expect(metric(page, 'Events/s')).toHaveText(/^[1-9]/);
  await expect(metric(page, 'Gap resyncs')).toHaveText('0');

  await page.getByRole('button', { name: 'lost events' }).click();
  await expect(metric(page, 'Gap resyncs')).toHaveText('1', { timeout: 15_000 });
  await expect(dataRows(page).first()).toBeVisible();
});
