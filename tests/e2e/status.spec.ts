import { test, expect, type Page } from 'playwright/test';

// /status の照会フォーム（スマホ幅）。/api/status は差し替えて、申込データには触れない。
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const CASE = { kind: 'board', id: 'CS-9999', date: '2026/12/21', stage: '査定中', step: 1, title: '車買取（テスト）', amount: null };

async function mockStatus(page: Page, body: unknown, status = 200, delayMs = 300) {
  await page.route('**/api/status', async (route) => {
    await new Promise((r) => setTimeout(r, delayMs));
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  });
}

async function submit(page: Page) {
  await page.goto('/status');
  await page.getByLabel('メールアドレス').fill('taro@example.com');
  await page.getByLabel('携帯番号の下4桁').fill('1234');
  const btn = page.locator('form button[type="submit"]');
  await btn.click();
  return btn;
}

test.describe('申込状況の照会', () => {
  test('見つかったら完了メッセージを出し、照会結果へスクロールし、ボタンが戻る', async ({ page }) => {
    await mockStatus(page, { ok: true, cases: [CASE] });
    const btn = await submit(page);
    await expect(btn).toBeDisabled();
    await expect(btn).toHaveText('確認しています…');
    await expect(page.getByRole('status').filter({ hasText: '確認できました（1件）' })).toBeVisible();
    await expect(btn).toBeEnabled();
    await expect(btn).toHaveText('申込状況を見る');
    const result = page.locator('[data-part="lookup-result"]');
    await expect(result.getByRole('heading', { name: '照会結果' })).toBeVisible();
    await expect(result).toContainText('CS-9999');
    await expect(result.getByText('✓ 確認できました（1件）')).toBeInViewport();
    await expect(result.getByRole('heading', { name: '照会結果' })).toBeInViewport();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  });

  test('見つからないときは、その旨をボタンの近くに出す', async ({ page }) => {
    await mockStatus(page, { ok: true, cases: [] });
    const btn = await submit(page);
    const notice = page.locator('[data-part="lookup-notice"]');
    await expect(notice).toContainText('お申し込みは見つかりませんでした。');
    await expect(notice).toBeInViewport();
    await expect(btn).toBeEnabled();
    await expect(page.locator('[data-part="lookup-result"]')).toHaveCount(0);
  });

  test('エラーのときもメッセージを出し、ボタンが戻る', async ({ page }) => {
    await mockStatus(page, { ok: false, error: '携帯電話番号の下4桁が一致しません。お申し込み時の番号をご確認ください。' }, 404);
    const btn = await submit(page);
    await expect(page.locator('[data-part="lookup-notice"]')).toContainText('下4桁が一致しません');
    await expect(btn).toBeEnabled();
  });

  test('通信に失敗しても、メッセージを出してボタンが戻る', async ({ page }) => {
    await page.route('**/api/status', (route) => route.abort());
    const btn = await submit(page);
    await expect(page.locator('[data-part="lookup-notice"]')).toContainText('通信に失敗しました');
    await expect(btn).toBeEnabled();
  });
});
