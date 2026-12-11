// Quick checks that the deployed app and API are alive.
const { test, expect } = require('@playwright/test');

test('home page loads', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/QuizBattle/);
  await expect(page.getByTestId('home-host')).toBeVisible();
  await expect(page.getByTestId('home-code')).toBeVisible();
});

test('API health and readiness', async ({ request }) => {
  const health = await request.get('/api/health');
  expect(health.ok()).toBeTruthy();
  const ready = await request.get('/api/ready');
  expect(ready.ok()).toBeTruthy();
  expect((await ready.json()).status).toBe('ready');
});

test('quizzes are listed on the host page', async ({ page }) => {
  await page.goto('/host');
  await expect(page.getByRole('heading', { name: 'DevOps Basics' })).toBeVisible();
});

test('joining with a wrong PIN shows an error', async ({ page }) => {
  await page.goto('/play?code=000000');
  await page.getByTestId('join-name').fill('Tester');
  await page.getByTestId('join-submit').click();
  await expect(page.getByTestId('join-error')).toContainText('Game not found');
});

test('create quiz form validates input', async ({ page }) => {
  await page.goto('/create');
  await page.getByTestId('quiz-title').fill('ab');
  await page.getByTestId('save-quiz').click();
  await expect(page.getByTestId('create-errors')).toContainText('Title must be at least 3 characters');
});
