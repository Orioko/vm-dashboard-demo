import { dataRows, expect, test } from './dashboard';

test('the static demo runs without a server', async ({ page }) => {
  const apiRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.includes('/api/')) apiRequests.push(request.url());
  });

  await page.goto('/vm-dashboard-demo/');
  await expect(page.getByText('10,000 items', { exact: true })).toBeVisible();
  await dataRows(page).first().locator('.grid__open').click();
  await expect(page.getByRole('region', { name: 'CPU usage' })).toBeVisible();
  expect(apiRequests).toEqual([]);
});
