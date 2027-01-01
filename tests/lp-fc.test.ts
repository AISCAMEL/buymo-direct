import { test } from 'node:test';
import assert from 'node:assert/strict';
// バイモFC LP（本番 /lp/fc）。確認用モックで確定した内容が、そのまま本番用に入っていることを確かめる。
import { BUYMO_FC_LP_HTML as HTML } from '../app/lp/fc/lp-html';
import { GET } from '../app/lp/fc/route';
import { GET as APPLY_GET } from '../app/lp/fc/apply/route';
import { FC_LP_SOURCE, FC_LP_WISH, GENERIC_ERROR, PUBLIC_ERRORS, SITUATIONS, isSameOrigin, prepareLeadForm } from '../app/lp/fc/apply/form';
import { EMAIL_ERROR, PHONE_ERROR } from '../lib/appraisal-input';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const PUBLIC = path.join(__dirname, '..', 'public');
const ROOT = path.join(__dirname, '..');
const ASSETS = path.join(PUBLIC, 'lp', 'fc');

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

// 表示される文字だけを取り出す（style/script/タグを除く）
const toText = (html: string) =>
  html
    .replace(/<style>[\s\S]*?<\/style>/g, '')
    .replace(/<script>[\s\S]*?<\/script>/g, '')
    .replace(/<[^>]+>/g, ' ');
const TEXT = toText(HTML);

// 使ってよい画像（自社の既存素材と、このLP用に作ったSVG・特典イメージ）
const LOGOS = new Set(['/brand/buymo-logo.png', '/brand/buymo-logo-white.png']);
const PERK_IMAGES = ['hp', 'meishi', 'hanso', 'uniform', 'satei'].map((k) => `/lp/fc/perks/perk-${k}.webp`);
const ALLOWED_IMAGES = new Set([
  ...LOGOS,
  '/images/buymo/buy-card.webp',
  '/hero-seminar.jpg',
  '/images/buymo/sell-appraisal.webp',
  '/images/buymo/quality-inspection.webp',
  '/images/kaitori/blog/takaku-uru-consult.webp',
  '/images/buymo/hero-premium.webp',
  '/lp/fc/five-functions.svg',
  '/lp/fc/system-screens.svg',
  '/lp/fc/leads-banner.svg',
  '/lp/fc/roles-banner.svg',
  '/lp/fc/price-band.svg',
  '/lp/fc/steps-banner.svg',
  // 加盟プレゼント特典の生成イメージ（文字・ロゴなし）
  ...PERK_IMAGES,
]);

const BANNED = [
  '掲載店', '無料登録', '掲載無料', '掲載', '無料',
  'BUYMO Direct', 'BUYMO ダイレクト', 'BUYMOダイレクト', 'Direct', 'ダイレクト',
  'No.1', 'NO.1', 'No1', 'ナンバーワン', '業界初', '日本一', '業界最大', '業界最安', '満足度', '実績',
  '加盟店数', '成約数', '年収', '月収', '利益', '儲', '稼げ', '高収入', '確実に', '絶対',
  // 競合LPにあるが根拠がないため使わないもの
  'キャンペーン', '期間限定', '今だけ', '先着', '残りわずか', '残り枠', '限定',
  '加盟者の声', '加盟店の声', 'オーナーの声', 'お客様の声', 'お客さまの声', '体験談',
  '収入例', '収益例', '収益モデル', '収益シミュレーション', '月商', '年商', '平均単価',
  '選ばれる理由', '人気', '話題',
  // AIや相場の誤解を招く表現
  'すべて自動', '全自動', '完全自動', '自動で判断', 'AIが判断します', 'AIが決め', '相場どおり', '相場通り', '必ず売れ', '高く売れ',
];

// 依頼文にあったが、確定表記を維持するため使わない数字・用語
const NOT_CONFIRMED = ['33万', '330,000', '33,000', '1.5%', '1.5％', '3,300', '2,200', '預託金'];

test('禁止語が入っていない（HTML全体）', () => {
  for (const w of BANNED) assert.equal(HTML.includes(w), false, `禁止語が含まれている: ${w}`);
  for (const w of NOT_CONFIRMED) assert.equal(HTML.includes(w), false, `確定していない数字・用語: ${w}`);
});

test('保証・収益の表現は「保証しない」文脈だけ', () => {
  // 「保証」は保証金と「保証はありません」だけ
  const hosho = [...TEXT.matchAll(/保証(?!金|はありません)/g)];
  assert.equal(hosho.length, 0, `保証の表現: ${hosho.map((m) => TEXT.slice(m.index! - 10, m.index! + 10)).join(' / ')}`);
  // 「収益」は否定の文の中だけ
  const okRevenue = ['価格・収益をお約束するものではありません', '集客・案件・収益の保証はありません', '件数・時期・収益をお約束するものではありません', '集客や案件・収益が約束される'];
  let rest = TEXT.replace(/\s+/g, '');
  for (const s of okRevenue) rest = rest.split(s).join('');
  assert.equal(rest.includes('収益'), false, '否定以外の文で「収益」を使わない');
  assert.equal(/必ず|確約|確実|見込め|保証します|約束します|集客できます|獲得できます|稼|儲/.test(TEXT), false, '保証・成果の断定');
});

