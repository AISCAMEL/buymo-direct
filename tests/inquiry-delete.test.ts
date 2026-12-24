// 申込の削除（論理削除）：一覧から外れる・後追いが止まる・戻せる・再申込は新しい申込になる。
// テスト用データだけを使う（実在のお客様には送らない）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../lib/leads/store';
import { deleteLead, intakeLead, restoreLead, runFollowups, setLeadStatus, type Deps } from '../lib/leads/pipeline';
import { OPEN_STATUSES, isDeletedLead, type LeadInput } from '../lib/leads/types';
import type { Transport, SendResult } from '../lib/leads/transport';

function fakeTx() {
  const sent: { ch: string; to?: string; subject?: string; body: string }[] = [];
  let seq = 7200;
  const tx: Transport = {
    async email(to, subject, html): Promise<SendResult> { sent.push({ ch: 'email', to, subject, body: html }); return { ok: true }; },
    opsEmail: () => 'ops@example.test',
    slackConfigured: () => true,
    async slack(p) { sent.push({ ch: 'slack', body: JSON.stringify(p) }); return { ok: true }; },
    gasConfigured: () => true,
    async gas(body) {
      sent.push({ ch: 'gas', body: JSON.stringify(body) });
      if (body.type === 'case' && !body.id) return { ok: true, data: { ok: true, id: `CS-${++seq}` } };
      return { ok: true, data: { ok: true } };
    },
    async line(userId, text) { sent.push({ ch: 'line', to: userId, body: text }); return { ok: true }; },
    site: () => 'https://buymo.test',
  };
  return { tx, sent };
}

const input = (over: Partial<LeadInput> = {}): LeadInput => ({
  kind: 'contact', entry: 'お問い合わせフォーム', name: 'テスト確認用（連絡不要）',
  phone: '090-0000-0000', email: 'test@example.com', summary: 'テスト申込（削除確認用）',
  lines: ['テスト'], customerLines: ['テスト'], ref: { table: 'contact_messages', id: 'test-delete-1' },
  register: false, ...over,
});

test('削除：対応中・すべての申込から外れ、削除済み一覧に出て、戻すと元の状態で戻る', async () => {
  const store = new MemoryStore();
  const { tx } = fakeTx();
  let t = new Date('2026-12-24T01:00:00Z').getTime();
  const deps: Deps = { store, tx, now: () => new Date(t) };
  const r = await intakeLead(input(), deps);
  const id = r.leadId!;
  await setLeadStatus(id, 'contacted', deps);
  assert.equal((await store.listLeads(OPEN_STATUSES, 100)).length, 1);

  assert.equal(await deleteLead(id, 'admin-1', deps), true);
  assert.equal(await deleteLead(id, 'admin-1', deps), false, '2回押しても変わらない');
  const lead = await store.getLead(id);
  assert.ok(lead && isDeletedLead(lead), 'データは残っている（論理削除）');
  assert.equal(lead!.status, 'contacted', '状態は削除前のまま');
  assert.equal((await store.listLeads(OPEN_STATUSES, 100)).length, 0, '対応中の一覧に出ない');
  assert.equal((await store.listLeads(null, 100)).length, 0, 'すべての申込にも出ない');
  assert.deepEqual((await store.listDeletedLeads(100)).map((l) => l.id), [id], '削除済み一覧に出る');
  assert.equal(await setLeadStatus(id, 'closed', deps), false, '削除済みは状態を変えられない');

  assert.equal(await restoreLead(id, deps), true);
  assert.equal(await restoreLead(id, deps), false, '戻したあとは変更なし');
  assert.equal((await store.listLeads(OPEN_STATUSES, 100)).length, 1, '一覧に戻る');
  assert.equal((await store.listDeletedLeads(100)).length, 0);
  assert.equal((await store.getLead(id))!.status, 'contacted', '元の状態で戻る');
});

test('削除：まだ送っていない後追いは止まり、削除後の再申込は新しい申込になる', async () => {
  const store = new MemoryStore();
  const { tx, sent } = fakeTx();
  let t = new Date('2026-12-14T01:00:00Z').getTime(); // 月曜 10:00 JST
  const deps: Deps = { store, tx, now: () => new Date(t) };
  const r = await intakeLead(input({ kind: 'kaitori', entry: '買取LP', ref: { table: 'appraisal_requests', id: 'test-delete-2' } }), deps);
  const id = r.leadId!;
  await setLeadStatus(id, 'quoted', deps);
  t += 49 * 3600_000; // 声かけ（2日後）が送られる頃
  await deleteLead(id, null, deps);
  const before = sent.length;
  await runFollowups(deps);
  assert.equal(sent.length, before, '削除した申込へ声かけ・リマインドを送らない');

  // 同じ連絡先でも、削除済みにはまとめず新しい申込として受け付ける
  const r2 = await intakeLead(input({ kind: 'kaitori', entry: '買取LP', ref: { table: 'appraisal_requests', id: 'test-delete-3' } }), deps);
  assert.equal(r2.duplicate, false);
  assert.notEqual(r2.leadId, id);
  assert.equal((await store.listLeads(OPEN_STATUSES, 100)).length, 1, '新しい申込だけが対応中に出る');
});

test('画面：一覧に「削除する」があり、確認画面でチェック必須、削除済みから戻せる', () => {
  const actions = readFileSync('app/admin/inquiries/LeadActions.tsx', 'utf8');
  assert.match(actions, /data-part="lead-delete"/);
  assert.match(actions, /削除する/);
  assert.match(actions, /申込を戻す/);
  const confirm = readFileSync('app/admin/inquiries/[id]/delete/page.tsx', 'utf8');
  assert.match(confirm, /name="confirm" value="1" required/, '誤削除防止のチェック必須');
  assert.match(confirm, /データ自体は消えません/);
  assert.match(confirm, /削除済み/);
  const page = readFileSync('app/admin/inquiries/page.tsx', 'utf8');
  assert.match(page, /deleted=1/, '削除済み一覧への入口がある');
  const server = readFileSync('app/admin/inquiries/actions.ts', 'utf8');
  assert.match(server, /formData\.get\('confirm'\) !== '1'/, 'サーバー側でも確認を必須にする');
  assert.match(server, /inquiry\.delete/);
  assert.match(server, /inquiry\.restore/);
});
