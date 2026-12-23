import type { Page } from '@playwright/test';

import { dataRows, expect, namesInState, search, taskRow, test } from './dashboard';
import users from './users.json' with { type: 'json' };

async function signIn(page: Page, { name, password }: { name: string; password: string }) {
  await page.getByLabel('User name').fill(name);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('a wrong password shows no inventory', async ({ page }) => {
  await page.goto('/');
  await signIn(page, { name: users.operator.name, password: 'wrong' });

  await expect(page.getByRole('alert')).toHaveText('Wrong user name or password');
  await expect(page.getByLabel('Password')).toHaveValue('');
  expect((await page.request.get('/api/vms')).status()).toBe(401);
});

test('a viewer sees the machines but cannot act on them', async ({ page }) => {
  await page.goto('/');
  await signIn(page, users.viewer);
  await expect(dataRows(page).first()).toBeVisible();
  await expect(page.getByText('Read-only access')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Shut down' })).toHaveCount(0);

  const response = await page.request.post('/api/actions', { data: { action: 'stop', vmIds: ['vm-00001'] } });
  expect(response.status()).toBe(403);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  expect((await page.request.get('/api/vms')).status()).toBe(401);
});

test('a task shows the operator who started it', async ({ page }) => {
  await page.goto('/');
  await signIn(page, users.operator);
  const [name] = await namesInState(page, 'Powered off', 1);
  await search(page, name);
  await page.getByLabel(`Select ${name}`).check();
  await page.getByRole('button', { name: 'Power on' }).click();

  await expect(taskRow(page, 'Power on', name).first()).toContainText(users.operator.name);
});
