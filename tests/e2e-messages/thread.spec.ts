import { test, expect, type Page } from 'playwright/test';

const MOCK = 'http://127.0.0.1:54399';
const BUYER = 'aaaaaaaa-0000-4000-8000-000000000001';
const SELLER = 'aaaaaaaa-0000-4000-8000-000000000002';
const LISTING = 'bbbbbbbb-0000-4000-8000-000000000001';
const CONV = 'cccccccc-0000-4000-8000-000000000001';
const THREAD = `/messages/${CONV}`;
const PHRASE = 'はじめまして。こちらの車両は購入可能でしょうか？';

const post = (path: string, body: unknown) =>
  fetch(MOCK + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const state = async () => (await fetch(`${MOCK}/__state`)).json();

async function login(page: Page, uid = BUYER) {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const session = {
    access_token: `${enc({ alg: 'HS256' })}.${uid}.x`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp,
    user: { id: uid, email: 'test@example.com' },
  };
  await page.context().addCookies([{ name: 'sb-127-auth-token', value: `base64-${enc(session)}`, domain: 'localhost', path: '/' }]);
}

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(12)]);
const pick = (page: Page, name: string, mimeType: string, buffer: Buffer) => page.locator('input[type=file]').setInputFiles({ name, mimeType, buffer });

const many = (n: number) => Array.from({ length: n }, (_, i) => ({
  id: `dddddddd-0000-4000-8000-${String(i).padStart(12, '0')}`, conversation_id: CONV, sender_id: i % 2 ? BUYER : SELLER,
  body: `過去のメッセージ${i + 1}`, attachment_url: null, created_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
}));

const input = (page: Page) => page.getByRole('textbox', { name: 'メッセージ' });
const sendBtn = (page: Page) => page.getByRole('button', { name: /^送信/ });
const bubble = (page: Page, text: string) => page.locator('p.whitespace-pre-wrap', { hasText: text });

/** 画面内に全部入っていて、中央を押したときに本人（または中身）に当たる＝何にも隠れていない */
async function expectTappable(page: Page, loc: ReturnType<typeof input>) {
  await expect(loc).toBeInViewport({ ratio: 1 });
  for (const f of [0.1, 0.5, 0.9]) {
    const hit = await loc.evaluate((el, y) => {
      const r = el.getBoundingClientRect();
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * y);
      return !!t && el.contains(t);
    }, f);
    expect(hit, `上から${f * 100}%の位置が隠れていない`).toBe(true);
  }
}

test.beforeEach(async ({ page }) => {
  await post('/__reset', {});
  // 外部（フォントなど）へは出ない
  await page.route((u) => !['localhost', '127.0.0.1'].includes(u.hostname), (r) => r.abort());
  await login(page);
});

test.describe('スマホ 390x844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const [name, n] of [['0件', 0], ['40件', 40]] as const) {
    test(`メッセージ${name}：入力欄と送信ボタンが初期表示から全部見えて押せる`, async ({ page }) => {
      await post('/__reset', { messages: many(n) });
      await page.goto(THREAD);
      await expectTappable(page, input(page));
      await expectTappable(page, sendBtn(page));
      await expect(page.locator('[data-bottom-nav]')).toHaveCount(0);
      await expect(page.locator('footer')).toBeHidden();
      if (n) {
        const last = bubble(page, `過去のメッセージ${n}`);
        await expectTappable(page, last);
      }
      // いちばん上・下へスクロールしても隠れない
      for (const y of [0, 100000]) {
        await page.evaluate((v) => window.scrollTo(0, v), y);
        await expectTappable(page, input(page));
        await expectTappable(page, sendBtn(page));
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    });
  }

  test('一覧には下部メニューとフッターが出たまま。詳細へ移って戻っても出る', async ({ page }) => {
    await page.goto('/messages');
    await expect(page.locator('[data-bottom-nav]')).toBeVisible();
    await expect(page.locator('footer')).toBeVisible();
    await page.locator(`a[href="${THREAD}"]`).click();
    await expectTappable(page, input(page));
    await expect(page.locator('[data-bottom-nav]')).toHaveCount(0);
    await page.goBack();
    await expect(page.locator('[data-bottom-nav]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--bottom-nav-h'))).not.toBe('0px');
  });

  test('定型文タップは入力欄に入るだけ。編集して送信すると1件だけ届き、表示されて入力欄が空になる', async ({ page }) => {
    await page.goto(THREAD);
    await expect(sendBtn(page)).toBeDisabled();
    await page.getByRole('button', { name: /^はじめまして。/ }).tap();
    await expect(input(page)).toHaveValue(PHRASE);
    await expect(sendBtn(page)).toBeEnabled();
    await expectTappable(page, sendBtn(page));
    expect((await state()).insertCalls, 'タップだけでは送信しない').toBe(0);

    await input(page).fill(`${PHRASE}よろしくお願いします。`);
    await sendBtn(page).tap();
    // Realtime が届かなくても表示される（偽サーバーは WebSocket に応答しない）
    await expect(bubble(page, 'よろしくお願いします。')).toHaveCount(1);
    await expect(input(page)).toHaveValue('');
    await expect(sendBtn(page)).toBeDisabled();
    await expect(page.getByText('メッセージを送って取引を始めましょう。')).toHaveCount(0);

    const s = await state();
    expect(s.messages).toHaveLength(1);
    expect(s.conv.last_message_at, '相手の未読に使う最終時刻が進む').toBe(s.messages[0].created_at);
    const at = (v: string) => new Date(v).getTime();
    expect(at(s.conv.seller_last_read_at), '相手には未読になる').toBeLessThan(at(s.conv.last_message_at));
    expect(at(s.conv.buyer_last_read_at), '自分には未読にならない').toBeGreaterThanOrEqual(at(s.conv.last_message_at));
    await page.reload();
    await expect(bubble(page, 'よろしくお願いします。')).toHaveCount(1);
  });
});

