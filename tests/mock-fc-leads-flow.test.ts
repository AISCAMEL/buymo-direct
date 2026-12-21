import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FC_LEADS_FLOW_MOCK_HTML as HTML } from '../app/mock/fc-leads-flow/page-html';
import { GET } from '../app/mock/fc-leads-flow/route';

const SCRIPT = HTML.slice(HTML.indexOf('<script>') + 8, HTML.indexOf('</script>'));

test('申込段取りモック：本番では 404、プレビューでは noindex で表示', async () => {
  const prev = process.env.VERCEL_ENV;
  try {
    process.env.VERCEL_ENV = 'production';
    const prod = GET();
    assert.equal(prod.status, 404);
    assert.match(prod.headers.get('x-robots-tag') ?? '', /noindex/);

    process.env.VERCEL_ENV = 'preview';
    const res = GET();
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /text\/html/);
    assert.match(res.headers.get('x-robots-tag') ?? '', /noindex/);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.ok((await res.text()).includes('確認用モック'));
  } finally {
    if (prev === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = prev;
  }
});

test('申込段取りモック：外部へ送る処理を持たない（fetch・XHR・sendBeacon・フォーム送信先なし）', () => {
  for (const bad of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'action="http', 'navigator.share']) {
    assert.ok(!HTML.includes(bad), `含めない: ${bad}`);
  }
  assert.match(HTML, /<meta name="robots" content="noindex/);
  assert.ok(HTML.includes('実送信はしません'));
});

test('申込段取りモック：8段階と見送り・連絡つかず・再開', () => {
  for (const s of ['新規受付', '資料送付', 'オンライン相談の日程調整', '面談実施', '審査・条件確認', '契約（電子契約）', '加盟店として発行', '研修・開始']) {
    assert.ok(SCRIPT.includes(`label: '${s}'`), `段階: ${s}`);
  }
  for (const w of ["lost: '見送り'", "unreachable: '連絡つかず'", "case 'resume'", "case 'back'"]) assert.ok(SCRIPT.includes(w), w);
  for (const next of ['資料を送る', '候補日を3つ送る', '確定日時を入れる', '面談メモを残す']) assert.ok(SCRIPT.includes(next), `次にやること: ${next}`);
});

test('申込段取りモック：文面テンプレート（メール・LINE）と既存ボタンとの関係', () => {
  for (const k of ['docs', 'cand', 'fixed', 'remind', 'retry']) assert.ok(SCRIPT.includes(`${k}: { name:`), `テンプレート: ${k}`);
  assert.equal((SCRIPT.match(/mailSubject:/g) ?? []).length, 5);
  assert.equal((SCRIPT.match(/line: function/g) ?? []).length, 5);
  for (const b of ['連絡済み', '加盟店として発行', '見送り', 'ローンチ']) assert.ok(HTML.includes(b), `既存: ${b}`);
});

test('申込段取りモック：スクリプトが構文として正しい', () => {
  // ブラウザで動かす前に、構文エラーがないかだけ確かめる（実行はしない）
  assert.doesNotThrow(() => new Function(SCRIPT));
});
