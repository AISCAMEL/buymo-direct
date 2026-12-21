import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deliverMessage, SEND_ERRORS } from '../lib/message-send';
import { mergeMessages, newMessageId, withTimeout } from '../lib/message-thread';
import { intentMessage, openConversation } from '../lib/conversation-start';
import { isChatThread } from '../lib/contact-bar';

const BUYER = 'buyer', SELLER = 'seller', CONV = 'conv';
const ID = '11111111-1111-4111-8111-111111111111';

/** messages / conversations だけの小さな偽クライアント */
function fake(opts: { blocked?: boolean; insertError?: { code: string; message: string }; convError?: boolean; rpcThrows?: boolean } = {}) {
  const messages: any[] = [];
  const updates: any[] = [];
  const from = (table: string) => {
    let row: any = null;
    const filters: Record<string, unknown> = {};
    const q: any = {
      select: () => q,
      eq: (k: string, v: unknown) => { filters[k] = v; return q; },
      lt: async () => { updates.push(row); return { error: null }; },
      update: (v: unknown) => { row = v; return q; },
      insert: (v: any) => { row = v; return q; },
      maybeSingle: async () => {
        if (table === 'conversations') {
          return opts.convError ? { data: null, error: { message: 'down' } }
            : { data: filters.id === CONV ? { buyer_id: BUYER, seller_id: SELLER, listings: { title: '車' } } : null, error: null };
        }
        return { data: messages.find((m) => Object.entries(filters).every(([k, v]) => m[k] === v)) ?? null, error: null };
      },
      single: async () => {
        if (opts.insertError) return { data: null, error: opts.insertError };
        if (row.id && messages.some((m) => m.id === row.id)) return { data: null, error: { code: '23505', message: 'dup' } };
        const saved = { id: `m${messages.length}`, ...row, created_at: '2026-12-22T00:00:00Z' };
        messages.push(saved);
        return { data: saved, error: null };
      },
    };
    return q;
  };
  const rpc = async (name: string) => {
    if (name === 'is_blocked_between') return { data: !!opts.blocked, error: null };
    if (opts.rpcThrows) throw new Error('network');
    return { data: null, error: null };
  };
  return { client: { from, rpc }, messages, updates };
}
const input = { conversationId: CONV, userId: BUYER, body: ' こんにちは ', clientMessageId: ID };

test('当事者の送信：保存した1件を返し、相手の未読に使う最終時刻を進める', async () => {
  const f = fake();
  const r = await deliverMessage(f.client, () => f.client, input);
  assert.ok(r.ok);
  assert.equal(r.message.body, 'こんにちは');
  assert.equal(r.recipientId, SELLER);
  assert.deepEqual(f.updates, [{ last_message_at: '2026-12-22T00:00:00Z' }]);
});

test('同じ番号の再送は1件のまま。duplicate として返す（通知をくり返さない）', async () => {
  const f = fake();
  await deliverMessage(f.client, () => f.client, input);
  const r = await deliverMessage(f.client, () => f.client, input);
  assert.ok(r.ok && r.duplicate);
  assert.equal(r.message.id, ID);
  assert.equal(f.messages.length, 1);
});

test('他人のメッセージの番号を使っても、その中身は返さない', async () => {
  const f = fake();
  await deliverMessage(f.client, () => f.client, input);
  const r = await deliverMessage(f.client, () => f.client, { ...input, userId: SELLER });
  assert.deepEqual(r, { ok: false, error: SEND_ERRORS.failed });
});

test('送れないとき：参加者以外・会話なし・ブロック・空・DBエラーは、保存せず日本語の理由を返す', async () => {
  const cases: [ReturnType<typeof fake>, Partial<typeof input>, string][] = [
    [fake(), { userId: 'stranger' }, SEND_ERRORS.notFound],
    [fake(), { conversationId: 'none' }, SEND_ERRORS.notFound],
    [fake({ blocked: true }), {}, SEND_ERRORS.blocked],
    [fake(), { body: '  ' }, SEND_ERRORS.empty],
    [fake({ convError: true }), {}, SEND_ERRORS.failed],
    [fake({ insertError: { code: '42501', message: 'rls' } }), {}, SEND_ERRORS.notFound],
    [fake({ insertError: { code: 'XX000', message: 'boom' } }), {}, SEND_ERRORS.failed],
  ];
  for (const [f, over, error] of cases) {
    assert.deepEqual(await deliverMessage(f.client, () => f.client, { ...input, ...over }), { ok: false, error });
    assert.equal(f.messages.length, 0);
  }
});

test('保存後の処理（既読・検知の記録・最終時刻）が失敗しても、送信は成功のまま', async () => {
  const f = fake({ rpcThrows: true });
  const r = await deliverMessage(f.client, () => { throw new Error('service key なし'); }, { ...input, body: '090-1234-5678 に電話ください' });
  assert.ok(r.ok);
  assert.ok(r.warning, '伏せ字にしたことを本人に知らせる');
  assert.ok(!r.message.body.includes('1234'));
  assert.equal(f.messages.length, 1);
});

test('一覧の統合：重複なし・時刻順・変化がなければ同じ参照', () => {
  const m = (id: string, t: string) => ({ id, conversation_id: CONV, sender_id: BUYER, body: id, attachment_url: null, created_at: t });
  const a = m('a', '2026-01-01T00:00:00Z'), b = m('b', '2026-01-01T00:01:00Z'), c = m('c', '2026-01-01T00:02:00+00:00');
  const prev = [a, c];
  assert.equal(mergeMessages(prev, [c, a]), prev);
  assert.deepEqual(mergeMessages(prev, [b, c]).map((x) => x.id), ['a', 'b', 'c']);
  assert.match(newMessageId(), /^[0-9a-f-]{36}$/);
});

test('時間切れ', async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 5), /timeout/);
  assert.equal(await withTimeout(Promise.resolve(1), 50), 1);
});

test('出品ページの定型文：会話を開くだけで送信はしない。知らない intent は無視', async () => {
  const tables: string[] = [];
  const q = (table: string): any => {
    tables.push(table);
    const o: any = { select: () => o, eq: () => o, maybeSingle: async () => ({ data: table === 'listings' ? { id: 'l', seller_id: SELLER } : { id: CONV } }) };
    return o;
  };
  const sb = { from: q, rpc: async () => ({ data: false }) };
  assert.equal(await openConversation(sb, BUYER, 'l', 'visit'), `/messages/${CONV}?intent=visit`);
  assert.equal(await openConversation(sb, BUYER, 'l', ''), `/messages/${CONV}`);
  assert.equal(await openConversation(sb, BUYER, 'l', 'constructor'), `/messages/${CONV}`);
  assert.ok(!tables.includes('messages'));
  assert.equal(intentMessage('constructor'), undefined);
});

test('下部メニュー・フッターを隠すのはメッセージの詳細だけ', () => {
  for (const p of ['/messages/abc', '/messages/abc/']) assert.equal(isChatThread(p), true, p);
  for (const p of ['/', '/messages', '/messages/', '/admin/messages/abc', '/listings/abc']) assert.equal(isChatThread(p), false, p);
});
