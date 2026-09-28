/** Run after installing the same (or a newer) installer over an existing install: the data must still be there. */
import { expect, test } from '@playwright/test';
import { CUSTOMER, EXE, launch, nav, quit, screenshot } from './driver';

test.skip(!EXE, 'DAFTAR_EXE is not set (runs on Windows against the installed app)');
test.afterAll(quit);

test('re-installing keeps the local database', async () => {
  const page = await launch();
  await nav(page, '/customers');
  await expect(page.getByText(CUSTOMER).first()).toBeVisible();
  await screenshot(page, '3-after-reinstall');
  await quit();
});
