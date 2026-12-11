import { test } from 'node:test';
import assert from 'node:assert/strict';
import { genreForWeek, parseJson, ruleViolations, sanitizeArticleHtml } from '../lib/marketing/content';
import { columnIndexHtml, columnPageHtml } from '../lib/marketing/column-page';
import { publishGbpPost, publishInstagram, publishReviewReply, integrations } from '../lib/marketing/publish';
import { weekKey, isWeeklyDay } from '../lib/marketing/run';
import type { Draft, KaitoriColumnPayload } from '../lib/marketing/drafts';

test('お客様向け文面のルール（AI・本部・誇大表現・ほかの電話番号）', () => {
  assert.deepEqual(ruleViolations('担当者が確認します。お電話 050-1721-5674'), []);
  assert.ok(ruleViolations('AIが査定します').length);
  assert.ok(ruleViolations('本部が確認').length);
  assert.ok(ruleViolations('業界No.1の買取').length);
  assert.ok(ruleViolations('お電話は 03-1234-5678 へ').length);
  assert.deepEqual(ruleViolations('OpenAIやMAIL'), [], '英単語の一部は対象外');
});

test('本文HTMLの無害化：許可したタグとサイト内リンクだけ', () => {
  const h = sanitizeArticleHtml('<div class="answer">結論</div><p onclick="x()">本文<a href="https://kaitori.buymo.me/kei" target="_blank">軽</a><a href="https://evil.example/">外</a></p><script>alert(1)</script><img src=x>');
  assert.equal(h, '<div class="answer">結論</div><p>本文<a href="https://kaitori.buymo.me/kei">軽</a><a>外</a></p>');
});

test('JSONの取り出し・週の判定・ジャンルの順番', () => {
  assert.deepEqual(parseJson<{ a: number }>('```json\n{"a":1}\n```'), { a: 1 });
  assert.equal(weekKey(new Date('2026-12-16T03:00:00Z')), '2026-12-14'); // 水→その週の月曜
  assert.equal(isWeeklyDay(new Date('2026-12-14T08:00:00Z')), true); // 月曜17時(JST)
  assert.notEqual(genreForWeek(new Date('2026-12-14T00:00:00Z')).slug, genreForWeek(new Date('2026-12-21T00:00:00Z')).slug);
});

const col: Draft<KaitoriColumnPayload> = {
  id: 'x', channel: 'kaitori_column', status: 'published', title: '軽自動車を高く売るコツ', source_ref: null, scheduled_at: null, approved_by: null, approved_at: null,
  published_at: '2026-12-14T08:00:00Z', result: null, created_at: '2026-12-14T07:00:00Z', updated_at: '2026-12-14T08:00:00Z',
  payload: { slug: 'kaitori-20261214-ab12', title: '軽自動車を高く売るコツ', meta: '軽自動車の査定のポイントを解説します。', html: '<div class="answer">結論：…</div><h2>査定のポイント</h2><p>…<a href="https://kaitori.buymo.me/kei">軽自動車の買取</a></p>', genre: 'kei', faqs: [{ q: '古い軽でも売れますか？', a: '状態によって買取できます。' }], keywords: ['軽自動車 買取'] },
};

test('買取コラムのページ：正規URL・構造化データ（記事・パンくず・FAQ）・ジャンルLPへの内部リンク・査定への導線', () => {
  const h = columnPageHtml(col);
  assert.ok(h.includes('<link rel="canonical" href="https://kaitori.buymo.me/column/kaitori-20261214-ab12" />'));
  for (const t of ['"@type":"Article"', '"@type":"BreadcrumbList"', '"@type":"FAQPage"']) assert.ok(h.includes(t), t);
  for (const g of ['/kei', '/minivan', '/suv', '/import', '/jiko', '/shaken-gire', '/tasoukou']) assert.ok(h.includes(`href="${g}"`), g);
  assert.ok(h.includes('href="/#satei"') && h.includes('tel:+815017215674') && h.includes('https://lin.ee/XgqhlBu') && h.includes('/lp/track.js'));
  assert.deepEqual(ruleViolations(h.replace(/<script[\s\S]*?<\/script>/g, '')), []);
  const idx = columnIndexHtml([col]);
  assert.ok(idx.includes('href="/column/kaitori-20261214-ab12"') && idx.includes('rel="canonical" href="https://kaitori.buymo.me/column"'));
});

