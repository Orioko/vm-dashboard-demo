import { dataRows, expect, rowOf, search, test } from './dashboard';

test('the tag filter lives in the URL and is cleared by clicking the tag again', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('200 items', { exact: true })).toBeVisible();

  await page.getByLabel('Filter by tag').selectOption('staging');
  await expect(page).toHaveURL(/\?tag=staging$/);
  await expect(page.getByText(/^\d+ of 200 items$/)).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Filter by tag')).toHaveValue('staging');
  const rows = dataRows(page);
  await expect(rows.first()).toBeVisible();
  await expect(rows.filter({ hasNotText: 'staging' })).toHaveCount(0);

  await rows.first().getByRole('button', { name: 'staging' }).click();
  await expect(page).not.toHaveURL(/tag=/);
  await expect(page.getByText('200 items', { exact: true })).toBeVisible();
});

test('machines without a backup can be found', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Filter by backup').selectOption({ label: 'No backup' });
  await expect(page).toHaveURL(/\?backup=none$/);
  await expect(page.getByText('15 of 200 items')).toBeVisible();
  const rows = dataRows(page);
  await expect(rows.filter({ hasNotText: 'No backup' })).toHaveCount(0);

  await page.getByLabel('Filter by backup').selectOption({ label: 'Any backup' });
  await page.getByRole('button', { name: 'Last backup' }).click();
  await expect(rows.first()).toContainText('No backup');

  await rows.first().locator('.grid__open').click();
  await expect(page.getByText('Not in any backup job')).toBeVisible();
});

test('the inventory tree narrows the list, and Back returns', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Inventory' }).getByText('node-05', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'cluster-a / node-05' })).toBeVisible();
  await expect(dataRows(page).first()).toContainText('node-05');

  await page.goBack();
  await expect(page.getByRole('heading', { name: 'All virtual machines' })).toBeVisible();
});

test('the list works from the keyboard', async ({ page }) => {
  await page.goto('/');
  const names = dataRows(page).locator('.grid__open');
  await expect(names.nth(1)).toBeVisible();
  const second = await names.nth(1).textContent();

  await dataRows(page).first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(rowOf(page, second!)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(rowOf(page, second!)).toHaveAttribute('aria-selected', 'true');

  await page.keyboard.press('Shift+F10');
  await page.getByRole('menuitem', { name: 'Open details' }).press('Enter');
  await expect(page.getByRole('heading', { name: second!, exact: true })).toBeFocused();
});

test('a search without results says so', async ({ page }) => {
  await page.goto('/');
  await search(page, 'no such machine');
  await expect(page.getByText('No virtual machines match the current filters.')).toBeVisible();
});
