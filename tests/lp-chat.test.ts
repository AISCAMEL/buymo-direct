// 買取LP・廃車LPのチャットと、完了画面の案内・申込状況の照会。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { contactCase, haishaCase, sameContact, withLead, siteCase, type LeadRow } from '../lib/case-status';
import { createAttemptLimiter } from '../lib/attempt-limit';
import { mailNote, statusLookupSeed, toReceipt } from '../lib/receipt';

type Bot = { match(k: string, t: string): { key: string; item: { a?: string } } | null; parseContact(t: string): { phone?: string; email?: string } | null };
const win: { buymoChat?: Bot } = {};
vm.runInNewContext(fs.readFileSync('public/lp/chat.js', 'utf8'), { window: win, document: {} });
const bot = win.buymoChat!;

test('チャット：自由文に、内容に合った答えを選ぶ', () => {
  const cases: [string, string, string | null][] = [
    ['kaitori', 'ローンがまだ残ってるんですが売れますか？', 'loan'], ['kaitori', '車検が切れてる軽なんですけど', 'shaken'],
    ['kaitori', '印鑑証明っていりますか', 'docs'], ['kaitori', '家まで取りに来てもらえますか', 'visit'], ['kaitori', 'お金はいつ入りますか？入金日', 'pay'],
    ['kaitori', '査定のあとキャンセルできる？', 'cancel'], ['kaitori', '手数料はかかりますか', 'cost'], ['kaitori', '事故車でも大丈夫？', 'broken'],
    ['kaitori', '担当者から電話してほしい', 'human'], ['kaitori', '御社のおすすめの観光地は', null],
    ['haisha', '還付金っていくら戻る？', 'refund'], ['haisha', '何年も動かしてない車です', 'broken'], ['haisha', 'レッカー代は？', 'cost'],
    ['haisha', '水没した車', 'water'], ['haisha', '引取りまで何日かかりますか', 'time'], ['haisha', 'ナンバーをなくした', 'docs'],
  ];
  for (const [kind, q, want] of cases) assert.equal(bot.match(kind, q)?.key ?? null, want, q);
});

test('チャット：連絡先は電話かメール。それ以外は受け付けない', () => {
  assert.equal(bot.parseContact('０９０－１２３４－５６７８です')?.phone, '09012345678');
  assert.equal(bot.parseContact('taro@example.com です')?.email, 'taro@example.com');
  assert.equal(bot.parseContact('わかりません'), null);
  assert.equal(bot.parseContact('12345678901'), null);
});

test('LP：備考欄・チャットのボタン・共通スクリプトがあり、備考を送信内容に入れている', () => {
  for (const f of ['kaitori', 'kaitori/kei', 'haisha']) {
    const h = fs.readFileSync(`public/lp/${f}/index.html`, 'utf8');
    assert.match(h, /<textarea name="remarks"/, f); assert.match(h, /remarks: String\(fd\.get\('remarks'\)/, f);
    assert.match(h, /id="chatFab"/, f); assert.match(h, /buymoReceipt\(/, f);
    assert.ok(h.indexOf('src="/lp/chat.js"') < h.indexOf('buymoChat.mount'), f);
  }
});

test('完了画面：メールの状態で案内を分け、照会の控えは下4桁だけ', () => {
  assert.match(mailNote('sent'), /お送りしました.*迷惑メール/); assert.doesNotMatch(mailNote('delayed'), /お送りしました/); assert.match(mailNote('none'), /お送りしていません/);
  assert.deepEqual(toReceipt({ caseId: 'WB-00012', mail: 'sent' }), { caseId: 'WB-00012', mail: 'sent', member: false });
  assert.deepEqual(toReceipt(null), { caseId: null, mail: 'none', member: false });
  assert.deepEqual(statusLookupSeed('a@buymo.me', 'signed-proof'), { e: 'a@buymo.me', proof: 'signed-proof' });
  assert.equal(statusLookupSeed('', 'signed-proof'), null);
});

const lead = (over: Partial<LeadRow> = {}): LeadRow => ({ case_id: 'WB-00001', kind: 'kaitori', status: 'won', summary: '社内の要約', phone_norm: '09012345678', created_at: '2026-12-21T00:00:00Z', refs: [{ table: 'appraisal_requests', id: 'a1', source: '社内の流入元', at: '' }], ...over });
const row = { id: 'a1', created_at: '2026-12-21T00:00:00Z', status: 'quoted', maker: 'スズキ', model: 'ハスラー', year: 2019, contact_phone: '09012345678', price_low: null, price_high: null };

test('申込状況：成約後の段階と受付番号を補い、何台かまとまった案件では段階を決めつけない', () => {
  const c = withLead(siteCase(row), 'appraisal_requests', 'a1', [lead()]);
  assert.equal(c.no, 'WB-00001'); assert.equal(c.stage, '契約'); assert.ok(c.step >= 3);
  const two = withLead(siteCase(row), 'appraisal_requests', 'a1', [lead({ refs: [...lead().refs!, { table: 'appraisal_requests', id: 'a2', source: '', at: '' }] })]);
  assert.equal(two.no, 'WB-00001'); assert.notEqual(two.stage, '契約');
});

test('申込状況：廃車・お問い合わせも出す。社内の情報と連絡先は出さない', () => {
  const h = haishaCase({ id: 'abcdef0123', created_at: '2026-12-21T00:00:00Z', status: 'arranged', maker: 'ホンダ', model: 'フィット', year: 2005, contact_phone: '09012345678' });
  assert.equal(h.stage, '引取りの手配');
  const o = contactCase(lead({ kind: 'contact', status: 'new', refs: [{ table: 'ops_applications', id: null, source: '社内', at: '' }] }));
  assert.equal(o.title, 'おまかせ出品のお申し込み');
  assert.doesNotMatch(JSON.stringify([h, o]), /社内|0901234/);
});

test('申込状況：ワイルドカードのメールでは他人の申込に当たらない', () => {
  const r = { contact_email: 'taro@example.test', contact_phone: '09012345678' };
  assert.equal(sameContact(r, 'taro@example.test', '5678'), true);
  assert.equal(sameContact(r, '%@example.test', '5678'), false);
  assert.equal(sameContact(r, 'taro@example.test', '0000'), false);
});

test('照会の回数制限：続けて間違えたら止まり、時間がたてば戻る', () => {
  let t = 0; const l = createAttemptLimiter({ max: 3, windowMs: 1000, now: () => t });
  for (let i = 0; i < 3; i++) { assert.equal(l.blocked('a'), false); l.fail('a'); }
  assert.equal(l.blocked('a'), true); assert.equal(l.blocked('b'), false);
  t = 1001; assert.equal(l.blocked('a'), false);
});
