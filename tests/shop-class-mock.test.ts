import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SELLER_CLASS_LABEL, SHOP_CLASS_ORDER } from '../lib/shop-class';
import { SELLER_KIND_LABEL, sellerKind } from '../lib/listing-kind';
import { SHOP_TAB_CONTENT, LISTING_PASONA, shopTabFrom, shopTabHref } from '../lib/shop-tabs';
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
  // 加盟店の特典は「BUYMO加盟店」タブだけ。掲載店タブの中身に特典が無いことは種別タブのテストで確認する
  assert.ok(shops.includes('BUYMO Direct 掲載店募集') && shops.includes('c.perks ?'));
  assert.ok(fc.includes('BUYMO加盟店募集') && !fc.includes('掲載を申し込む'));
  assert.ok(shops.includes('href="/fc"') && fc.includes("shopTabHref('listing')"), '相互に別窓口のリンク');
  assert.equal(SHOP_TAB_CONTENT.listing.cta.href, '/for-shops/apply');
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
  assert.equal(SHOP_TAB_CONTENT.listing.flowHref, '/for-shops/flow');
  assert.equal(SHOP_TAB_CONTENT.franchise.flowHref, '/fc/flow');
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

test('種別タブ：初期表示は掲載店、?type=franchise で加盟店。掲載店側に加盟店の特典を出さない', () => {
  assert.equal(shopTabFrom(undefined), 'listing');
  assert.equal(shopTabFrom('franchise'), 'franchise');
  assert.equal(shopTabFrom(['franchise']), 'franchise');
  assert.equal(shopTabFrom('xxx'), 'listing');
  assert.equal(shopTabHref('franchise'), '/for-shops?type=franchise#tabs');
  const l = SHOP_TAB_CONTENT.listing, f = SHOP_TAB_CONTENT.franchise;
  assert.equal(l.perks, null);
  assert.doesNotMatch(JSON.stringify(l), /研修|案件|優先表示|バッジ|加盟/, '掲載店の中身に加盟店の特典・加盟の文言');
  assert.equal(l.cta.href, '/for-shops/apply');
  assert.deepEqual(f.perks?.map((p) => p.t), ['研修', '買取案件の配分', '優先表示', '加盟店バッジ']);
  assert.equal(f.cta.href, '/fc#apply');
  assert.match(f.cta.label, /資料請求・セミナー/);
  assert.doesNotMatch(JSON.stringify(SHOP_TAB_CONTENT), /[0-9０-９][0-9０-９,，]*\s*(円|万円)|¥|￥|[0-9]+\s*[%％]/);
  const page = read('app/for-shops/page.tsx');
  assert.ok(page.includes('role="tablist"') && page.includes('role="tab"') && page.includes('role="tabpanel"'));
  assert.ok(page.includes('isFc ? FRANCHISE_FLOW : LISTING_FLOW'), '流れはタブごと');
  assert.ok(page.includes("perkLabel={isFc ?"), '特典の開始位置は加盟店タブだけ');
  const fc = read('app/fc/page.tsx');
  assert.ok(fc.includes("shopTabHref('listing')") && fc.includes("shopTabHref('franchise')"), '/fc から両方のタブへ');
  assert.ok(read('app/mock/page.tsx').includes("'/for-shops?type=franchise'"));
});

test('掲載店タブは PASONA の順。未実測の数字・断定・他社を下げる表現・加盟店の特典を入れない', () => {
  const page = fs.readFileSync(path.join(process.cwd(), 'app/for-shops/page.tsx'), 'utf8');
  const order = ['problem', 'affinity', 'solution', 'offer', 'narrow', 'flow'].map((k) => page.indexOf(`data-section="${k}"`));
  order.forEach((i) => assert.ok(i > 0));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.ok(page.includes('isFc ? (') && page.includes('<ListingBody />'));
  const t = JSON.stringify(LISTING_PASONA);
  assert.doesNotMatch(t, /研修|案件の配分|優先表示|加盟店バッジ/);
  assert.doesNotMatch(t, /[0-9０-９]{2,}\s*(万|千)?\s*(ビュー|PV|件|%|％|人)|[0-9０-９]+\s*(万|千)\s*(ビュー|PV|件|人)|[0-9０-９]+\s*(%|％)/);
  assert.doesNotMatch(t, /増えます|売れます|必ず|確実|劣る|高すぎ/);
  assert.match(t, /実測後に表示/);
  assert.match(t, /掲載無料/);
  assert.deepEqual([...LISTING_PASONA.action.steps], ['掲載を申し込む', '資料・掲載ガイドラインが届く', '必要書類をアップロード', '審査', '掲載開始']);
  assert.equal(LISTING_FLOW.length, 9);
  assert.equal(FRANCHISE_FLOW.length, 11);
});
