import { test as base, expect, type Page } from '@playwright/test';

export { expect };

// Any uncaught error on the page fails the test, whatever it checks.
export const test = base.extend<{ pageErrors: void }>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export const rowOf = (page: Page, name: string) =>
  page.getByRole('row').filter({ has: page.getByRole('button', { name, exact: true }) });

export const dataRows = (page: Page) =>
  page
    .getByRole('grid')
    .getByRole('row')
    .filter({ has: page.getByRole('meter') });

export const search = (page: Page, text: string) => page.getByRole('searchbox').fill(text);

export const taskRow = (page: Page, taskName: string, target: string) =>
  page
    .getByRole('region', { name: 'Recent tasks' })
    .getByRole('row')
    .filter({ hasText: taskName })
    .filter({ hasText: target });

// What was really sent to the server, whatever tasks earlier tests have left in the list.
export function recordActions(page: Page) {
  const actions: { action: string; vmIds: string[] }[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/actions')) actions.push(request.postDataJSON());
  });
  return actions;
}

export async function namesInState(page: Page, state: string, count: number) {
  await page.getByLabel('Filter by state').selectOption({ label: state });
  const rows = dataRows(page).filter({ hasText: state });
  await expect(rows.nth(count - 1)).toBeVisible();

  const names = await rows.locator('.grid__open').allTextContents();
  await page.getByLabel('Filter by state').selectOption({ label: 'All states' });
  return names.slice(0, count);
}
