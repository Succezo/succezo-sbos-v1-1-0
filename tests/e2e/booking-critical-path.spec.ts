import { expect, test } from '@playwright/test';
import { E2E_AUTH_TOKEN } from '../../playwright.config';

const E2E_TENANT_ID = 'default-workspace';

test.describe('Booking Module — Critical Path Integration (Availability Search → Hold → Reservation Confirmation → API Verification)', () => {
  test.beforeEach(async ({ page }) => {
    // Inject test-mode bearer token verified strictly by server in NODE_ENV=test
    await page.addInitScript((token: string) => {
      (window as any).__E2E_BEARER_TOKEN__ = token;
    }, E2E_AUTH_TOKEN);
  });

  test('verifies availability search, temporary slot hold, hold conversion, direct reservation confirmation, and persisted API state', async ({
    page,
    request,
  }) => {
    page.on('pageerror', (error) => console.error('Browser error', error.message));
    page.on('response', async (response) => {
      if (response.url().includes('/platform/modules/effective') && !response.ok()) {
        console.error('Workspace bootstrap response', response.status(), await response.text());
      }
    });
    // 1. Navigate directly to the Booking microservice workspace
    await page.goto('/?e2eTab=bookings');

    const bookingShell = page.getByTestId('modular-service-booking');
    await expect(bookingShell).toBeVisible();
    await expect(page.getByTestId('booking-tab-availability')).toBeVisible();

    // Pick a deterministic weekday 5 days ahead to guarantee open working hours
    const targetDateObj = new Date(Date.now() + 5 * 86400000);
    while (targetDateObj.getDay() === 0) {
      targetDateObj.setDate(targetDateObj.getDate() + 1);
    }
    const targetDate = targetDateObj.toISOString().slice(0, 10);

    // 2. Run Live Availability Search
    await page.getByTestId('booking-search-date').fill(targetDate);
    await page.getByTestId('booking-search-submit').click();

    await expect(page.getByTestId('booking-notice')).toContainText(/Found \d+\/\d+ available slots/i);
    const slotTable = page.getByTestId('booking-slot-table');
    await expect(slotTable).toBeVisible();

    // 3. Lock a Temporary Hold on the first open slot
    const firstHoldBtn = page.getByTestId('booking-slot-hold-btn').first();
    await expect(firstHoldBtn).toBeVisible();
    await firstHoldBtn.click();

    const holdNotice = page.getByTestId('booking-notice');
    await expect(holdNotice).toContainText(/Temporary hold HLD-/i);
    const holdNoticeText = (await holdNotice.textContent()) || '';
    const holdMatch = holdNoticeText.match(/HLD-[A-Z0-9-]+/i);
    expect(holdMatch, `Expected hold token in notice: ${holdNoticeText}`).toBeTruthy();
    const createdHoldToken = holdMatch![0];

    // Verify Active Temp Holds KPI incremented (>= 1)
    const activeHoldsText = (await page.getByTestId('booking-kpi-holds').textContent()) || '0';
    expect(Number(activeHoldsText.trim())).toBeGreaterThanOrEqual(1);

    // 4. Switch to Reservations & Holds tab and Convert the Temporary Hold into a Confirmed Reservation
    await page.getByTestId('booking-tab-reservations').click();
    const holdRow = page.getByTestId('booking-hold-row').filter({ hasText: createdHoldToken });
    await expect(holdRow).toBeVisible();
    await holdRow.getByTestId('booking-hold-convert-btn').click();

    await expect(page.getByTestId('booking-notice')).toContainText(
      /Converted hold .* into confirmed reservation BK-/i
    );
    const convertNoticeText = (await page.getByTestId('booking-notice').textContent()) || '';
    const convertedCodeMatch = convertNoticeText.match(/BK-[A-Z0-9-]+/i);
    expect(convertedCodeMatch).toBeTruthy();
    const convertedConfirmationCode = convertedCodeMatch![0];

    // 5. Return to Availability Search, Quick-Reserve a second open slot, and Confirm a Direct Reservation
    await page.getByTestId('booking-tab-availability').click();
    await page.getByTestId('booking-search-date').fill(targetDate);
    await page.getByTestId('booking-search-submit').click();
    await expect(page.getByTestId('booking-slot-table')).toBeVisible();

    const firstReserveBtn = page.getByTestId('booking-slot-reserve-btn').first();
    await firstReserveBtn.click();

    // Quick-reserve transitions to Reservations & Holds with slot pre-filled
    const guestName = 'Playwright E2E Guest';
    const guestEmail = 'playwright.guest@example.com';
    await page.getByTestId('booking-customer-name').fill(guestName);
    await page.getByTestId('booking-customer-email').fill(guestEmail);
    await page.getByTestId('booking-customer-phone').fill('+91-9876543210');
    await page.getByTestId('booking-confirm-submit').click();

    await expect(page.getByTestId('booking-notice')).toContainText(/Confirmed reservation BK-/i);
    const directNoticeText = (await page.getByTestId('booking-notice').textContent()) || '';
    const directCodeMatch = directNoticeText.match(/BK-[A-Z0-9-]+/i);
    expect(directCodeMatch).toBeTruthy();
    const directConfirmationCode = directCodeMatch![0];

    // 6. Verify Persisted Server State via Booking Microservice REST API
    const apiRes = await request.get('/api/v1/services/booking/overview', {
      headers: {
        Authorization: `Bearer ${E2E_AUTH_TOKEN}`,
        'X-Tenant-ID': E2E_TENANT_ID,
      },
    });
    expect(apiRes.ok()).toBeTruthy();
    const overview = await apiRes.json();

    const persistedHold = overview.holds.find((h: any) => h.holdToken === createdHoldToken);
    expect(persistedHold, 'Temporary hold should exist in persisted overview').toBeTruthy();
    expect(persistedHold.status).toBe('converted');

    const persistedConvertedBooking = overview.bookings.find(
      (b: any) => b.confirmationCode === convertedConfirmationCode
    );
    expect(persistedConvertedBooking, 'Converted reservation must be persisted').toBeTruthy();
    expect(persistedConvertedBooking.status).toBe('confirmed');

    const persistedDirectBooking = overview.bookings.find(
      (b: any) => b.confirmationCode === directConfirmationCode
    );
    expect(persistedDirectBooking, 'Direct reservation must be persisted').toBeTruthy();
    expect(persistedDirectBooking.customerName).toBe(guestName);
    expect(persistedDirectBooking.customerEmail).toBe(guestEmail);
    expect(persistedDirectBooking.status).toBe('confirmed');
    expect(persistedDirectBooking.appointmentDate).toBe(targetDate);
  });
});