test('送信中は押せない表示になり、連打しても1件だけ', async ({ page }) => {
  await post('/__control', { insertDelay: 1000 });
  await page.goto(THREAD);
  await input(page).fill('連打のテスト');
  // 同じ瞬間の3連打（state の反映前）と、Ctrl+Enter
  await sendBtn(page).evaluate((b: HTMLButtonElement) => { b.click(); b.click(); b.click(); });
  await input(page).press('Control+Enter');
  await expect(page.getByRole('button', { name: '送信中' })).toBeDisabled();
  await expect(bubble(page, '連打のテスト')).toHaveCount(1);
  await expect(input(page)).toHaveValue('');
  const s = await state();
  expect(s.insertCalls).toBe(1);
  expect(s.messages).toHaveLength(1);
});

test('保存に失敗したら理由を表示し、入力は残る。もう一度押すと送れる', async ({ page }) => {
  await post('/__control', { insertFails: true });
  await page.goto(THREAD);
  await input(page).fill('失敗のテスト');
  await sendBtn(page).click();
  await expect(page.getByRole('alert').filter({ hasText: '保存できませんでした' })).toBeVisible();
  await expect(input(page)).toHaveValue('失敗のテスト');
  await expect(sendBtn(page)).toBeEnabled();
  await post('/__control', { insertFails: false });
  await sendBtn(page).click();
  await expect(bubble(page, '失敗のテスト')).toHaveCount(1);
  await expect(page.getByText('保存できませんでした')).toHaveCount(0);
});

test('保存後に通信が切れても入力は残り、再送しても二重にならない', async ({ page }) => {
  await page.goto(THREAD);
  // サーバーには届くが、返事が画面に戻らない状態
  let cut = true;
  await page.route(`**${THREAD}`, async (r) => {
    if (r.request().method() !== 'POST' || !cut) return r.fallback();
    cut = false;
    await r.fetch();
    await r.abort();
  });
  await input(page).fill('通信切れのテスト');
  await sendBtn(page).click();
  await expect(page.getByRole('alert').filter({ hasText: '通信に失敗' })).toBeVisible();
  await expect(input(page)).toHaveValue('通信切れのテスト');
  expect((await state()).messages).toHaveLength(1);
  await sendBtn(page).click();
  await expect(input(page)).toHaveValue('');
  await expect(bubble(page, '通信切れのテスト')).toHaveCount(1);
  const s = await state();
  expect(s.insertCalls).toBe(2);
  expect(s.messages).toHaveLength(1);
});

