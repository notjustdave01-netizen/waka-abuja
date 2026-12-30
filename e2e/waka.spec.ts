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
    await page.getByRole('button', { name: /4 riders/i }).click();
    await expect(page.getByText(/split 4 ways:/i)).toBeVisible();

    // Open instructions for first result
    await page.getByRole('button', { name: /view instructions/i }).first().click();
    await expect(page.getByText(/step-by-step street instructions/i)).toBeVisible();
    await expect(page.getByText(/off-peak vs peak fare reality/i)).toBeVisible();

    // Save for offline
    await page.getByRole('button', { name: /save for offline/i }).click();
    await expect(page.getByRole('button', { name: /saved offline/i })).toBeVisible();

    // Start manual guided trip
    await page.getByRole('button', { name: /start journey/i }).click();
    await expect(page.getByText(/step 1 of/i)).toBeVisible();
    await page.getByRole('button', { name: /i'm at this landmark/i }).click();
    await expect(page.getByText(/step 2 of/i)).toBeVisible();
    await page.getByRole('button', { name: /next step →/i }).click();
    await expect(page.getByText(/step 3 of/i)).toBeVisible();
    await page.getByRole('button', { name: /agreed fare first/i }).click();

    // Reload browser and confirm IndexedDB persistence
    await page.reload();
    await expect(page.getByText(/step 3 of/i)).toBeVisible();
  });

  test('navigates across Explore (Map, Hubs, Fare Check, Phrasebook, Guide), Saved, Community, and Profile cleanly', async ({
    page,
  }) => {
    await page.goto('/explore');
    await expect(page.getByRole('heading', { name: /explore abuja/i })).toBeVisible();

    // Map mode filter pill + lazy OSM Abuja Street Map toggle
    await page.getByRole('button', { name: /^bus$/i }).click();
    await page.getByRole('button', { name: /abuja street map \(osm\)/i }).click();
    await expect(page.getByRole('heading', { name: /abuja street reference map/i })).toBeVisible();

    // Hubs & Departures directory
    await page.getByRole('tab', { name: /hubs & departures/i }).click();
    await expect(page.getByRole('heading', { name: /abuja hubs & departures board/i })).toBeVisible();

    // Fare Check ("Is this fare fair?")
    await page.getByRole('tab', { name: /fare check/i }).click();
    await page.getByLabel(/price driver quoted/i).fill('2000');
    await page.getByRole('button', { name: /check this fare/i }).click();
    await expect(page.getByText(/above typical max/i)).toBeVisible();

    // Callout Phrasebook
    await page.getByRole('tab', { name: /callout phrasebook/i }).click();
    await page.getByRole('button', { name: /open full-screen callout card/i }).first().click();
    await expect(page.getByRole('dialog', { name: /full-screen destination call card/i })).toBeVisible();
    await page.getByRole('button', { name: /^close$/i }).click();

    // Street-smart guide
    await page.getByRole('tab', { name: /street-smart guide/i }).click();
    await expect(page.getByText(/bus vs shuttle vs keke/i)).toBeVisible();

    // Community -> Field Scout (Live) + Pilot Corridor Verification Tracker + WhatsApp Invite + Review Rollup
    await page.goto('/community');
    await page.getByRole('tab', { name: /field scout/i }).click();
    await expect(page.getByRole('heading', { name: /live field scout stopwatch/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /pilot corridor verification tracker/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /invite an abuja commuter to test/i })).toBeVisible();
    await page.getByRole('tab', { name: /pilot review workspace/i }).click();
    await expect(page.getByRole('heading', { name: /corridor intelligence rollup/i })).toBeVisible();

    await page.goto('/saved');
    await page.getByRole('tab', { name: /weekly & monthly calculator/i }).click();
    await expect(page.getByText(/daily round-trip/i)).toBeVisible();

    await page.goto('/profile');
    await expect(page.getByRole('heading', { name: /guest profile/i })).toBeVisible();
    await page.getByRole('button', { name: /^night$/i }).click();
    const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    expect(theme).toBe('dark');
  });

  test('shows honest offline banner when network disconnects', async ({ page, context }) => {
    await page.goto('/');
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByText(/you are offline/i)).toBeVisible();
    await context.setOffline(false);
  });

  test('supports 1-tap Home/Work shortcuts, Carry Change tip, and Guided Safety Check-In', async ({
    page,
  }) => {
    // Configure Work area in Profile
    await page.goto('/profile');
    await page.getByLabel(/work \/ school area/i).selectOption('wuse-market');

    // Return to Plan and tap 1-tap Get Me To Work shortcut
    await page.goto('/');
    await page.getByRole('button', { name: /get me to work/i }).click();
    await expect(page.getByText(/live commuter pulse/i)).toBeVisible();
    await page.getByRole('button', { name: /view instructions/i }).first().click();
    await expect(page.getByText(/carry change tip/i)).toBeVisible();

    // Start journey and open Safety Check-In drawer
    await page.getByRole('button', { name: /start journey/i }).click();
    await page.getByRole('button', { name: /safety check-in/i }).click();
    await expect(page.getByLabel(/plate number/i)).toBeVisible();

    // Check Abuja Run (Multi-Stop) Day Budget Planner
    await page.goto('/saved');
    await page.getByRole('tab', { name: /abuja run/i }).click();
    await expect(page.getByText(/estimated full-day cash budget/i)).toBeVisible();
    await page.getByRole('button', { name: /\+ add return to start/i }).click();
    await expect(page.getByText(/hop 3:/i)).toBeVisible();
  });
});
