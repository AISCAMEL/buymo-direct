import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUYMO_FC_MOCK_HTML as HTML } from '../app/mock/buymo-fc/lp-html';
import { GET } from '../app/mock/buymo-fc/route';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const PUBLIC = path.join(__dirname, '..', 'public');
const MOCK_ASSETS = path.join(PUBLIC, 'mock', 'buymo-fc');

// 表示される文字だけを取り出す（style/script/タグを除く）
// <img> を属性ごとに読む
const IMGS = (HTML.match(/<img\s[^>]*>/g) ?? []).map((tag) => {
  const attrs: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-z-]+)="([^"]*)"/g)) attrs[m[1]] = m[2];
  return { tag, ...attrs } as Record<string, string> & { tag: string };
});

// 指定 id の <section> の中身
const sectionById = (id: string) => {
  const start = HTML.indexOf(`id="${id}"`);
  if (start < 0) return '';
  const open = HTML.lastIndexOf('<section', start);
  return HTML.slice(open, HTML.indexOf('</section>', start));
};

// 使ってよい画像（自社の既存素材と、このモック用に作ったSVG）
const ALLOWED_IMAGES = new Set([
  '/brand/buymo-logo-white.png',
  '/images/buymo/hero-premium.webp',
  '/hero-seminar.jpg',
  '/images/buymo/sell-appraisal.webp',
  '/images/buymo/quality-inspection.webp',
  '/images/kaitori/blog/takaku-uru-consult.webp',
  '/images/buymo/buy-card.webp',
  '/mock/buymo-fc/issue-banner.svg',
  '/mock/buymo-fc/system-screens.svg',
  '/mock/buymo-fc/roles-banner.svg',
  '/mock/buymo-fc/price-band.svg',
  '/mock/buymo-fc/flow-banner.svg',
  '/mock/buymo-fc/leads-banner.svg',
]);

const BANNED = [
  '掲載店', '無料登録', '掲載無料', '掲載', '無料',
  'BUYMO Direct', 'BUYMO ダイレクト', 'BUYMOダイレクト', 'Direct', 'ダイレクト',
  'No.1', 'NO.1', 'No1', 'ナンバーワン', '業界初', '日本一', '業界最大', '業界最安', '満足度', '実績',
  '加盟店数', '成約数', '年収', '月収', '利益', '儲', '稼げ', '高収入', '確実に', '絶対',
];

const TEXT = HTML.replace(/<style>[\s\S]*?<\/style>/g, '')
  .replace(/<script>[\s\S]*?<\/script>/g, '')
  .replace(/<[^>]+>/g, ' ');

test('禁止語が入っていない（HTML全体）', () => {
  for (const w of BANNED) assert.equal(HTML.includes(w), false, `禁止語が含まれている: ${w}`);
});

test('構成名（メタ用語）をページに出さない', () => {
  for (const w of ['PASONA', 'Problem', 'Affinity', 'Solution', 'Offer', 'Narrowing', 'Action']) {
    assert.equal(HTML.toLowerCase().includes(w.toLowerCase()), false, `構成名が含まれている: ${w}`);
  }
});

test('料金表は確定条件どおり', () => {
  const row = (item: string, amount: string, tax: string) =>
    HTML.includes(`<div class="it">${item}</div><div class="am">${amount}`) && HTML.includes(`<div class="tx">${tax}</div>`);
  assert.ok(row('加盟金', '550,000円<small>税別</small>', '税別'));
  assert.ok(row('保証金', '100,000円<small>税込</small>', '税込'));
  assert.ok(row('月額', '55,000円<small>税別</small>', '税別'));
  assert.ok(HTML.includes('<div class="it">出品料・成約手数料</div><div class="am">別途</div>'));
  assert.ok(TEXT.includes('システム料22,000円を含む'));
  assert.ok(TEXT.includes('詳細は資料請求・相談時にご案内'));
  // 料金以外の金額（円）を書いていない
  const yen = TEXT.match(/[0-9][0-9,]*\s*円/g) ?? [];
  const allowed = new Set(['550,000円', '100,000円', '55,000円', '22,000円']);
  for (const y of yen) assert.ok(allowed.has(y.replace(/\s+/g, '')), `想定外の金額: ${y}`);
  // 加盟金・保証金・月額の組み合わせが崩れていない（月額以外にシステム料を書かない）
  assert.equal((TEXT.match(/22,000円/g) ?? []).length >= 1, true);
});