function mockFetch(handler: (url: string, init?: RequestInit) => Response) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const orig = globalThis.fetch;
  globalThis.fetch = (async (u: string, init?: RequestInit) => { calls.push({ url: String(u), init }); return handler(String(u), init); }) as typeof fetch;
  return { calls, restore: () => { globalThis.fetch = orig; } };
}

test('Instagram：未接続なら手動待ち／接続済みならメディア作成→公開の2段階', async () => {
  assert.equal((await publishInstagram({ caption: 'a', hashtags: [], imageUrl: 'https://x/y.jpg' })).manual, true);
  process.env.IG_USER_ID = '123'; process.env.IG_ACCESS_TOKEN = 'tok';
  const m = mockFetch((u) => new Response(JSON.stringify(u.endsWith('/media') ? { id: 'c1' } : { id: 'm1' }), { status: 200 }));
  try {
    const r = await publishInstagram({ caption: '本文', hashtags: ['車買取'], imageUrl: 'https://x/y.jpg' });
    assert.deepEqual(r, { ok: true, id: 'm1' });
    assert.match(m.calls[0].url, /\/123\/media$/); assert.match(m.calls[1].url, /\/123\/media_publish$/);
    assert.ok(String(m.calls[0].init?.body).includes('%23%E8%BB%8A%E8%B2%B7%E5%8F%96'), 'ハッシュタグがキャプションに入る');
  } finally { m.restore(); delete process.env.IG_USER_ID; delete process.env.IG_ACCESS_TOKEN; }
});

test('GBP：未接続なら手動待ち／接続済みなら投稿（＋写真）・口コミ返信', async () => {
  assert.equal((await publishGbpPost({ summary: 's', ctaUrl: 'https://kaitori.buymo.me/' })).manual, true);
  Object.assign(process.env, { GBP_CLIENT_ID: 'c', GBP_CLIENT_SECRET: 's', GBP_REFRESH_TOKEN: 'r', GBP_ACCOUNT_ID: '1', GBP_LOCATION_ID: '2' });
  const m = mockFetch((u) => new Response(JSON.stringify(u.includes('oauth2') ? { access_token: 'at' } : { name: 'accounts/1/locations/2/localPosts/9' }), { status: 200 }));
  try {
    const r = await publishGbpPost({ summary: '最新情報', ctaUrl: 'https://kaitori.buymo.me/kei', imageUrl: 'https://x/p.jpg' });
    assert.equal(r.ok, true);
    assert.ok(m.calls.some((c) => c.url.endsWith('/accounts/1/locations/2/localPosts') && String(c.init?.body).includes('"actionType":"LEARN_MORE"')));
    assert.ok(m.calls.some((c) => c.url.endsWith('/accounts/1/locations/2/media')));
    const rr = await publishReviewReply({ reviewId: 'abc', reviewText: 't', reply: 'ありがとうございます' });
    assert.equal(rr.ok, true);
    assert.ok(m.calls.some((c) => c.url.endsWith('/reviews/abc/reply') && c.init?.method === 'PUT'));
    assert.ok(integrations().find((i) => i.key === 'gbp')?.connected);
  } finally { m.restore(); for (const k of ['GBP_CLIENT_ID', 'GBP_CLIENT_SECRET', 'GBP_REFRESH_TOKEN', 'GBP_ACCOUNT_ID', 'GBP_LOCATION_ID']) delete process.env[k]; }
});
