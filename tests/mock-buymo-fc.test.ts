import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUYMO_FC_MOCK_HTML as HTML } from '../app/mock/buymo-fc/lp-html';
import { GET } from '../app/mock/buymo-fc/route';

// 表示される文字だけを取り出す（style/script/タグを除く）
const TEXT = HTML.replace(/<style>[\s\S]*?<\/style>/g, '')
  .replace(/<script>[\s\S]*?<\/script>/g, '')
  .replace(/<[^>]+>/g, ' ');

test('禁止語が入っていない（HTML全体）', () => {
  const banned = [
    '掲載店', '無料登録', '掲載無料', '掲載', '無料',
    'BUYMO Direct', 'BUYMO ダイレクト', 'BUYMOダイレクト', 'Direct', 'ダイレクト',
    'No.1', 'NO.1', 'No1', 'ナンバーワン', '業界初', '日本一', '業界最大', '業界最安', '満足度', '実績',
    '加盟店数', '成約数', '年収', '月収', '利益', '儲', '稼げ', '高収入', '確実に', '絶対',
  ];
  for (const w of banned) assert.equal(HTML.includes(w), false, `禁止語が含まれている: ${w}`);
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

test('noindex とモック表示・送信しないフォーム', () => {
  assert.ok(HTML.includes('<meta name="robots" content="noindex, nofollow'));
  assert.ok(HTML.includes('確認用モック'));
  assert.equal(/<form[^>]*\saction=/.test(HTML), false, 'form に action を付けない');
  assert.equal(/type="submit"/.test(HTML), false, '送信ボタンを置かない');
  assert.equal(/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|document\.cookie|indexedDB/.test(HTML), false, '送信・保存の処理を入れない');
  // 画像は自社ロゴだけ
  const imgs = HTML.match(/<img [^>]*src="([^"]+)"/g) ?? [];
  for (const i of imgs) assert.match(i, /src="\/brand\/buymo-logo-white\.png"/);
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
