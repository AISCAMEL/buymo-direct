import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TAKAKU_URU, preparedColumn } from '../lib/marketing/prepared-columns';
import { columnPageHtml } from '../lib/marketing/column-page';
import { ruleViolations } from '../lib/marketing/content';
import type { Draft, KaitoriColumnPayload } from '../lib/marketing/drafts';

const draft = (p: KaitoriColumnPayload): Draft<KaitoriColumnPayload> => ({
  id: 't', channel: 'kaitori_column', status: 'published', title: p.title, payload: p, source_ref: null, scheduled_at: null,
  approved_by: null, approved_at: null, published_at: '2026-12-16T00:00:00Z', result: null, created_at: '2026-12-16T00:00:00Z', updated_at: '2026-12-16T00:00:00Z',
});
const html = columnPageHtml(draft(TAKAKU_URU));

test('用意済み記事：管理画面の承認チェックを通る（AI・本部・誇大表現・ほかの電話番号なし）', () => {
  assert.deepEqual(ruleViolations(JSON.stringify(TAKAKU_URU)), []);
  assert.equal(preparedColumn('takaku-uru')?.payload.slug, 'takaku-uru');
  assert.match(TAKAKU_URU.slug, /^[a-z0-9-]{3,80}$/);
});

test('旧カーメルの名前・電話・画像・導線が残っていない', () => {
  assert.doesNotMatch(html, /カーメル|CARMEL|carmel|ucars|carmelonline/i);
  const phones = html.match(/\d{2,4}-\d{2,4}-\d{3,4}/g) ?? [];
  for (const t of phones) assert.equal(t, '050-1721-5674');
  assert.doesNotMatch(html, /og-top\.jpg/);
});

test('OGP・アイキャッチは BUYMO 確定ロゴ版の画像。本文の画像3枚もある', () => {
  assert.match(html, /<meta property="og:image" content="https:\/\/kaitori\.buymo\.me\/images\/kaitori\/blog\/takaku-uru-ogp\.jpg" \/>/);
  assert.match(html, /twitter:card" content="summary_large_image"/);
  assert.match(html, /class="eyecatch"><img src="\/images\/kaitori\/blog\/takaku-uru-ogp\.webp"/);
  for (const f of ['takaku-uru-ogp.jpg', 'takaku-uru-ogp.webp', 'takaku-uru-hero.webp', 'takaku-uru-inspection.webp', 'takaku-uru-consult.webp'])
    assert.ok(fs.existsSync(path.join(process.cwd(), 'public/images/kaitori/blog', f)), f);
  for (const f of ['takaku-uru-hero.webp', 'takaku-uru-inspection.webp', 'takaku-uru-consult.webp']) assert.ok(html.includes(f), f);
  assert.ok(!fs.existsSync(path.join(process.cwd(), 'public/images/kaitori/blog/takaku-uru-ogp-generated.webp')));
});

test('導線：査定・チャット・LINE。BUYMO Direct は売り方の比較の欄だけ', () => {
  assert.match(html, /href="\/#satei"/);
  assert.match(html, /href="\/#chat"/);
  assert.match(html, /href="https:\/\/lin\.ee\/XgqhlBu"/);
  const direct = [...html.matchAll(/buymo\.me\/sell/g)].map((m) => m.index!);
  assert.equal(direct.length, 1);
  assert.ok(direct[0] > html.indexOf('id="urikata"') && direct[0] < html.indexOf('id="shorui"'));
  assert.match(fs.readFileSync(path.join(process.cwd(), 'public/lp/kaitori/index.html'), 'utf8'), /location\.hash === '#chat'/);
});

test('構造化データ：Article（画像つき）・BreadcrumbList・FAQPage。質問形の見出し', () => {
  assert.match(html, /"@type":"Article"[^]*"image":\["https:\/\/kaitori\.buymo\.me\/images\/kaitori\/blog\/takaku-uru-ogp\.jpg"\]/);
  assert.match(html, /"@type":"BreadcrumbList"/);
  assert.match(html, /"@type":"FAQPage"/);
  const h2 = [...TAKAKU_URU.html.matchAll(/<h2[^>]*>([^<]+)<\/h2>/g)].map((m) => m[1]);
  assert.ok(h2.length >= 8 && h2.every((t) => /？$/.test(t)));
  assert.doesNotMatch(TAKAKU_URU.html + JSON.stringify(TAKAKU_URU.faqs), /必ず高く|絶対|確実に高く|\d+万円/);
});

test('ほかの記事（ogImage なし）は今までどおり共通のOGP画像', () => {
  const o = columnPageHtml(draft({ slug: 'x-test', title: 't', meta: 'm', html: '<p>a</p>', faqs: [], keywords: [] }));
  assert.match(o, /og-top\.jpg/);
  assert.doesNotMatch(o, /name="robots"/);
});
