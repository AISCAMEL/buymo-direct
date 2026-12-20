import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUYMO_AD_LP_MOCK_HTML as HTML } from '../app/mock/buymo-ad-lp/lp-html';
import { BUYMO_FC_MOCK_HTML as FC_HTML } from '../app/mock/buymo-fc/lp-html';
import { GET } from '../app/mock/buymo-ad-lp/route';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';

const PUBLIC = path.join(__dirname, '..', 'public');

const IMGS = (HTML.match(/<img\s[^>]*>/g) ?? []).map((tag) => {
  const attrs: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-z-]+)="([^"]*)"/g)) attrs[m[1]] = m[2];
  return { tag, ...attrs } as Record<string, string> & { tag: string };
});
const sectionById = (id: string) => {
  const start = HTML.indexOf(`id="${id}"`);
  if (start < 0) return '';
  const open = HTML.lastIndexOf('<section', start);
  return HTML.slice(open, HTML.indexOf('</section>', start));
};
const toText = (html: string) =>
  html
    .replace(/<style>[\s\S]*?<\/style>/g, '')
    .replace(/<script>[\s\S]*?<\/script>/g, '')
    .replace(/<[^>]+>/g, ' ');
const TEXT = toText(HTML);
const PLAIN = TEXT.replace(/\s+/g, '');

const BANNED = [
  '無料', '0円', 'タダ', '高額買取', '高額', '高価買取', '高く売れ', '必ず', '絶対', '確実', '最高額', '最高値', '買取額アップ', '一番高',
  'No.1', 'NO.1', 'No1', 'ナンバーワン', '業界初', '日本一', '業界最大', '満足度', '実績', '件数', '台数',
  '保証', 'お約束します', '即日', '最短', 'キャンペーン', '期間限定', '今だけ', '限定', '先着',
  'お客様の声', 'お客さまの声', '口コミ', '体験談', '事例', '他社', '一括査定',
  '掲載', 'Direct', 'ダイレクト', '加盟店募集', 'フランチャイズ',
  'すべて自動', '全自動', '完全自動', '自動で判断', 'AIが判断', 'AIが決め', '相場どおり', '相場通り',
];

test('広告LP：構成（FV→共感→仕組み→流れ→ご用意いただく情報→FAQ→フォーム）', () => {
  const ids = ['top', 'worries', 'system', 'flow', 'prepare', 'faq', 'form'];
  const pos = ids.map((id) => HTML.indexOf(`id="${id}"`));
  for (const [i, p] of pos.entries()) assert.ok(p > 0, `セクションがない: ${ids[i]}`);
  for (let i = 1; i < pos.length; i++) assert.ok(pos[i - 1] < pos[i], `順番: ${ids[i - 1]} → ${ids[i]}`);
  assert.ok(HTML.includes('data-part="fv"'));
});

test('広告LP：FVに車の査定相談・対象・CTA', () => {
  const fv = sectionById('top');
  const n = toText(fv).replace(/\s+/g, '');
  assert.ok(n.includes('車の売却・査定のご相談'));
  assert.ok(n.includes('車を売るか迷ったら、まずは査定の相談から。'));
  for (const t of ['車を手放すか迷っている方', '今の車の査定額を知りたい方', '売却の進め方を相談したい方']) assert.ok(n.includes(t), `対象: ${t}`);
  assert.match(fv, /<a class="btn btn-y btn-lg" href="#form">/);
  assert.ok(n.includes('査定額は、車両の状態や相場によって変わります'));
  assert.ok(n.includes('最終的な確認は担当者が行います'));
});

