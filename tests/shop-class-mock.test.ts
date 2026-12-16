import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SELLER_CLASS_LABEL, SHOP_CLASS_ORDER } from '../lib/shop-class';
import { SELLER_KIND_LABEL, sellerKind } from '../lib/listing-kind';
import { LISTING_FLOW, FRANCHISE_FLOW, FRANCHISE_PERKS, CAMPAIGN_PLAN } from '../lib/shop-flows';

const ROOT = path.resolve(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const RECRUIT_PAGES = ['app/for-shops/page.tsx', 'app/for-shops/apply/page.tsx', 'app/fc/page.tsx', 'app/for-shops/flow/page.tsx', 'app/fc/flow/page.tsx', 'lib/shop-flows.ts', 'components/MockFlow.tsx'];
const MOCK_PAGES = [...RECRUIT_PAGES.filter((p) => p.startsWith('app/')), 'app/mock/page.tsx', 'app/mock/dealers/page.tsx', 'app/mock/dealers/[sample]/page.tsx', 'app/mock/listing-seller/page.tsx'];

/** JSX の文字列部分だけ（import 行・コメントを除く）。 */
function visibleText(src: string): string {
  return src.split('\n').filter((l) => !/^\s*(import |\/\/|\*|\/\*)/.test(l)).join('\n');
}

test('募集ページ（掲載店・加盟店）に金額を出さない', () => {
  for (const p of RECRUIT_PAGES) {
    const t = visibleText(read(p));
    assert.doesNotMatch(t, /[0-9０-９][0-9０-９,，]*\s*(円|万円)|¥|￥|[0-9]+\s*[%％]/, `${p} に金額がある`);
    assert.doesNotMatch(t, /加盟金は|月会費は|ロイヤリティ/, `${p} に費用の具体的な記載`);
  }
  const shops = visibleText(read('app/for-shops/page.tsx'));
  assert.ok(shops.includes('掲載は無料') && shops.includes('成果課金'), '掲載店ページは仕組みの説明（掲載無料・成果課金）');
  assert.ok(shops.includes('個別にご案内'), '単価は個別案内');
});

test('掲載店募集と加盟店募集は入口・文言を分け、お互いは別窓口として案内だけする', () => {
  const shops = read('app/for-shops/page.tsx');
  const fc = read('app/fc/page.tsx');
  assert.ok(shops.includes('BUYMO Direct 掲載店募集') && !shops.includes('加盟店の特典'));
  assert.ok(fc.includes('BUYMO加盟店募集') && !fc.includes('掲載を申し込む'));
  assert.ok(shops.includes('href="/fc"') && fc.includes('href="/for-shops"'), '相互に別窓口のリンク');
  assert.ok(shops.includes('href="/for-shops/apply"'));
});

test('モックは検索に載せず、モックであることを表示し、送信しない', () => {
  for (const p of MOCK_PAGES) {
    const s = read(p);
    assert.match(s, /robots: \{ index: false, follow: false \}/, `${p} noindex`);
    assert.ok(s.includes('<MockNotice'), `${p} にモック表示`);
    assert.ok(!/['"]use server['"]|action=\{|onSubmit|fetch\(|from\(['"]/.test(s), `${p} が送信・DB アクセスしている`);
  }
  for (const p of ['app/for-shops/apply/page.tsx', 'app/fc/page.tsx']) {
    const s = read(p);
    assert.ok(s.includes('type="button" disabled'), `${p} の申込ボタンは押せない`);
    assert.ok(!/type="submit"/.test(s));
  }
  const sitemap = read('app/sitemap.ts');
  for (const u of ['/for-shops', '/fc', '/mock']) assert.ok(!sitemap.includes(`'${u}`), `sitemap に ${u}`);
});

test('お客様向けの文言に「AI」「本部」を使わない（新しいページ）', () => {
  for (const p of [...MOCK_PAGES, 'lib/shop-class.ts', 'app/mock/samples.ts', 'components/ShopClassBadge.tsx', 'components/MockNotice.tsx', 'lib/shop-flows.ts', 'components/MockFlow.tsx']) {
    const t = visibleText(read(p));
    assert.doesNotMatch(t, /(?<![A-Za-z])AI(?![A-Za-z])|本部/, p);
  }
});

test('販売者区分は4つ（BUYMO加盟店／BUYMO掲載店／BUYMO直営／個人）。実データの判定はまだ変えない', () => {
  assert.deepEqual(Object.values(SELLER_CLASS_LABEL).sort(), ['BUYMO加盟店', 'BUYMO掲載店', 'BUYMO直営', '個人'].sort());
  assert.deepEqual(SHOP_CLASS_ORDER, ['direct', 'franchise', 'listing']);
  assert.equal(sellerKind({ dealer_id: 'x' }), 'dealer');
  assert.equal(SELLER_KIND_LABEL.dealer, '販売店');
  // 区分の定義は /mock 配下と募集ページでだけ使う（実データのページはまだ使わない）
  for (const p of ['app/dealers/page.tsx', 'app/dealers/[id]/page.tsx', 'app/listings/[id]/page.tsx']) {
    assert.ok(!read(p).includes('shop-class'), `${p} が区分定義を使っている`);
  }
});

test('呼称整理：実データのページで、すべての店を「加盟店」と呼ばない', () => {
  assert.ok(!read('components/SellerTrustPanel.tsx').includes('認定加盟店'));
  assert.ok(!read('lib/listing-kind.ts').includes('加盟の販売店'));
  assert.ok(!read('components/QuickFilters.tsx').includes("'加盟店', params"));
  const d = read('app/dealers/page.tsx');
  assert.ok(!d.includes('全国のBUYMO店舗・加盟店') && !d.includes('地元のBUYMO加盟店へ'));
  const di = read('app/dealers/[id]/page.tsx');
  assert.ok(!di.includes('| BUYMO 加盟店') && !di.includes('加盟店一覧に戻る'));
});

test('既存の金額表示・申込処理のファイルは変えていない（第1段階の範囲）', () => {
  // 変更していないことは git の差分で確認する。ここでは金額の既定値が残っていることだけ確かめる。
  const cfg = read('lib/pricing-config.ts');
  assert.ok(cfg.includes('membershipMonthlyFee: 33000') && cfg.includes('joiningFee: 550000'));
});

test('掲載店・加盟店の流れ：誰が何をするかを分け、加盟店だけの特典は加盟店の流れにだけ出す', () => {
  for (const flow of [LISTING_FLOW, FRANCHISE_FLOW]) {
    const actors = new Set(flow.map((s) => s.actor));
    assert.ok(actors.has('shop') && actors.has('buymo'), '店舗側と BUYMO 側の両方がある');
  }
  assert.equal(LISTING_FLOW[0].title.includes('掲載店募集'), true);
  assert.equal(LISTING_FLOW[LISTING_FLOW.length - 1].title, '掲載開始');
  assert.ok(LISTING_FLOW.every((s) => !s.perkStart), '掲載店に加盟店の特典は出さない');
  assert.ok(!JSON.stringify(LISTING_FLOW).includes('加盟'), '掲載店の流れに加盟の文言を混ぜない');
  const firstPerk = FRANCHISE_FLOW.findIndex((s) => s.perkStart);
  assert.ok(firstPerk > FRANCHISE_FLOW.findIndex((s) => s.title.includes('契約')), '特典は契約の後から');
  for (const perk of FRANCHISE_PERKS) assert.ok(JSON.stringify(FRANCHISE_FLOW.slice(firstPerk)).includes(perk.replace('BUYMO Directでの', '')), perk);
  // 実メール・実アップロード・実申込はしない（見た目だけ）
  for (const p of ['app/for-shops/flow/page.tsx', 'app/fc/flow/page.tsx', 'components/MockFlow.tsx']) {
    const s = read(p);
    assert.ok(!/<form|<input|type="file"|type="submit"/.test(s), `${p} にフォーム・アップロード`);
  }
  assert.ok(read('app/for-shops/page.tsx').includes('href="/for-shops/flow"'));
  assert.ok(read('app/fc/page.tsx').includes('href="/fc/flow"'));
  for (const h of ['/for-shops/flow', '/fc/flow']) assert.ok(read('app/mock/page.tsx').includes(`'${h}'`), `目次に ${h}`);
});

test('キャンペーンは案として期間だけ見せ、金額は出さない', () => {
  assert.equal(CAMPAIGN_PLAN.status, '案（未確定）');
  assert.deepEqual(CAMPAIGN_PLAN.phases.map((p) => p.state), ['無料', '半額', '通常課金']);
  assert.doesNotMatch(JSON.stringify(CAMPAIGN_PLAN), /円|¥|[0-9]+\s*[%％]/);
  assert.ok(CAMPAIGN_PLAN.appliesTo.some((a) => a.plan.includes('未定')), '決まっていない対象は「未定」と出す');
});

test('目次にサイトの役割分担（kaitori.buymo.me と buymo.me）を出す', () => {
  const m = read('app/mock/page.tsx');
  assert.ok(m.includes('data-role-map'));
  for (const w of ['kaitori.buymo.me', '買取ブログ', '都道府県ページ', 'BUYMO Direct 車両検索', '無料査定', '出品']) assert.ok(m.includes(w), w);
});
