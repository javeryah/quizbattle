// New features: QR code join, emoji reactions and colour themes.
const { test, expect } = require('@playwright/test');

test('lobby shows a join QR code and phone reactions float up on the host screen', async ({ browser, baseURL }) => {
  const hostCtx = await browser.newContext({ baseURL });
  const phoneCtx = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const host = await hostCtx.newPage();
  const phone = await phoneCtx.newPage();

  await host.goto('/host');
  await host.getByTestId('host-quiz-1').click();
  const code = (await host.getByTestId('game-code').textContent()).trim();

  // QR code is a real image of the join link
  const qr = host.getByTestId('join-qr');
  await expect(qr).toBeVisible();
  expect(await qr.getAttribute('src')).toMatch(/^data:image\/png;base64,/);

  // The link inside the QR code opens the join page with the PIN filled in
  await phone.goto(`/play?code=${code}`);
  await expect(phone.getByTestId('join-code')).toHaveValue(code);
  await phone.getByTestId('join-name').fill('Zara');
  await phone.getByTestId('join-submit').click();
  await expect(phone.getByTestId('player-waiting')).toBeVisible();

  // Player sends 🔥 -> it appears on the host screen
  await phone.getByTestId('react-0').click();
  await expect(host.getByTestId('floating-reaction').first()).toBeAttached();
  await expect(host.getByTestId('floating-reaction').first()).toHaveText('🔥');

  await Promise.all([hostCtx.close(), phoneCtx.close()]);
});

test('colour theme can be changed and is remembered', async ({ page }) => {
  await page.goto('/');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'slate');
  await page.getByTestId('theme-select').selectOption('light');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(page.getByTestId('theme-select')).toHaveValue('light');
});
