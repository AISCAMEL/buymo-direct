import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brokenSlackBold, slackBold, slackPlainText } from '../lib/slack-text';
import { reminderBlocks, slackLeadBlocks, utmOf, type KaitoriLead } from '../lib/kaitori-lead';
import { slackNew } from '../lib/leads/messages';

// blocks の中の mrkdwn 文をすべて集める
function mrkdwnTexts(blocks: unknown): string[] {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (o.type === 'mrkdwn' && typeof o.text === 'string') out.push(o.text);
      Object.values(o).forEach(walk);
    }
  };
  walk(blocks);
  return out;
}

const lead: KaitoriLead = {
  kind: '正式査定', genre: 'サイトの正式査定',
  maker: 'トヨタ', model: 'プリウス', year: 2018, mileageKm: 52000, condition: '良い', color: null, repair: null,
  prefecture: null, estimate: null, needsCheck: false,
  name: 'テスト 太郎', phone: '090-0000-0000', email: 'test@example.com', photos: [],
  source: { channel: 'サイト', page: 'https://buymo.me/sell', landing: 'https://buymo.me/sell', referrer: '', utm: utmOf('https://buymo.me/sell') },
  notes: '', appraisalId: '00000000-0000-0000-0000-000000000000',
};

test('太字の崩れを見つける', () => {
  assert.deepEqual(brokenSlackBold('*ジャンル*サイトの正式査定'), ['*ジャンル*']);
  assert.deepEqual(brokenSlackBold(':new: *新規受付*（車買取）'), ['*新規受付*']);
  assert.deepEqual(brokenSlackBold('*電話*\n090'), []);
  assert.deepEqual(brokenSlackBold(`:new:${slackBold('新規受付')}（車買取）`), []);
});

test('通知の文：見出し1行＋項目を1行ずつ、記号なし', () => {
  assert.equal(slackPlainText('【新規受付】', [['電話', '090'], ['メール', null]]), '【新規受付】\n電話：090\nメール：—');
});

test('車買取の新規申込：通知の文（スマホのプレビュー）と本文の太字', () => {
  const { text, blocks } = slackLeadBlocks(lead, 'CS-7013', 'https://buymo.me/admin/appraisals');
  assert.equal(text, [
    '【車買取の新規申込】案件ID CS-7013',
    'ジャンル：サイトの正式査定',
    '車両：トヨタ プリウス 2018年 / 52,000km',
    '氏名：テスト 太郎様',
    '電話：090-0000-0000',
    'メール：test@example.com',
  ].join('\n'));
  assert.ok(!text.includes('*'), '通知の文に * が残っている');
  for (const t of mrkdwnTexts(blocks)) assert.deepEqual(brokenSlackBold(t), [], t);
});

test('申込の一元管理の新規受付：通知の文と本文の太字（再申込・お問い合わせも）', () => {
  const snap = { kind: 'kaitori' as const, entry: 'サイトの正式査定', name: 'テスト 花子', customerLines: [], phone: '09011112222', email: null, summary: 'トヨタ プリウス 1980年', lines: ['車種：トヨタ プリウス'], internalNotes: null, source: 'サイト', photos: [] };
  const a = slackNew(snap, { case_id: 'CS-7013', entries: 1 }, 'https://buymo.me/admin/inquiries', '自動返信メール送信済み');
  assert.equal(a.text, '【新規受付】車買取 受付番号 CS-7013\nジャンル：サイトの正式査定\n車両：トヨタ プリウス 1980年\n氏名：テスト 花子様\n電話：09011112222\nメール：（未入力）');
  const b = slackNew({ ...snap, kind: 'contact', summary: 'ご質問' }, { case_id: null, entries: 2 }, 'https://buymo.me/admin/inquiries', '');
  assert.match(b.text, /^【再申込】お問い合わせ 受付番号 —\n.*\n内容：ご質問/);
  for (const m of [a, b]) {
    assert.ok(!m.text.includes('*'));
    for (const t of mrkdwnTexts(m.blocks)) assert.deepEqual(brokenSlackBold(t), [], t);
  }
});

test('未対応リマインド：本文の太字が崩れない', () => {
  const r = reminderBlocks([{ id: 'x', created_at: '2026-12-20T00:00:00Z', contact_name: 'テスト', contact_phone: '090', maker: 'トヨタ', model: 'プリウス', year: 2018, source: 'kaitori_lp' }], 'https://buymo.me/admin/appraisals');
  assert.ok(!r.text.includes('*'));
  for (const t of mrkdwnTexts(r.blocks)) assert.deepEqual(brokenSlackBold(t), [], t);
});
