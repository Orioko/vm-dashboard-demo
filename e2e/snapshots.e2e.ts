import type { Page } from '@playwright/test';

import { expect, namesInState, rowOf, search, taskRow, test } from './dashboard';

const section = (page: Page) => page.getByRole('region', { name: 'Snapshots' });
const snapshotRow = (page: Page, name: string) => section(page).getByRole('row').filter({ hasText: name });

test('a snapshot is taken, rolled back to and deleted', async ({ page }) => {
  await page.goto('/');
  const [vm] = await namesInState(page, 'Powered on', 1);
  await search(page, vm);
  await rowOf(page, vm).locator('.grid__open').click();

  await section(page).getByRole('button', { name: 'Take snapshot' }).click();
  const take = page.getByRole('dialog', { name: `Take a snapshot of ${vm}` });
  await expect(take.getByLabel('Name')).toBeFocused();
  await take.getByLabel('Name').fill('before-fix');
  await take.getByLabel('Description').fill('Checked by a test');
  await page.keyboard.press('Enter');
  await expect(snapshotRow(page, 'before-fix')).toContainText('Checked by a test', { timeout: 20_000 });
  await expect(snapshotRow(page, 'before-fix')).toContainText('current');

  await section(page).getByRole('button', { name: 'Take snapshot' }).click();
  await take.getByLabel('Name').fill('before-fix');
  await take.getByRole('button', { name: 'Take snapshot' }).click();
  await expect(take.getByRole('alert')).toContainText('already has a snapshot');
  await page.keyboard.press('Escape');

  await section(page).getByRole('button', { name: 'Roll back to before-fix' }).click();
  const rollBack = page.getByRole('dialog', { name: `Roll back ${vm} to before-fix?` });
  await expect(rollBack).toContainText('is lost for good');
  await expect(rollBack.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await rollBack.getByLabel('Power on afterwards').uncheck();
  await rollBack.getByRole('button', { name: 'Roll back' }).click();
  await expect(taskRow(page, 'Roll back', vm).first()).toContainText('Completed', { timeout: 20_000 });
  await expect(page.locator('.vm-page__head')).toContainText('Powered off');

  await section(page).getByRole('button', { name: 'Delete before-fix' }).click();
  await page
    .getByRole('dialog', { name: 'Delete snapshot before-fix?' })
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(snapshotRow(page, 'before-fix')).toHaveCount(0, { timeout: 20_000 });
});
