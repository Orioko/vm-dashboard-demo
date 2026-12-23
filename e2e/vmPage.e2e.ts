import { expect, namesInState, rowOf, search, test } from './dashboard';

test('a machine opens with its charts, and Back keeps the search', async ({ page }) => {
  await page.goto('/');
  const [name] = await namesInState(page, 'Powered on', 1);
  await search(page, name);
  await rowOf(page, name).getByRole('button', { name, exact: true }).click();

  await expect(page.getByRole('heading', { name, exact: true })).toBeFocused();
  await expect(page.getByText(/^\d+ cores, \d+% used$/)).toBeVisible();
  for (const title of ['CPU usage', 'Memory usage', 'Network traffic', 'Disk throughput']) {
    await expect(page.getByRole('region', { name: title }).locator('path').first()).toHaveAttribute('d', /L/);
  }

  const cpu = page.getByRole('region', { name: 'CPU usage' });
  await page.getByLabel('Period').selectOption({ label: 'Last week' });
  await cpu.getByRole('group').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(cpu.getByRole('status')).toContainText('%');

  await page.goBack();
  await expect(page.getByRole('searchbox')).toHaveValue(name);
  await expect(rowOf(page, name)).toBeVisible();
});

test('a link to a machine that is gone explains itself', async ({ page }) => {
  await page.goto('/?vm=vm-99999');
  await expect(page.getByText('This machine is not in the inventory.')).toBeVisible();
});
