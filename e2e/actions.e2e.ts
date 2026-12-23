import { expect, namesInState, recordActions, rowOf, search, taskRow, test } from './dashboard';

const toolbar = 'Virtual machine actions';

test('shutting down asks first, and Cancel changes nothing', async ({ page }) => {
  const sent = recordActions(page);
  await page.goto('/');
  const [name] = await namesInState(page, 'Powered on', 1);
  await search(page, name);
  await page.getByLabel(`Select ${name}`).check();
  const shutDown = page.getByRole('toolbar', { name: toolbar }).getByRole('button', { name: 'Shut down' });

  await shutDown.click();
  const dialog = page.getByRole('dialog', { name: `Shut down ${name}?` });
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(shutDown).toBeFocused();
  expect(sent).toEqual([]);

  await shutDown.click();
  await dialog.getByRole('button', { name: 'Shut down' }).click();
  await expect(rowOf(page, name)).toContainText('Powered off', { timeout: 20_000 });
  await expect(taskRow(page, 'Shut down', name).first()).toContainText('Completed');
  expect(sent).toHaveLength(1);
});

test('a machine that is shutting down can be forced to stop', async ({ page }) => {
  await page.goto('/');
  const [name] = await namesInState(page, 'Powered on', 1);
  await search(page, name);
  await page.getByLabel(`Select ${name}`).check();
  const actions = page.getByRole('toolbar', { name: toolbar });

  await actions.getByRole('button', { name: 'Shut down' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Shut down' }).click();
  await expect(rowOf(page, name)).toContainText('Shutting down');

  await actions.getByRole('button', { name: 'Force stop' }).click();
  const dialog = page.getByRole('dialog', { name: `Force stop ${name}?` });
  await expect(dialog).toContainText('data can be lost');
  await dialog.getByRole('button', { name: 'Force stop' }).click();

  await expect(taskRow(page, 'Shut down', name).first()).toContainText('Interrupted by a forced stop');
  await expect(rowOf(page, name)).toContainText('Powered off', { timeout: 20_000 });
  await expect(taskRow(page, 'Stop', name).first()).toContainText('Completed');
});

test('a bulk action names the machines and skips those it does not fit', async ({ page }) => {
  const sent = recordActions(page);
  await page.goto('/');
  const [first, second] = await namesInState(page, 'Powered off', 2);
  const [running] = await namesInState(page, 'Powered on', 1);
  for (const name of [first, second, running]) {
    await search(page, name);
    await page.getByLabel(`Select ${name}`).check();
  }
  await search(page, '');

  await page.getByRole('toolbar', { name: toolbar }).getByRole('button', { name: 'Power on' }).click();
  const dialog = page.getByRole('dialog', { name: 'Power on 2 virtual machines?' });
  await expect(dialog.getByRole('listitem')).toHaveCount(2);
  await expect(dialog).toContainText(first);
  await expect(dialog).toContainText('1 selected machine is skipped');

  await dialog.getByRole('button', { name: 'Power on' }).click();
  for (const name of [first, second]) {
    await search(page, name);
    await expect(rowOf(page, name)).toContainText('Powered on', { timeout: 20_000 });
    await expect(taskRow(page, 'Power on', name).first()).toContainText('Completed');
  }
  expect(sent).toEqual([{ action: 'start', vmIds: [expect.any(String), expect.any(String)] }]);
});
