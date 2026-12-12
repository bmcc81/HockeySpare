import { expect, test } from '@playwright/test';
import { apiPath, jsonReply, signInAsOwner } from './support';

test.beforeEach(async ({ page }) => {
  await signInAsOwner(page);
  await page.route('**/api/**', async (route) => {
    const path = apiPath(route);
    const json = jsonReply(route);
    if (path === '/push/config') return json({ enabled: true, publicKey: 'k' });
    if (path.startsWith('/notifications')) return json([]);
    return json({});
  });
});

test('settings shows the install help and explains when push is unavailable', async ({ page }) => {
  await page.goto('/settings');
  await expect(page.getByTestId('app-settings')).toBeVisible();
  // The service worker is off in the dev server, so push is not available here.
  await expect(page.getByTestId('push-unsupported')).toBeVisible();
  await expect(page.getByTestId('push-switch')).toHaveCount(0);
  await expect(page.getByTestId('install-other')).toBeVisible();
});

test('settings shows the Add to Home Screen steps on an iPhone', async ({ browser }) => {
  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const page = await context.newPage();
  await signInAsOwner(page);
  await page.route('**/api/**', (route) => jsonReply(route)({}));
  await page.goto('/settings');
  await expect(page.getByTestId('install-ios')).toContainText('Add to Home Screen');
  await context.close();
});

test('the install button appears when the browser offers the prompt', async ({ page }) => {
  await page.goto('/settings');
  await page.evaluate(() => {
    const ev = new Event('beforeinstallprompt') as Event & { prompt: () => Promise<void>; userChoice: Promise<unknown> };
    ev.prompt = async () => undefined;
    ev.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(ev);
  });
  await expect(page.getByTestId('install-button')).toBeVisible();
  await page.getByTestId('install-button').click();
  await expect(page.getByTestId('install-button')).toHaveCount(0);
});

test('a banner shows while the device is offline', async ({ page, context }) => {
  await page.goto('/settings');
  await expect(page.getByTestId('offline-banner')).toHaveCount(0);
  await context.setOffline(true);
  await expect(page.getByTestId('offline-banner')).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByTestId('offline-banner')).toHaveCount(0);
});