test('必要な構成がそろっている', () => {
  for (const s of [
    'id="issues"', 'id="check"', 'id="system"', 'id="roles"', 'id="price"', 'id="judge"', 'id="faq"', 'id="apply"',
    '本部が担うこと', '加盟者が担うこと', '向いている人', '向いていない人', '確認すべき質問', '検討の進め方',
    '入力', '処理', '出力', '別途かかる費用', '加盟の申し込みではありません',
  ]) {
    assert.ok(HTML.includes(s), `見当たらない: ${s}`);
  }
  assert.ok((HTML.match(/class="sc"/g) ?? []).length >= 6, 'セルフチェックの項目');
  assert.ok(HTML.includes('件数・時期・収益をお約束するものではありません'));
});

test('集客の方法：2つの方法を、接点→本部→加盟者→査定・相談の流れで示す', () => {
  const sec = sectionById('leads');
  assert.ok(sec, '集客の方法のセクションがない');
  // 仕組みの直後、分担の前に置く
  const at = HTML.indexOf('id="leads"');
  assert.ok(HTML.indexOf('id="system"') < at && at < HTML.indexOf('id="roles"'), '仕組みと分担のあいだに置く');
  assert.ok(HTML.includes('<a href="#leads">集客</a>'), 'ページ内ナビに追加');
  // 2つの方法
  assert.ok(sec.includes('本部専用の査定案件から'));
  assert.ok(sec.includes('本部の広告案件から'));
  const cards = sec.match(/<article class="lm[\s\S]*?<\/article>/g) ?? [];
  assert.equal(cards.length, 2);
  for (const c of cards) {
    const keys = [...c.matchAll(/<span class="k [a-z]+">([^<]+)<\/span>/g)].map((m) => m[1]);
    assert.deepEqual(keys, ['接点', '本部', '加盟者', '査定・相談'], '流れの順番');
    assert.ok(c.includes('資料請求・相談で確認すること'));
    for (const w of ['配分の条件', '対象エリア', '費用の扱い']) assert.ok(c.includes(w), `確認事項: ${w}`);
  }
  assert.ok(cards[1].includes('広告を見た方からの問い合わせ'));
  assert.ok(cards[1].includes('広告の媒体・内容'));
  // 保証しない旨と、未確定事項を相談で確認する旨
  assert.ok(sec.includes('集客や案件の獲得、案件の件数・時期・収益をお約束するものではありません'));
  assert.ok(sec.includes('詳細は資料請求・相談で確認してください'));
  // 保証・成果・数字をうかがわせる表現を書かない
  const text = sec.replace(/<[^>]+>/g, ' ');
  assert.equal(/必ず|保証|確約|確実|成果|見込め|安定|集客できます|獲得できます|円|％|%|[0-9０-９][0-9０-９,]*\s*(万|件|台|社|店|人|倍|割)/.test(text), false, `保証・数字の表現: ${text.match(/必ず|保証|確約|確実|成果|見込め|安定|円|％|%|[0-9０-９]+\s*(万|件|台|社|店|人|倍|割)/)?.[0]}`);
});

test('見出し番号が順に並ぶ', () => {
  const nos = [...HTML.matchAll(/<span class="no">(\d+)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(nos, ['01', '02', '03', '04', '05', '06', '07', '08', '09']);
});

test('noindex とモック表示・送信しないフォーム', () => {
  assert.ok(HTML.includes('<meta name="robots" content="noindex, nofollow'));
  assert.ok(HTML.includes('確認用モック'));
  assert.equal(/<form[^>]*\saction=/.test(HTML), false, 'form に action を付けない');
  assert.equal(/type="submit"/.test(HTML), false, '送信ボタンを置かない');
  assert.equal(/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|document\.cookie|indexedDB/.test(HTML), false, '送信・保存の処理を入れない');
});

test('画像：自社素材とモック用SVGだけを使い、ファイルが実在する', () => {
  assert.ok(IMGS.length >= 13, `画像が少ない: ${IMGS.length}`);
  for (const img of IMGS) {
    assert.ok(img.src, `src がない: ${img.tag}`);
    assert.ok(img.src.startsWith('/'), `外部の画像を参照しない: ${img.src}`);
    assert.ok(ALLOWED_IMAGES.has(img.src), `許可していない画像: ${img.src}`);
    const file = path.join(PUBLIC, img.src);
    assert.ok(existsSync(file) && statSync(file).size > 0, `ファイルがない: ${img.src}`);
  }
  // 用意した画像はすべて使っている
  const used = new Set(IMGS.map((i) => i.src));
  for (const src of ALLOWED_IMAGES) assert.ok(used.has(src), `使われていない: ${src}`);
  // CSS の背景画像などで別の画像を読み込まない
  assert.equal(/url\((?!#)/.test(HTML), false, 'CSS で画像を読み込まない');
});

test('画像：alt・サイズ指定・遅延読み込み', () => {
  for (const img of IMGS) {
    assert.ok(img.alt && img.alt.trim().length >= 4, `alt がない・短い: ${img.src}`);
    for (const w of BANNED) assert.equal(img.alt.includes(w), false, `alt に禁止語: ${w}`);
    assert.match(img.width ?? '', /^\d+$/, `width がない: ${img.src}`);
    assert.match(img.height ?? '', /^\d+$/, `height がない: ${img.src}`);
  }
  const content = IMGS.filter((i) => i.src !== '/brand/buymo-logo-white.png');
  const hero = content.filter((i) => i.fetchpriority === 'high');
  assert.equal(hero.length, 1, 'ヒーロー画像は1枚だけ優先読み込み');
  assert.equal(hero[0].src, '/images/buymo/hero-premium.webp');
  assert.equal(hero[0].loading, undefined, 'ヒーロー画像は遅延させない');
  for (const img of content) {
    if (img === hero[0]) continue;
    assert.equal(img.loading, 'lazy', `loading="lazy" がない: ${img.src}`);
  }
  // 写真には「イメージ」である旨を添える
  const photos = content.filter((i) => !i.src.endsWith('.svg'));
  for (const img of photos) assert.ok(img.alt.includes('イメージ'), `写真の alt にイメージ表記: ${img.src}`);
  assert.ok((TEXT.match(/写真はイメージです/g) ?? []).length >= photos.length, '写真ごとに「写真はイメージです」');
});

test('画像：各セクションに画像・バナーが入っている', () => {
  for (const id of ['top', 'issues', 'check', 'system', 'leads', 'roles', 'price', 'judge', 'apply']) {
    assert.match(sectionById(id), /<img\s/, `画像がないセクション: ${id}`);
  }
  // フォームの直前に CTA バナー
  const cta = HTML.indexOf('class="ctaban"');
  assert.ok(cta > 0 && cta < HTML.indexOf('id="apply"'), 'フォーム直前の CTA バナー');
  assert.match(sectionById('ctaban-h'), /<img\s[^>]*class="bg"/);
});

test('モック用SVG：禁止語・金額・外部参照・スクリプトを含まない', () => {
  const files = readdirSync(MOCK_ASSETS).filter((f) => f.endsWith('.svg'));
  assert.equal(files.length, 6);
  for (const f of files) {
    const svg = readFileSync(path.join(MOCK_ASSETS, f), 'utf8');
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="'), `SVG の形式: ${f}`);
    assert.equal(/<script|on[a-z]+=|<image|<foreignObject/i.test(svg), false, `スクリプト・埋め込みを含まない: ${f}`);
    const urls = svg.match(/https?:\/\/[^"\s)]+/g) ?? [];
    for (const u of urls) assert.equal(u, 'http://www.w3.org/2000/svg', `外部参照: ${f} ${u}`);
    for (const w of BANNED) assert.equal(svg.includes(w), false, `SVG に禁止語: ${f} ${w}`);
    assert.equal(/円|％|%|[0-9０-９][0-9０-９,]*\s*(万|件|台|社|店|人)/.test(svg.replace(/<[^>]+>/g, ' ')), false, `SVG に金額・数量を書かない: ${f}`);
    for (const w of ['PASONA', 'Problem', 'Affinity', 'Solution', 'Offer', 'Narrowing', 'Action']) {
      assert.equal(svg.toLowerCase().includes(w.toLowerCase()), false, `SVG に構成名: ${f} ${w}`);
    }
  }
});

test('プレビューでは表示、本番では 404', async () => {
  const prev = process.env.VERCEL_ENV;
  try {
    process.env.VERCEL_ENV = 'preview';
    const ok = GET();
    assert.equal(ok.status, 200);
    assert.match(ok.headers.get('x-robots-tag') ?? '', /noindex/);
    process.env.VERCEL_ENV = 'production';
    const ng = GET();
    assert.equal(ng.status, 404);
  } finally {
    if (prev === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prev;
  }
});