test('画像のアップロードに失敗したら送らずに理由を表示し、文面と添付は残る', async ({ page }) => {
  await post('/__control', { uploadFails: true });
  await page.goto(THREAD);
  await page.locator('input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
  await input(page).fill('画像つき');
  await sendBtn(page).click();
  await expect(page.getByRole('alert').filter({ hasText: '画像をアップロードできませんでした' })).toBeVisible();
  await expect(input(page)).toHaveValue('画像つき');
  await expect(page.getByAltText('添付プレビュー')).toBeVisible();
  expect((await state()).insertCalls).toBe(0);
});

test('写真と動画：プレビューを確かめてから送ると、会話に表示される', async ({ page }) => {
  await page.goto(THREAD);
  await pick(page, 'a.png', 'image/png', PNG);
  await expect(page.getByAltText('添付プレビュー')).toBeVisible();
  await sendBtn(page).click();
  await expect(page.getByAltText('添付画像')).toHaveCount(1);
  await pick(page, 'IMG_1.MOV', 'video/quicktime', MP4);
  await expect(page.locator('video[aria-label="添付プレビュー"]')).toBeVisible();
  await sendBtn(page).click();
  await expect(page.locator('video[aria-label="添付動画"]')).toHaveCount(1);
  const s = await state();
  expect(s.messages[0].attachment_url).toContain(`/chat-images/${CONV}/`);
  expect(s.messages[1].attachment_url).toContain(`/listing-images/${BUYER}/chat/${CONV}/`);
});

test('実行ファイルと、名前だけ写真に変えたファイルは選んだ時点で断る', async ({ page }) => {
  await page.goto(THREAD);
  await pick(page, 'a.exe', 'application/x-msdownload', Buffer.from('MZ-exe-exe-exe'));
  await expect(page.getByRole('alert').filter({ hasText: '送れるのは写真' })).toBeVisible();
  await pick(page, 'a.png', 'image/png', Buffer.from('MZ-exe-exe-exe'));
  await expect(page.getByRole('alert').filter({ hasText: 'ファイルの中身が写真・動画ではない' })).toBeVisible();
  await expect(page.getByAltText('添付プレビュー')).toHaveCount(0);
  await expect(sendBtn(page)).toBeDisabled();
});

test('保存された中身が写真でなければ、サーバー側でも断る', async ({ page }) => {
  await post('/__control', { uploadTampered: true });
  await page.goto(THREAD);
  await pick(page, 'a.png', 'image/png', PNG);
  await sendBtn(page).click();
  await expect(page.getByRole('alert').filter({ hasText: 'ファイルの中身が写真・動画ではない' })).toBeVisible();
  expect((await state()).insertCalls).toBe(0);
});

test('出品ページの「見に行く」から開いたときも、文面は入力欄に入るだけで送信しない', async ({ page }) => {
  await page.goto(`/listings/${LISTING}/contact?intent=visit`);
  await expect(input(page)).toHaveValue(/現車を見に行きたい/);
  await expect(page).toHaveURL(new RegExp(`${THREAD}$`));
  await page.reload();
  await expect(input(page)).toHaveValue('');
  expect((await state()).insertCalls).toBe(0);
});

test('現車確認の場所：承認の前は買い手に見えず、承認後に見ると記録が残り、取り消すと見えなくなる', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await post('/__reset', { appointments: [{
    id: 'ffffffff-0000-4000-8000-000000000001', conversation_id: CONV, listing_id: LISTING, buyer_id: BUYER, seller_id: SELLER, kind: 'visit', status: 'confirmed',
    proposed_slots: [], confirmed_slot: new Date(Date.now() + 86_400_000).toISOString(), note: null, proposed_by: BUYER, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
  }] });
  const panel = page.getByTestId('viewing-location');
  await page.goto(THREAD);
  await expect(panel).toContainText('売り手が承認すると');
  await expect(panel.getByRole('button', { name: '場所を見る' })).toHaveCount(0);

  await login(page, SELLER);
  await page.goto(THREAD);
  await panel.getByLabel('住所・待ち合わせ場所').fill('テスト市テスト町1-2-3');
  await panel.getByRole('button', { name: '承認して場所を見せる' }).click();
  await expect(panel).toContainText('まだ見ていません');

  await login(page, BUYER);
  await page.goto(THREAD);
  expect(await page.content(), '見る前のページには住所を含めない').not.toContain('テスト町1-2-3');
  await panel.getByRole('button', { name: '場所を見る' }).click();
  await expect(panel).toContainText('テスト町1-2-3');
  expect((await state()).tables.viewing_location_views).toHaveLength(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await login(page, SELLER);
  await page.goto(THREAD);
  await expect(panel).not.toContainText('まだ見ていません');
  await panel.getByRole('button', { name: '場所の表示を取り消す' }).click();
  await expect(panel).toContainText('前回の表示は取り消しました');
  await login(page, BUYER);
  await page.goto(THREAD);
  await expect(panel).toContainText('売り手が場所の表示を取り消しました');
  expect((await state()).tables.viewing_locations[0].address).toBeNull();
});

test('参加者以外はスレッドを開けない', async ({ page }) => {
  await login(page, 'aaaaaaaa-0000-4000-8000-000000000009');
  await page.goto(THREAD);
  await expect(input(page)).toHaveCount(0);
});

test('PC：入力欄が見えて送信でき、フッターは残る', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await post('/__reset', { messages: many(40) });
  await page.goto(THREAD);
  await expectTappable(page, input(page));
  await expectTappable(page, sendBtn(page));
  await expect(bubble(page, '過去のメッセージ40')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('footer')).toBeVisible();
  await input(page).fill('PCから送信');
  await input(page).press('Control+Enter');
  await expect(bubble(page, 'PCから送信')).toBeInViewport({ ratio: 1 });
});
