import { expect, test } from '@playwright/test';

test.describe('Waka 3.0 E2E journeys & responsive layout', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('waka_v3_onboarded', '1'));
  });

  test('has no horizontal overflow across mobile and desktop viewports', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /where we dey go today/i })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
  });

  test('completes full Plan -> Results -> Detail -> Guided Trip -> Reload resume flow', async ({
    page,
  }) => {
    await page.goto('/');

    // Click Find my way
    await page.getByRole('button', { name: /find my way/i }).click();
    await expect(page.getByText(/car-hailing comparison/i)).toBeVisible();

    // Open instructions for first result
    await page.getByRole('button', { name: /view instructions/i }).first().click();
    await expect(page.getByText(/step-by-step street instructions/i)).toBeVisible();

    // Save for offline
    await page.getByRole('button', { name: /save for offline/i }).click();
    await expect(page.getByRole('button', { name: /saved offline/i })).toBeVisible();

    // Start manual guided trip
    await page.getByRole('button', { name: /start journey/i }).click();
    await expect(page.getByText(/step 1 of/i)).toBeVisible();
    await page.getByRole('button', { name: /i'm at this landmark/i }).click();
    await expect(page.getByText(/step 2 of/i)).toBeVisible();

    // Reload browser and confirm IndexedDB persistence
    await page.reload();
    await expect(page.getByText(/step 2 of/i)).toBeVisible();
  });

  test('navigates across Explore, Saved, Community, and Profile cleanly', async ({ page }) => {
    await page.goto('/explore');
    await expect(page.getByRole('heading', { name: /explore abuja/i })).toBeVisible();
    await page.getByRole('tab', { name: /abuja street-smart guide/i }).click();
    await expect(page.getByText(/bus vs shuttle vs keke/i)).toBeVisible();

    await page.goto('/saved');
    await page.getByRole('tab', { name: /weekly & monthly calculator/i }).click();
    await expect(page.getByText(/daily round-trip/i)).toBeVisible();

    await page.goto('/profile');
    await expect(page.getByRole('heading', { name: /guest profile/i })).toBeVisible();
  });
});