test('PASONAの順でセクションが並ぶ（ページ上には構成名を出さない）', () => {
  const order = [...HTML.matchAll(/data-pasona="([a-z]+)"/g)].map((m) => m[1]);
  const seq = order.filter((v, i) => v !== order[i - 1]);
  assert.deepEqual(seq, ['problem', 'affinity', 'solution', 'offer', 'narrowing', 'action']);
  // FV は先頭、フォームは最後
  assert.ok(HTML.indexOf('data-part="fv"') < HTML.indexOf('data-pasona="problem"'));
  const ids = ['top', 'worries', 'empathy', 'features', 'anshin', 'functions', 'leads', 'work', 'price', 'perks', 'before', 'steps', 'faq', 'apply'];
  const pos = ids.map((id) => HTML.indexOf(`id="${id}"`));
  for (const [i, p] of pos.entries()) assert.ok(p > 0, `セクションがない: ${ids[i]}`);
  for (let i = 1; i < pos.length; i++) assert.ok(pos[i - 1] < pos[i], `順番: ${ids[i - 1]} → ${ids[i]}`);
  // 構成名はページの表示文字・見出しに出さない
  for (const w of ['PASONA', 'Problem', 'Affinity', 'Solution', 'Offer', 'Narrowing']) {
    assert.equal(TEXT.toLowerCase().includes(w.toLowerCase()), false, `表示文字に構成名: ${w}`);
  }
});

test('FV：対象（未経験・副業・新しい挑戦）と、店舗・在庫を持たない形を示す', () => {
  const fv = sectionById('top');
  for (const w of ['未経験の方', '副業で始めたい方', '新しいビジネスに挑戦したい方']) assert.ok(fv.includes(w), `対象: ${w}`);
  const h1 = toText(fv.match(/<h1[\s\S]*?<\/h1>/)?.[0] ?? '');
  for (const w of ['未経験', '副業', '店舗', '在庫']) assert.ok(h1.includes(w), `見出しに: ${w}`);
  assert.ok(fv.includes('スマホと車'));
  assert.ok(fv.includes('href="#apply" data-kind="doc"'), 'FV に CTA');
  assert.ok(fv.includes('加盟時の合計110万円（税込）') && fv.includes('300万〜500万円') && fv.includes('出品料・成約手数料は別途'), 'FV の費用表記');
});

test('お悩みと共感：5つの悩みと、一人で抱えない形', () => {
  const p = sectionById('worries');
  const pPlain = toText(p).replace(/\s+/g, '');
  for (const w of ['何から始めればいいか分からない', '査定の経験がない', '店舗や在庫に、大きな資金はかけられない', 'お客さんを、どう集めればいいか分からない', '査定価格の判断に、自信がない', '契約や書類の手続きが、難しそう']) {
    assert.ok(pPlain.includes(w), `悩み: ${w}`);
  }
  assert.equal((p.match(/<li class="rv">/g) ?? []).length, 6);
  const a = sectionById('empathy');
  assert.ok(a.includes('一人で抱える必要はありません'));
  for (const w of ['集客', '査定', '契約', '資金']) assert.ok(a.includes(`<div class="a">${w}</div>`), `抱えない領域: ${w}`);
  assert.ok(a.includes('こんな方に向いています'));
});

