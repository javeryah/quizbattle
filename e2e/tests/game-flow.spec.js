// Full multiplayer game: one host + two players in separate browser contexts (like separate phones).
const { test, expect } = require('@playwright/test');

test('host and two players play a complete game', async ({ browser, baseURL }) => {
  const hostCtx = await browser.newContext({ baseURL });
  const aliCtx = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const saraCtx = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const host = await hostCtx.newPage();
  const ali = await aliCtx.newPage();
  const sara = await saraCtx.newPage();

  // 1. Host creates a game for the first quiz ("DevOps Basics")
  await host.goto('/host');
  await host.getByTestId('host-quiz-1').click();
  const codeEl = host.getByTestId('game-code');
  await expect(codeEl).toHaveText(/^\d{6}$/);
  const code = (await codeEl.textContent()).trim();

  // 2. Two players join with the PIN
  for (const [page, name] of [
    [ali, 'Ali'],
    [sara, 'Sara'],
  ]) {
    await page.goto(`/play?code=${code}`);
    await page.getByTestId('join-name').fill(name);
    await page.getByTestId('join-submit').click();
    await expect(page.getByTestId('player-waiting')).toBeVisible();
  }
  await expect(host.getByTestId('lobby-player')).toHaveCount(2);
  await expect(host.getByTestId('player-count')).toContainText('2');

  // A duplicate name is rejected
  const dupCtx = await browser.newContext({ baseURL });
  const dup = await dupCtx.newPage();
  await dup.goto(`/play?code=${code}`);
  await dup.getByTestId('join-name').fill('ali');
  await dup.getByTestId('join-submit').click();
  await expect(dup.getByTestId('join-error')).toContainText('already taken');
  await dupCtx.close();

  // 3. Start — question 1: "Which tool is used for container orchestration?" correct = Kubernetes (index 1)
  await host.getByTestId('start-game').click();
  await expect(host.getByTestId('host-question')).toContainText('container orchestration');
  await expect(ali.getByTestId('player-question')).toBeVisible();

  await ali.getByTestId('answer-1').click(); // correct
  await expect(ali.getByTestId('answer-locked')).toBeVisible();
  await expect(host.getByTestId('answer-count')).toContainText('1 / 2');
  await sara.getByTestId('answer-0').click(); // wrong

  // Everyone answered → server reveals early
  await expect(ali.getByTestId('result-text')).toHaveText('Correct!');
  await expect(sara.getByTestId('result-text')).toHaveText('Not quite');
  await expect(ali.getByTestId('player-rank')).toHaveText('1st');
  await expect(host.getByTestId('leaderboard')).toContainText('Ali');

  // 4. Question 2 — nobody answers, host reveals manually
  await host.getByTestId('next-question').click();
  await expect(host.getByTestId('host-question')).toContainText('Terraform');
  await host.getByTestId('skip-question').click();
  await expect(sara.getByTestId('result-text')).toHaveText("Time's up");

  // 5. End the game early by skipping through remaining questions
  for (let i = 2; i < 8; i++) {
    await host.getByTestId('next-question').click();
    await expect(host.getByTestId('host-question')).toBeVisible();
    await host.getByTestId('skip-question').click();
    await expect(host.getByTestId('next-question')).toBeVisible();
  }
  await host.getByTestId('next-question').click(); // "Final results"

  // 6. Podium + final ranks
  await expect(host.getByTestId('podium-1')).toHaveText('Ali');
  await expect(ali.getByTestId('final-rank')).toHaveText('1st of 2');
  await expect(sara.getByTestId('final-rank')).toHaveText('2nd of 2');

  // 7. Result saved to PostgreSQL → appears in all-time leaderboard
  const lb = await (await host.request.get('/api/leaderboard')).json();
  expect(lb.some((r) => r.name === 'Ali')).toBeTruthy();

  await Promise.all([hostCtx.close(), aliCtx.close(), saraCtx.close()]);
});
