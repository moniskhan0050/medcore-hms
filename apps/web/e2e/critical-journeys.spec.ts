import { expect, test, type Page } from '@playwright/test';

const PASSWORD = 'MedCore@123';

async function login(page: Page, email: string) {
  // Wait for hydration so React (not the browser) handles the submit.
  await page.goto('/login', { waitUntil: 'networkidle' });
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  // App Router updates the URL only once the destination's RSC payload has arrived.
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 60_000 });
}

test('unauthenticated users are sent to sign in', async ({ page }) => {
  await page.goto('/dashboard/patients');
  await expect(page).toHaveURL(/\/login\?next=/);
});

test('receptionist sees a role-scoped dashboard and navigation', async ({ page }) => {
  await login(page, 'reception@citycare.dev');
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'Overview', level: 1 })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav.getByRole('link', { name: 'Appointments' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Billing' })).toBeVisible();
  // Reception receives lab orders (sample collection) but never sees pharmacy stock or tenants.
  await expect(nav.getByRole('link', { name: 'Laboratory' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Hospitals' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Pharmacy' })).toHaveCount(0);
});

test('receptionist settles an issued invoice at the counter', async ({ page }) => {
  await login(page, 'reception@citycare.dev');
  await page.goto('/dashboard/billing');
  await page.getByLabel('Status').selectOption('ISSUED');
  await page.getByRole('button', { name: 'Cash', exact: true }).first().click();
  await expect(page.getByText('Cash payment recorded')).toBeVisible();
});

test('patient downloads an approved lab report from the portal', async ({ page, request }) => {
  // Seeded visits are random, so find a patient whose approved report exists.
  let email = '';
  for (let i = 1; i <= 15 && !email; i++) {
    const candidate = `patient${i}@citycare.dev`;
    const auth = await (await request.post('http://localhost:3001/api/auth/login', { data: { email: candidate, password: PASSWORD } })).json();
    const labs = await (await request.get('http://localhost:3001/api/lab-orders?limit=1', { headers: { Authorization: `Bearer ${auth.data.accessToken}` } })).json();
    if (labs.data.length) email = candidate;
  }
  expect(email).not.toBe('');

  await login(page, email);
  const link = page.locator('a[href^="/api/lab-orders/"][href$="/report"]').first();
  await expect(link).toBeVisible();
  const report = await page.request.get((await link.getAttribute('href'))!);
  expect(report.status()).toBe(200);
  expect(report.headers()['content-type']).toContain('application/pdf');
});

test('receptionist books an appointment into a free slot', async ({ page }) => {
  await login(page, 'reception@citycare.dev');
  await page.goto('/dashboard/appointments');
  await page.getByRole('button', { name: 'Book appointment' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Search patient', { exact: true }).fill('Kiara');
  await dialog.getByRole('option', { name: /Kiara Shetty/ }).click();
  await dialog.getByLabel('Doctor', { exact: true }).selectOption({ index: 1 });
  const date = new Date(Date.now() + 9 * 86_400_000);
  if (date.getDay() === 0) date.setDate(date.getDate() + 1);
  await dialog.getByLabel('Date', { exact: true }).fill(date.toISOString().slice(0, 10));
  await dialog.getByRole('radiogroup', { name: 'Time slots' }).getByRole('radio').first().click();
  await dialog.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(page.getByText('Appointment booked')).toBeVisible();
});

test('patients are confined to the portal and see their records', async ({ page }) => {
  await login(page, 'patient1@citycare.dev');
  await expect(page).toHaveURL(/\/portal$/);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/portal$/);
  // The home page also links to records from its lab-report card, so use the sidebar entry.
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Health records' }).click();
  await expect(page.getByRole('heading', { name: 'My health records' })).toBeVisible();
});

test('pharmacist sees expiry alerts', async ({ page }) => {
  await login(page, 'pharmacy@citycare.dev');
  await page.goto('/dashboard/pharmacy');
  await expect(page.getByText('Expiring within 30 days')).toBeVisible();
  await expect(page.getByText(/CET-SOON|AMO-SOON/).first()).toBeVisible();
});

test('new patient registers, verifies the emailed OTP and signs in', async ({ page, request }) => {
  const email = `e2e.${Date.now()}@example.test`;
  await page.goto('/register', { waitUntil: 'networkidle' });
  await page.getByLabel('Full name').fill('E2E Patient');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Hospital').selectOption('citycare');
  await page.getByLabel('Password', { exact: true }).fill('Secure@1234');
  await page.getByLabel('Confirm password').fill('Secure@1234');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/verify-email/);

  // Development-only outbox exposes the email the API would have sent via Resend.
  const outbox = await (await request.get(`http://localhost:3001/api/dev/outbox?to=${encodeURIComponent(email)}`)).json();
  const code = /code is (\d{6})/.exec(outbox.data[0].html)?.[1];
  expect(code).toMatch(/^\d{6}$/);
  await page.getByLabel('Verification code').fill(code!);
  await page.getByRole('button', { name: 'Verify email' }).click();
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('Secure@1234');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/portal$/);
});