test('解決策：特長6つ・5つの機能・仕事の流れ7つ', () => {
  const feats = sectionById('features');
  assert.equal((feats.match(/<article class="feat/g) ?? []).length, 6);
  const fPlain = toText(feats).replace(/\s+/g, '');
  assert.ok(fPlain.includes('査定は、相場を見て本部と一緒に値決め') && fPlain.includes('契約は、システムと電子契約で'));
  const fn = sectionById('functions');
  const names = [...fn.matchAll(/<div class="fn"><span>[\s\S]*?<\/span>([^<]+)<\/div>/g)].map((m) => m[1]);
  assert.deepEqual(names, ['査定', '契約', '入金', '在庫', '再販／出口']);
  const w = sectionById('work');
  const steps = [...w.matchAll(/<li class="(fc|hq) rv"><span class="who">[^<]+<\/span><h3>([^<]+)<\/h3>/g)].map((m) => m[2]);
  assert.deepEqual(steps, ['案件を受け取る', '連絡・聞き取り', '写真の確認', '査定・説明', '契約', '本部が買取資金を立て替え', '再販']);
  assert.ok(w.includes('届く件数・時期はお約束できません'));
  assert.ok(w.includes('審査・利用条件あり'));
  assert.ok(w.includes('本部と一緒に値決めしてから、金額の考え方をお客さまに説明します'), '仕事の流れ：査定・説明');
  assert.ok(w.includes('電子契約で手続きします。進み具合はシステムで分かります'), '仕事の流れ：契約');
  // 5つの機能の査定・契約
  assert.ok(fn.includes('相場を検索して根拠を確かめる。本部と一緒に値決め'));
  assert.ok(fn.includes('契約を管理するシステムと電子契約の手続き。AIの活用で入力・確認の手間を減らし'));
  assert.ok(w.includes('本部が担うこと') && w.includes('加盟者が担うこと'));
  assert.ok(fPlain.includes('店舗・在庫を持たずに始められる形'));
  assert.ok(HTML.includes('スマホと車があれば動ける'));
});

test('初めてでも安心の2本柱：査定は相場検索→本部と値決め、契約はシステム→電子契約→AIで手間を減らす', () => {
  const sec = sectionById('anshin');
  assert.ok(sec.includes('data-pasona="solution"'));
  assert.ok(sec.includes('初めてでも安心の2本柱'));
  const pillars = sec.match(/<article class="pillar[\s\S]*?<\/article>/g) ?? [];
  assert.equal(pillars.length, 2);
  const steps = (html: string) => [...html.matchAll(/<span class="pn">\d<\/span><div><strong>([\s\S]*?)<\/strong>/g)].map((m) => toText(m[1]).replace(/\s+/g, ''));
  // 査定：入力 → 相場を検索して根拠 → 本部と一緒に値決め → お客さまへ説明
  assert.deepEqual(steps(pillars[0]), ['車両情報・写真を専用システムに入力', '相場を検索して、根拠を確認', '本部と一緒に値決め', 'お客さまへ説明']);
  assert.match(pillars[0], /<li class="key">[\s\S]*?本部と一緒に値決め[\s\S]*?一人で決めません/);
  const plain = (h: string) => toText(h).replace(/\s+/g, '');
  assert.ok(plain(pillars[0]).includes('加盟者が一人で決めるのではなく、本部と一緒に決めます'));
  assert.ok(pillars[0].includes('価格・収益をお約束するものではありません'));
  // 契約：入力・確認 → 電子契約 → AIで手間を減らし進み具合も分かる。最終確認は人
  assert.deepEqual(steps(pillars[1]), ['システム上で必要事項を入力・確認', '電子契約で手続き', 'AIの活用で手間を減らし、進み具合も分かる']);
  assert.ok(plain(pillars[1]).includes('内容の最終確認は、加盟者と本部が行います'));
  assert.ok(pillars[1].includes('利用する電子契約サービスや手続きの詳細は、資料請求・相談の際にご案内します'));
  // 確認できない具体（サービス名・精度・所要時間・法的効力）を書かない
  const text = toText(sec);
  assert.equal(/[0-9０-９]+\s*(分|秒|時間|日|営業日|%|％|割|倍)|精度|正確|法的|効力|クラウドサイン|ユーストカーハイパー|即日|即時|瞬時/.test(text), false, '確認できない具体');
  // FV・中間CTA・FAQ に短く触れる
  const fv = sectionById('top');
  assert.ok(plain(fv).includes('査定は本部と一緒に値決め') && plain(fv).includes('契約はシステムと電子契約で') && fv.includes('href="#anshin"'));
  assert.ok(HTML.includes('査定の値決めや契約の進め方も、資料と個別相談で確認できます'));
  const faq = sectionById('faq');
  assert.ok(faq.includes('査定の金額は、自分一人で決めるのですか？'));
  assert.ok(faq.includes('契約の手続きは難しくありませんか？'));
  assert.ok(faq.includes('内容の最終確認は加盟者と本部が行います'));
  // 相談で確認できること
  assert.ok(sectionById('price').includes('電子契約の手続きの流れと、利用するサービス'));
});

test('集客の入口は2つ：方法1は本部専用の査定案件、方法2は外部の広告案件', () => {
  const sec = sectionById('leads');
  assert.ok(sec, '集客の方法のセクションがない');
  assert.ok(HTML.includes('<a href="#leads">集客</a>'), 'ページ内ナビ');
  assert.ok(sec.includes('<span class="kicker">集客の入口は2つ</span>'));
  assert.ok(sec.includes('<h3 id="lm1-h">本部専用の査定案件から</h3>'), '方法1の見出しは変えない');
  assert.ok(sec.includes('<h3 id="lm2-h">外部の広告案件から</h3>'));
  const cards = sec.match(/<article class="lm[\s\S]*?<\/article>/g) ?? [];
  assert.equal(cards.length, 2);
  const keys = (c: string) => [...c.matchAll(/<span class="k [a-z]+">([^<]+)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(keys(cards[0]), ['接点', '本部', '加盟者', '査定・相談'], '方法1の流れ');
  assert.deepEqual(keys(cards[1]), ['接点', '相談へ', '加盟者', '査定・相談'], '方法2の流れ（本部を経由する書き方にしない）');
  for (const c of cards) assert.ok(c.includes('資料請求・相談で確認すること'));
  for (const w of ['配分の条件', '対象エリア', '費用の扱い']) assert.ok(cards[0].includes(w), `方法1の確認事項: ${w}`);
  for (const w of ['外部の広告案件の内容', '条件', '対象エリア', '費用の扱い']) assert.ok(cards[1].includes(w), `方法2の確認事項: ${w}`);
  const c2 = toText(cards[1]).replace(/\s+/g, '');
  assert.ok(c2.includes('外部の広告案件を接点に、広告を見た方からの問い合わせ・査定のご希望を、加盟者への相談・査定につなげる方法です'));
  // 方法2を本部が運用・用意する広告として書かない。媒体名・運営者・費用負担・配分・エリアを創作しない
  assert.equal(/本部|運用|媒体/.test(c2), false, `方法2に本部主体・媒体の記述: ${c2}`);
  assert.ok(sec.includes('集客や案件の獲得、案件の件数・時期・収益をお約束するものではありません'));
  assert.ok(sec.includes('詳細は資料請求・相談で確認してください'));
  const text = toText(sec);
  assert.equal(/成果|安定|円|％|%|[0-9０-９][0-9０-９,]*\s*(万|件|台|社|店|人|倍|割)/.test(text), false, '成果・数字の表現');
});

test('訂正：「本部の広告案件」などの旧表記がページ・図解に残っていない', () => {
  const svg = readFileSync(path.join(ASSETS, 'leads-banner.svg'), 'utf8');
  for (const src of [HTML, svg]) {
    for (const w of ['本部の広告案件', '本部の集客2方法', '集客2方法', '本部がつくる2つの接点', '広告の運用', '広告の媒体']) {
      assert.equal(src.includes(w), false, `旧表記が残っている: ${w}`);
    }
  }
  assert.ok(svg.includes('外部の広告'), '図解に外部の広告');
  // まとめの表記・分担表・費用の確認事項も整合
  const n = TEXT.replace(/\s+/g, '');
  assert.ok(n.includes('本部専用の査定案件と外部の広告案件の2つの入口から'), 'FV');
  assert.ok(n.includes('入口は2つです。1つは本部専用の査定案件、もう1つは外部の広告案件'), 'FAQ');
  const work = toText(sectionById('work')).replace(/\s+/g, '');
  assert.ok(work.includes('本部専用の査定案件の受付と、案件のお渡し'), '分担表：本部');
  assert.ok(work.includes('外部の広告案件からの問い合わせ・査定のご希望への対応'), '分担表：加盟者');
});

test('費用：加盟時の合計は税込110万円、計算例は指定の2例だけ（指定外の円表記なし）', () => {
  const row = (item: string, amount: string, tax: string) =>
    HTML.includes(`<div class="it">${item}</div><div class="am">${amount}`) && HTML.includes(`<div class="tx">${tax}</div>`);
  assert.ok(row('加盟金', '550,000円<small>税込</small>', '税込'));
  assert.ok(row('研修費', '220,000円<small>税込</small>', '税込'));
  assert.ok(row('開業サポート費', '230,000円<small>税込</small>', '税込'));
  assert.ok(row('加盟時の合計', '1,100,000円<small>税込</small>', '税込'));
  assert.equal(550_000 + 220_000 + 230_000 + 100_000, 1_100_000);
  assert.ok(HTML.includes('<div class="it">車を買い取る資金</div><div class="am">300万〜500万円</div>'));
  assert.equal(/加盟金\s*(550,000|55万)円?（税別）|99万|990,000/.test(TEXT), false, '旧表記');
  // 1台の計算例
  const calcs = (sectionById('price').match(/<article class="calc[\s\S]*?<\/article>/g) ?? []).map((c) => toText(c).replace(/\s+/g, ''));
  assert.deepEqual(calcs, [
    '軽・コンパクト落札額820,000円買取額−700,000円会場手数料・陸送費−20,000円粗利100,000円成約・出品手数料（税込）成約5,500円＋出品11,000円−16,500円手元に残る額83,500円',
    'ミニバン・SUV落札額1,720,000円買取額−1,500,000円会場手数料・陸送費−20,000円粗利200,000円成約・出品手数料（税込）成約11,000円＋出品11,000円−22,000円手元に残る額178,000円',
  ]);
  // 「粗利」は計算例（費用のセクション）の中だけ
  assert.equal(HTML.replace(sectionById('price'), '').includes('粗利'), false, '計算例の外で「粗利」を使わない');
  assert.ok(row('保証金', '100,000円<small>税込</small>', '税込'));
  assert.ok(row('月額', '55,000円<small>税別</small>', '税別'));
  assert.ok(HTML.includes('<div class="it">出品料・成約手数料</div><div class="am">別途</div>'));
  assert.ok(TEXT.includes('システム料22,000円を含む'));
  assert.ok(TEXT.includes('詳細は資料請求・相談時にご案内'));
  const yen = TEXT.match(/[0-9０-９][0-9０-９,.]*\s*(円|万円|万)/g) ?? [];
  const allowed = new Set([
    '550,000円', '500,000円', '220,000円', '200,000円', '230,000円', '100,000円', '1,100,000円', '55,000円', '22,000円',
    '55万円', '22万円', '23万円', '10万円', '110万円', '300万', '500万円',
    '820,000円', '700,000円', '20,000円', '5,500円', '11,000円', '16,500円', '83,500円', '1,720,000円', '1,500,000円', '178,000円',
  ]);
  for (const y of yen) assert.ok(allowed.has(y.replace(/\s+/g, '')), `想定外の金額: ${y}`);
  assert.equal(/[0-9０-９][0-9０-９.]*\s*[％%]/.test(TEXT), false, '率を書かない');
  // 資料請求・相談で確認できること
  const price = sectionById('price');
  assert.ok(price.includes('data-pasona="offer"'));
  for (const w of ['本部専用の査定案件の配分の条件・対象エリア・費用の扱い', '外部の広告案件の内容・条件・対象エリア・費用の扱い', '副業として始める場合の進め方', '買取資金の立て替えの審査・利用条件']) {
    assert.ok(price.includes(w), `確認できること: ${w}`);
  }
});

test('加盟プレゼント特典：費用の直後に5つ、画像はイメージ表記つき', () => {
  const sec = sectionById('perks');
  assert.ok(sec, '特典のセクションがない');
  assert.ok(sec.includes('data-pasona="offer"'));
  const p = HTML.indexOf('id="price"'), k = HTML.indexOf('id="perks"'), cb2 = HTML.indexOf('id="cb2-h"');
  assert.ok(p < k && k < cb2, '費用の直後・中間CTAの前');
  const n = toText(sec).replace(/\s+/g, '');
  assert.ok(n.includes('加盟プレゼント特典'));
  assert.ok(n.includes('開業時の準備がそろう'));
  const cards = sec.match(/<li class="perk[\s\S]*?<\/li>/g) ?? [];
  assert.equal(cards.length, 5);
  const names = cards.map((c) => (c.match(/<h3>([^<]+)<\/h3>/) ?? [])[1]);
  assert.deepEqual(names, ['紹介HP制作', '名刺制作', '販促ツール', 'ユニフォーム', '査定グッズ']);
  cards.forEach((c, i) => {
    assert.ok(c.includes(`src="${PERK_IMAGES[i]}"`), `特典${i + 1}の画像`);
    assert.match(c, /alt="[^"]*（イメージ）"/, `特典${i + 1}の alt`);
    assert.ok(c.includes('<span class="img-note">イメージ</span>'), `特典${i + 1}のイメージ表記`);
    assert.match(c, /<p>[^<]{10,}<\/p>/, `特典${i + 1}の説明`);
  });
  assert.ok(n.includes('特典の詳しい内容や条件は資料請求・相談で確認してください'));
  // 具体的な内容・数量・範囲・時期・対象を断定しない／「無料」を使わない
  assert.equal(/無料|0円|[0-9０-９]+\s*(枚|着|部|点|ページ|セット|個|ヶ月|か月|日)|全員|必ず|もれなく|すべての方/.test(n), false, `断定・数量: ${n}`);
  // FV・中間CTA・FAQ・確認事項でも触れる
  const fv = toText(sectionById('top')).replace(/\s+/g, '');
  assert.ok(fv.includes('加盟プレゼント特典紹介HP・名刺・販促ツール・ユニフォーム・査定グッズ'));
  assert.ok(sectionById('top').includes('href="#perks"'));
  assert.ok(TEXT.replace(/\s+/g, '').includes('加盟プレゼント特典の詳しい内容や、集客の2つの入口の条件'), '中間CTA');
  assert.ok(sectionById('faq').includes('加盟プレゼント特典には、何がありますか？'));
  assert.ok(sectionById('price').includes('加盟プレゼント特典の詳しい内容や条件'));
});

test('加盟プレゼント特典の画像：実在・4:3・軽量', () => {
  for (const src of PERK_IMAGES) {
    const file = path.join(PUBLIC, src);
    assert.ok(existsSync(file), `ファイルがない: ${src}`);
    const size = statSync(file).size;
    assert.ok(size > 2000 && size < 120_000, `サイズ: ${src} ${size}`);
    const buf = readFileSync(file);
    assert.equal(buf.subarray(0, 4).toString(), 'RIFF');
    assert.equal(buf.subarray(8, 12).toString(), 'WEBP');
  }
});

test('絞り込みと行動：審査・エリア・受付状況、5つのステップ、CTAの繰り返し', () => {
  const n = toText(sectionById('before')).replace(/\s+/g, '');
  for (const w of ['加盟には審査があります', '対応エリア・受付状況の確認が必要です', '集客・案件・収益の保証はありません', 'おすすめしていません']) {
    assert.ok(n.includes(w), `確認事項: ${w}`);
  }
  const s = sectionById('steps');
  const steps = [...s.matchAll(/<h3>([^<]+)<\/h3>/g)].map((m) => m[1]);
  assert.deepEqual(steps, ['資料請求・相談', '審査', '契約', '準備', '開始']);
  assert.ok((sectionById('faq').match(/<details/g) ?? []).length >= 8, 'FAQ');
  // CTA：FV・中間2か所・末尾のバナーで繰り返す（ヘッダー・追従ボタンを除いても4か所以上）
  const rows = HTML.match(/<div class="cta-row">/g) ?? [];
  assert.ok(rows.length >= 4, `CTA の繰り返し: ${rows.length}`);
  assert.ok((HTML.match(/href="#apply" data-kind="doc"/g) ?? []).length >= 6);
  assert.ok(HTML.includes('加盟の申し込みではありません'));
});

test('本番用：noindex・モック表示・モックへのリンクがない', () => {
  assert.equal(/noindex|nofollow|noarchive|nosnippet/i.test(HTML), false, 'noindex を外す');
  for (const w of ['モック', 'mock', 'Mock', '確認用', '非公開', '送信されません', 'buymo-ad-lp']) {
    assert.equal(HTML.includes(w), false, `モック・確認用の表示が残っている: ${w}`);
  }
  assert.ok(HTML.includes('<link rel="canonical" href="https://buymo.me/fc">'), '検索の正規ページは /fc（/lp/fc は広告・資料請求用）');
  assert.ok(HTML.includes('<meta property="og:url" content="https://buymo.me/lp/fc">'));
  assert.match(HTML, /<title>バイモFC 加盟店募集｜[^<]+｜BUYMO<\/title>/);
  assert.ok(existsSync(path.join(PUBLIC, 'og-image.jpg')), 'OG画像が実在する');
  assert.ok(HTML.includes('正式な条件は、契約書・資料の記載が優先します。'));
  // 外部へのリンク・読み込みはフォントと自サイト（canonical・OG）だけ
  const ext = HTML.match(/(?:href|src|content)="https?:\/\/[^"]+"/g) ?? [];
  for (const e of ext) assert.match(e, /fonts\.(googleapis|gstatic)\.com|"https:\/\/buymo\.me\//, `外部参照: ${e}`);
});

test('フォーム：既存の申込受付（/lp/fc/apply）に送り、個人情報の取り扱いに同意を取る', () => {
  const form = HTML.slice(HTML.indexOf('<form'), HTML.indexOf('</form>'));
  assert.match(form, /<form class="form" id="leadForm" action="\/lp\/fc\/apply" method="post"/);
  for (const n of ['name', 'company', 'phone', 'email', 'area', 'situation', 'message', 'kind', 'website', 'privacy_consent']) {
    assert.ok(form.includes(`name="${n}"`), `項目がない: ${n}`);
  }
  for (const n of ['name', 'phone', 'email', 'privacy_consent']) {
    assert.match(form, new RegExp(`name="${n}"[^>]*required`), `必須でない: ${n}`);
  }
  assert.match(form, /<a href="\/privacy" target="_blank" rel="noopener">プライバシーポリシー<\/a>に同意/);
  assert.match(form, /class="hp" aria-hidden="true"/, 'ハニーポット');
  assert.match(form, /type="submit"[^>]*id="leadSubmit"/);
  assert.ok(form.includes('role="alert"'), 'エラーの読み上げ');
  assert.ok(HTML.includes('[hidden]{display:none!important}'), '送信後の表示切り替え（hidden を CSS で上書きしない）');
  // 状況の選択肢は送信先の許可リストと同じ
  const opts = [...form.matchAll(/<option>([^<]+)<\/option>/g)].map((m) => m[1]);
  assert.deepEqual(opts, [...SITUATIONS]);
  // 送信は fetch（同じサイトの /lp/fc/apply）だけ。保存系APIは使わない
  assert.ok(HTML.includes("fetch(form.action"));
  assert.equal(/XMLHttpRequest|sendBeacon|localStorage|sessionStorage|document\.cookie|indexedDB/.test(HTML), false);
  assert.equal(/<form[^>]*action="https?:/.test(HTML), false, '外部へ送らない');
  // フッター：運営者・会社概要・特商法・プライバシーポリシー（既存LPと同じ並び）
  const ft = HTML.slice(HTML.indexOf('<footer'), HTML.indexOf('</footer>'));
  for (const h of ['/company', '/tokushoho', '/privacy', '/']) assert.ok(ft.includes(`href="${h}"`), `フッターのリンク: ${h}`);
  assert.ok(ft.includes('運営：合同会社アイズ／〒979-0204 福島県いわき市四倉町細谷字大町1番'));
  for (const r of ['company', 'tokushoho', 'privacy']) assert.ok(existsSync(path.join(ROOT, 'app', r)), `リンク先のページがある: /${r}`);
});

test('送信の整形：source=fc-lp・FC加盟店希望で既存の受付へ渡す', () => {
  const f = new FormData();
  f.set('kind', 'consult'); f.set('name', ' 山田 太郎 '); f.set('company', '〇〇商店'); f.set('phone', '090-3210-8765');
  f.set('email', 'taro.yamada@gmail.com'); f.set('area', '福島県いわき市'); f.set('situation', SITUATIONS[0]);
  f.set('message', '進め方を知りたい'); f.set('privacy_consent', '1');
  const r = prepareLeadForm(f);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.data.get('source'), FC_LP_SOURCE);
  assert.equal(FC_LP_SOURCE, 'fc-lp');
  assert.equal(r.data.get('business_type_wish'), FC_LP_WISH);
  assert.equal(FC_LP_WISH, 'dealer_franchise');
  assert.equal(r.data.get('name'), '山田 太郎');
  assert.equal(r.data.get('privacy_consent'), '1');
  assert.equal(r.data.get('website'), '');
  assert.equal(r.data.get('message'), `お申し込みの種類: 個別相談\n現在のご状況: ${SITUATIONS[0]}\n確認したいこと:\n進め方を知りたい`);
  // 種別が無い・不正なら資料請求、状況が許可リスト外なら入れない
  f.set('kind', 'x'); f.set('situation', '<script>'); f.delete('message');
  const r2 = prepareLeadForm(f);
  assert.ok(r2.ok && r2.data.get('message') === 'お申し込みの種類: 資料請求');
  // ハニーポットはそのまま渡す（submitLead 側で保存せずに成功扱い）
  f.set('website', 'http://spam.example');
  const r3 = prepareLeadForm(f);
  assert.ok(r3.ok && r3.data.get('website') === 'http://spam.example');
});

test('送信の整形：必須・形式・長さ・同意を確かめる', () => {
  const base = () => {
    const f = new FormData();
    f.set('name', '山田'); f.set('phone', '090-3210-8765'); f.set('email', 'a.yamada@gmail.com'); f.set('privacy_consent', '1');
    return f;
  };
  const err = (mut: (f: FormData) => void) => { const f = base(); mut(f); const r = prepareLeadForm(f); return r.ok ? '' : r.error; };
  assert.equal(err(() => {}), '');
  assert.equal(err((f) => f.delete('name')), 'お名前をご入力ください。');
  assert.equal(err((f) => f.set('phone', ' ')), '電話番号をご入力ください。');
  assert.equal(err((f) => f.set('phone', 'abc')), PHONE_ERROR);
  assert.equal(err((f) => f.delete('email')), 'メールアドレスをご入力ください。');
  assert.equal(err((f) => f.set('email', 'no-at')), EMAIL_ERROR);
  assert.equal(err((f) => f.delete('privacy_consent')), 'プライバシーポリシーへの同意が必要です。');
  assert.match(err((f) => f.set('message', 'あ'.repeat(2001))), /長すぎる/);
  assert.ok(PUBLIC_ERRORS.has('プライバシーポリシーへの同意が必要です。'));
  assert.ok(GENERIC_ERROR.includes('050-1721-5674'));
});

test('送信元の確認：別サイトからの送信を断る', () => {
  assert.equal(isSameOrigin('https://buymo.me', 'buymo.me'), true);
  assert.equal(isSameOrigin(null, 'buymo.me'), true);
  assert.equal(isSameOrigin('https://evil.example', 'buymo.me'), false);
  assert.equal(isSameOrigin('https://buymo.me.evil.example', 'buymo.me'), false);
  assert.equal(isSameOrigin('not a url', 'buymo.me'), false);
  assert.equal(isSameOrigin('https://buymo.me', null), false);
});

test('既存の申込受付：fc-lp を FC加盟店として受け、/fc 用の文面・ステップメールを使わない', () => {
  const src = readFileSync(path.join(ROOT, 'app', 'join', 'actions.ts'), 'utf8');
  assert.match(src, /DEALER_SOURCES = new Set\(\[[^\]]*'fc-lp'/);
  assert.match(src, /FRANCHISE_SOURCES = new Set\(\[[^\]]*'fc-lp'/);
  assert.ok(src.includes("const FC_LP_SOURCE = 'fc-lp';"));
  assert.ok(src.includes("isFcLp ? '/lp/fc'"), '案内リンクは /lp/fc');
  assert.ok(src.includes('資料のお送りや個別相談の日程をご案内します'), '自動返信は資料請求・相談の文面');
  assert.ok(src.includes("if (!phone) return { ok: false, error: '電話番号をご入力ください。' };"), '電話必須');
  assert.ok(src.includes(".update({ campaign_status: 'stopped' })"), '/fc 用のステップメールを止める');
  // 既存の /fc・掲載店の動線は変えない
  assert.ok(src.includes("label === 'FC加盟店' ? '/fc'"));
  assert.equal(src.includes('最初から資料はお送りしません'), false, '資料は先に送る（LPの案内に統一）');
  assert.ok(src.includes('担当より通常1〜3営業日でご連絡し、資料をお送りします。'), '/fc・掲載店の自動返信も資料を先に送る');
  assert.ok(src.includes("error: '会社名・屋号とエリアをご入力ください。'"));
  // 自動返信の fc-lp 部分に禁止語を入れない
  const fcStart = src.indexOf('(isFcLp\n      ?');
  const fcPart = src.slice(fcStart, src.indexOf('\n      : `', fcStart));
  assert.ok(fcPart.includes('資料請求・個別相談のお申し込みを受け付けました'));
  for (const w of ['無料', '最初から資料はお送りしません', '保証', '実績']) assert.equal(fcPart.includes(w), false, `自動返信に: ${w}`);
});

test('画像：自社素材とLP用SVGだけを使い、ファイルが実在する', () => {
  assert.ok(IMGS.length >= 14, `画像が少ない: ${IMGS.length}`);
  for (const img of IMGS) {
    assert.ok(img.src?.startsWith('/'), `外部の画像を参照しない: ${img.src}`);
    assert.ok(ALLOWED_IMAGES.has(img.src), `許可していない画像: ${img.src}`);
    const file = path.join(PUBLIC, img.src);
    assert.ok(existsSync(file) && statSync(file).size > 0, `ファイルがない: ${img.src}`);
  }
  const used = new Set(IMGS.map((i) => i.src));
  for (const src of ALLOWED_IMAGES) assert.ok(used.has(src), `使われていない: ${src}`);
  assert.equal(/url\((?!#)/.test(HTML), false, 'CSS で画像を読み込まない');
});

test('画像：alt・サイズ指定・遅延読み込み', () => {
  for (const img of IMGS) {
    assert.ok(img.alt && img.alt.trim().length >= 4, `alt がない・短い: ${img.src}`);
    assert.match(img.width ?? '', /^\d+$/, `width がない: ${img.src}`);
    assert.match(img.height ?? '', /^\d+$/, `height がない: ${img.src}`);
  }
  const content = IMGS.filter((i) => !LOGOS.has(i.src));
  const hero = content.filter((i) => i.fetchpriority === 'high');
  assert.equal(hero.length, 1, 'ヒーロー画像は1枚だけ優先読み込み');
  assert.equal(hero[0].src, '/images/buymo/buy-card.webp');
  assert.equal(hero[0].loading, undefined, 'ヒーロー画像は遅延させない');
  for (const img of content) if (img !== hero[0]) assert.equal(img.loading, 'lazy', `loading="lazy" がない: ${img.src}`);
  const photos = content.filter((i) => !i.src.endsWith('.svg') && !PERK_IMAGES.includes(i.src));
  for (const img of photos) assert.ok(img.alt.includes('イメージ'), `写真の alt にイメージ表記: ${img.src}`);
  assert.ok((TEXT.match(/写真はイメージです/g) ?? []).length >= photos.length, '写真ごとに「写真はイメージです」');
});

test('画像：主要セクションに画像・バナーが入っている', () => {
  for (const id of ['top', 'empathy', 'functions', 'leads', 'work', 'price', 'perks', 'before', 'steps']) {
    assert.match(sectionById(id), /<img\s/, `画像がないセクション: ${id}`);
  }
  const cta = HTML.indexOf('class="ctaban"');
  assert.ok(cta > 0 && cta < HTML.indexOf('id="apply"'), 'フォーム直前の CTA バナー');
  assert.match(sectionById('ctaban-h'), /<img\s[^>]*class="bg"/);
});

test('LP用SVG：禁止語・金額・外部参照・スクリプトを含まない', () => {
  const files = readdirSync(ASSETS).filter((f) => f.endsWith('.svg'));
  assert.equal(files.length, 6);
  for (const f of files) {
    const svg = readFileSync(path.join(ASSETS, f), 'utf8');
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="'), `SVG の形式: ${f}`);
    assert.equal(/<script|on[a-z]+=|<image|<foreignObject/i.test(svg), false, `スクリプト・埋め込みを含まない: ${f}`);
    for (const u of svg.match(/https?:\/\/[^"\s)]+/g) ?? []) assert.equal(u, 'http://www.w3.org/2000/svg', `外部参照: ${f} ${u}`);
    for (const w of [...BANNED, ...NOT_CONFIRMED]) assert.equal(svg.includes(w), false, `SVG に禁止語: ${f} ${w}`);
    assert.equal(/円|％|%|[0-9０-９][0-9０-９,]*\s*(万|件|台|社|店|人)/.test(svg.replace(/<[^>]+>/g, ' ')), false, `SVG に金額・数量を書かない: ${f}`);
    // 文字は 12px 未満にならない大きさ（幅960の図で font-size 34 以上）
    for (const m of svg.matchAll(/font-size="(\d+(?:\.\d+)?)"/g)) assert.ok(Number(m[1]) >= 34, `SVG の文字が小さい: ${f} ${m[1]}`);
  }
});

test('本番でも表示し、noindex を付けない／送信先は POST のみ', async () => {
  const prev = process.env.VERCEL_ENV;
  try {
    for (const env of ['production', 'preview', undefined]) {
      if (env === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = env;
      const res = GET();
      assert.equal(res.status, 200, `表示: ${env}`);
      assert.match(res.headers.get('content-type') ?? '', /text\/html/);
      assert.equal(res.headers.get('x-robots-tag'), null, 'X-Robots-Tag を付けない');
      assert.equal(await res.text(), HTML);
    }
  } finally {
    if (prev === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prev;
  }
  const g = APPLY_GET();
  assert.equal(g.status, 405);
  assert.equal(g.headers.get('allow'), 'POST');
});

test('既存ページ・モックを変えていない', () => {
  // 本番LPは /lp/fc だけ。既存の /fc・/franchise はそのまま、モック（/mock/*）は含めない
  assert.ok(existsSync(path.join(ROOT, 'app', 'fc', 'page.tsx')));
  assert.ok(existsSync(path.join(ROOT, 'app', 'franchise', 'page.tsx')));
  assert.equal(existsSync(path.join(ROOT, 'app', 'mock')), false, 'モックのルートを本番に入れない');
  assert.equal(existsSync(path.join(PUBLIC, 'mock')), false, 'モックの素材を本番に入れない');
  assert.equal(existsSync(path.join(PUBLIC, 'lp', 'fc', 'index.html')), false, '静的ファイルと二重にしない');
});