test('広告LP：売却の不安への共感', () => {
  const sec = sectionById('worries');
  assert.equal((sec.match(/<li class="worry/g) ?? []).length, 6);
  const n = toText(sec).replace(/\s+/g, '');
  for (const w of ['査定額が、どう決まるのか分からない', '契約や書類の手続きが、難しそう', '引き渡しや入金の流れが心配']) assert.ok(n.includes(w), w);
});

test('広告LP：BUYMOの仕組み（写真と情報→相場検索・根拠→本部と値決め→電子契約とAI、最終確認は人）', () => {
  const sec = sectionById('system');
  const titles = [...sec.matchAll(/<li class="step[\s\S]*?<h3>([\s\S]*?)<\/h3>/g)].map((m) => toText(m[1]).replace(/\s+/g, ''));
  assert.deepEqual(titles, ['写真と車の情報を送る', '専用のシステムで相場を検索し、根拠を確認', '本部と一緒に値決め', '契約は、電子契約とAIで手間を減らす']);
  const n = toText(sec).replace(/\s+/g, '');
  assert.ok(n.includes('お問い合わせは、担当の加盟店への相談・査定につながります'));
  assert.ok(n.includes('契約内容の最終確認は人が行います'));
  assert.ok(n.includes('最終的な確認は人が行います'));
  assert.ok(n.includes('査定額は、車両の状態や相場によって変わります'));
});

test('広告LP：流れ5ステップとご用意いただく情報', () => {
  const steps = [...sectionById('flow').matchAll(/<li class="rv">[\s\S]*?<h3>([^<]+)<\/h3>/g)].map((m) => m[1]);
  assert.deepEqual(steps, ['問い合わせ', '聞き取り・写真確認', '査定・説明', '契約', '車両引き渡し・入金']);
  const prep = toText(sectionById('prepare')).replace(/\s+/g, '');
  assert.ok(prep.includes('車種・年式・走行距離・車両の状態・写真など'));
  for (const w of ['車種', '年式', '走行距離', '車両の状態', '写真']) assert.ok(sectionById('prepare').includes(`<b>${w}</b>`), w);
});

test('広告LP：よくある質問', () => {
  const sec = sectionById('faq');
  assert.ok((sec.match(/<details/g) ?? []).length >= 6);
  const n = toText(sec).replace(/\s+/g, '');
  assert.ok(n.includes('相談したら、売らないといけませんか？'));
  assert.ok(n.includes('このページでは、価格の例や相場はお示ししていません'));
});

test('広告LP：禁止表現・価格例・媒体名を書かない', () => {
  for (const w of BANNED) assert.equal(PLAIN.includes(w.replace(/\s+/g, '')), false, `禁止語: ${w}`);
  // 価格例・相場・率・数量を書かない
  assert.equal(/円|万|％|%/.test(TEXT), false, '金額・率を書かない');
  assert.equal(/[0-9０-９][0-9０-９,]*\s*(件|台|社|店|人|倍|割|年連続)/.test(TEXT), false, '件数・数量を書かない');
  // 広告の媒体名・運営者を創作しない
  for (const w of ['Google', 'Yahoo', 'LINE広告', 'Instagram', 'TikTok', 'Facebook', 'YouTube', 'X（旧Twitter）', '株式会社', '合同会社', '運営：']) {
    assert.equal(TEXT.includes(w), false, `媒体名・運営者: ${w}`);
  }
});

test('広告LP：フォーム（車種・年式・走行距離・エリア・連絡先・希望内容）は送信・保存しない', () => {
  const form = sectionById('form');
  for (const l of ['車種', '年式', '走行距離', 'お住まいのエリア', '連絡先（電話番号またはメール）', '希望内容']) {
    assert.match(form, new RegExp(`<label for="a-[a-z]+">${l.replace(/[()（）]/g, '\\$&')}`), `項目: ${l}`);
  }
  assert.ok(form.includes('モックのため送信されません。'));
  assert.ok(form.includes('入力内容はどこにも送られず、保存もされません。'));
  assert.equal(/<form[^>]*\saction=/.test(HTML), false, 'form に action を付けない');
  assert.equal(/type="submit"/.test(HTML), false, '送信ボタンにしない');
  assert.equal(/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|document\.cookie|indexedDB|navigator\.clipboard/.test(HTML), false, '送信・保存の処理を入れない');
  assert.equal(/\sname="(?!kind)/.test(form), false, '入力欄に name を付けない');
  const ext = HTML.match(/(?:href|src)="https?:\/\/[^"]+"/g) ?? [];
  for (const e of ext) assert.match(e, /fonts\.(googleapis|gstatic)\.com/, `外部参照: ${e}`);
});

test('広告LP：noindex とモック表示', () => {
  assert.ok(HTML.includes('<meta name="robots" content="noindex, nofollow, noarchive, nosnippet">'));
  assert.ok(HTML.includes('<meta name="googlebot" content="noindex, nofollow">'));
  assert.match(HTML, /<div class="mockbar" role="note"><b>確認用モック<\/b>（非公開・検索対象外）/);
  assert.ok(HTML.includes('<title>【モック】'));
});

test('広告LP：画像は既存の自社素材、alt・サイズ・イメージ表記', () => {
  assert.ok(IMGS.length >= 4);
  for (const img of IMGS) {
    assert.ok(img.src?.startsWith('/'), `外部の画像: ${img.src}`);
    assert.ok(existsSync(path.join(PUBLIC, img.src)) && statSync(path.join(PUBLIC, img.src)).size > 0, `ファイルがない: ${img.src}`);
    assert.ok(img.alt && img.alt.length >= 4, `alt: ${img.src}`);
    assert.match(img.width ?? '', /^\d+$/);
    assert.match(img.height ?? '', /^\d+$/);
  }
  const photos = IMGS.filter((i) => !i.src.startsWith('/brand/'));
  const hero = photos.filter((i) => i.fetchpriority === 'high');
  assert.equal(hero.length, 1);
  for (const img of photos) {
    if (img !== hero[0]) assert.equal(img.loading, 'lazy', `lazy: ${img.src}`);
    assert.ok(img.alt.includes('イメージ'), `alt にイメージ: ${img.src}`);
  }
  assert.ok((TEXT.match(/写真はイメージです/g) ?? []).length >= photos.length);
});

test('FCモックの方法2から広告LPへ、モック間の確認用リンク', () => {
  const start = FC_HTML.indexOf('id="lm2-h"');
  const card = FC_HTML.slice(start, FC_HTML.indexOf('</article>', start));
  assert.ok(card.includes('<a href="/mock/buymo-ad-lp">'), '方法2のカードにリンク');
  assert.ok(card.includes('モック確認用'));
  assert.ok(card.includes('モック同士の確認用リンクです'));
  assert.equal((FC_HTML.match(/\/mock\/buymo-ad-lp/g) ?? []).length, 1, 'リンクは方法2の1か所だけ');
});

test('広告LP：プレビューでは表示、本番では 404', () => {
  const prev = process.env.VERCEL_ENV;
  try {
    process.env.VERCEL_ENV = 'preview';
    const ok = GET();
    assert.equal(ok.status, 200);
    assert.match(ok.headers.get('x-robots-tag') ?? '', /noindex/);
    assert.equal(ok.headers.get('cache-control'), 'no-store');
    process.env.VERCEL_ENV = 'production';
    const ng = GET();
    assert.equal(ng.status, 404);
    assert.match(ng.headers.get('x-robots-tag') ?? '', /noindex/);
  } finally {
    if (prev === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prev;
  }
});
