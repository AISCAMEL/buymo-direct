import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AI_CALL_PATTERNS, AI_NEVER, OPENING, PRINCIPLES, SAMPLE_RECORDS, UNIVERSAL_HANDOFF, aiCallFor, checkRecord, routeTopic, type AiCallRecord,
} from '../lib/ops/ai-call';
import { ROLES } from '../lib/ops/roles';
import { FLOWS } from '../lib/ops/flows';

const root = path.join(__dirname, '..');

test('8つの立場にAI電話のパターンがあり、すべて立場別マイページに対応する', () => {
  assert.deepEqual(AI_CALL_PATTERNS.map((p) => p.audience), ['kaitori', 'c2c_seller', 'c2c_buyer', 'listing', 'franchise_review', 'franchise', 'sv', 'hq']);
  for (const p of AI_CALL_PATTERNS) assert.ok(ROLES.some((r) => r.key === p.audience), p.audience);
});

test('指示どおりの用件をAIに任せ、指示どおりの話題を担当者へ引き継ぐ', () => {
  const tasks = (a: string) => aiCallFor(a)!.aiTasks.map((t) => t.label).join('／');
  const hand = (a: string) => aiCallFor(a)!.handoffs.map((h) => h.label).join('／');
  assert.match(tasks('franchise'), /案件配分[\s\S]*対応できるか[\s\S]*期限[\s\S]*明細[\s\S]*研修[\s\S]*SV面談/);
  assert.match(tasks('franchise_review'), /書類の不足[\s\S]*古物商許可証[\s\S]*代表者・店舗情報[\s\S]*審査の進み具合[\s\S]*研修[\s\S]*資料/);
  for (const w of ['加盟の可否', '条件の交渉', '保証金・月額', '否決の理由', 'クレーム', '解約']) assert.match(hand('franchise_review'), new RegExp(w));
  for (const w of ['条件の交渉', '保証金・月額', '未払いの督促の最終対応', 'クレーム', '解約']) assert.match(hand('franchise'), new RegExp(w));
  assert.match(tasks('kaitori'), /査定[\s\S]*引取[\s\S]*書類[\s\S]*名義変更・お振込み/);
  for (const w of ['金額の確定', '申告と違う', 'キャンセル']) assert.match(hand('kaitori'), new RegExp(w));
  assert.match(hand('c2c_seller'), /価格交渉の最終判断[\s\S]*トラブル/);
  assert.match(hand('c2c_buyer'), /状態が説明と違う[\s\S]*返金/);
  for (const w of ['申立て', '未払い', '解約']) assert.match(hand('listing'), new RegExp(w));
  for (const h of aiCallFor('listing')!.handoffs) assert.equal(h.to, 'hq');
});

test('振り分け：判断・交渉・知らない話題は必ず人へ、任せた用件だけAI', () => {
  assert.deepEqual(routeTopic('franchise', 'case_accept'), { by: 'ai' });
  assert.equal(routeTopic('franchise_review', 'decision').by, 'human');
  assert.equal((routeTopic('franchise_review', 'fee_explain') as { to: string }).to, 'hq');
  assert.equal((routeTopic('franchise', 'ops_question') as { to: string }).to, 'sv');
  assert.equal((routeTopic('franchise', 'money') as { to: string }).to, 'hq');
  assert.equal((routeTopic('kaitori', 'money') as { to: string }).to, 'staff');
  assert.equal(routeTopic('kaitori', 'something_new').by, 'human');
  assert.equal(routeTopic('hq', 'progress').by, 'human');
  for (const p of AI_CALL_PATTERNS) for (const u of UNIVERSAL_HANDOFF) assert.equal(routeTopic(p.audience, u.key).by, 'human');
});

test('冒頭でAIの明示・録音の同意・本人確認・切り替えの案内をする', () => {
  assert.deepEqual(OPENING.map((l) => l.step), ['AIの明示', '録音の同意', '本人確認', '切り替えの案内']);
  assert.match(OPENING[0].say, /自動音声（AI）[\s\S]*担当者ではありません/);
  assert.match(OPENING[1].say, /録音[\s\S]*いいえ[\s\S]*録音せず/);
  const titles = PRINCIPLES.map((p) => p.title).join();
  for (const t of ['AIであることの明示', '録音・記録への同意', '個人情報の扱い', '誤認防止', '金額・交渉の線引き']) assert.match(titles, new RegExp(t));
  assert.ok(AI_NEVER.some((x) => /金額を確定/.test(x)) && AI_NEVER.some((x) => /交渉しない/.test(x)));
});

test('台本・表示に金額を出さない／お客様向けに「本部」を使わない', () => {
  for (const p of AI_CALL_PATTERNS) {
    const t = JSON.stringify(p);
    assert.doesNotMatch(t, /[0-9０-９][0-9０-９,]*\s*(円|万円)|¥|￥/, p.audience);
    if (p.kind === 'customer') assert.doesNotMatch(t, /本部/, p.audience);
  }
});

test('マイページ：加盟店審査中に5つの表示、事業者・お客様に予定と切り替え、運営に要対応', () => {
  const r = aiCallFor('franchise_review')!;
  const labels = [...r.myPage.status.map((s) => s.label), ...r.myPage.switchTo.map((s) => s.label)];
  for (const w of ['審査中', '不足書類', 'AIから確認電話予定', 'SVへ相談', '本部へ切り替え']) assert.ok(labels.some((l) => l.includes(w)), w);
  for (const p of AI_CALL_PATTERNS) {
    assert.ok(p.myPage.switchTo.length >= 1, p.audience);
    if (p.kind === 'internal') assert.ok(p.myPage.watch && p.myPage.watch.length >= 3, p.audience);
    else {
      assert.ok(p.myPage.nextCall, p.audience);
      assert.ok(p.myPage.status.some((s) => s.label === 'AIから確認電話予定'), p.audience);
      assert.ok(p.notify.before && p.notify.after && p.notify.handoff, p.audience);
    }
  }
  const hq = aiCallFor('hq')!.myPage.watch!.map((w) => w.label).join();
  for (const w of ['止まっている', '期限切れ', '未払い', '上限']) assert.match(hq, new RegExp(w));
});

test('通話記録の点検：見本はすべて通り、違反は止める', () => {
  for (const r of SAMPLE_RECORDS) assert.deepEqual(checkRecord(r), [], r.id);
  const base: AiCallRecord = { ...SAMPLE_RECORDS[2] };
  assert.ok(checkRecord({ ...base, disclosed: false }).some((e) => /AIであること/.test(e)));
  assert.ok(checkRecord({ ...base, consent: 'declined' }).length > 0);
  assert.ok(checkRecord({ ...base, consent: 'declined', outcome: 'handoff', handoffTo: 'hq', handoffReason: 'x', recorded: true }).some((e) => /録音/.test(e)));
  assert.ok(checkRecord({ ...base, identity: 'unconfirmed' }).some((e) => /本人確認/.test(e)));
  assert.ok(checkRecord({ ...base, outcome: 'handoff' }).some((e) => /引き継ぎ先/.test(e)));
  assert.ok(checkRecord({ ...base, summary: '50,000円で合意' }).some((e) => /金額/.test(e)));
  assert.ok(checkRecord({ ...base, purpose: 'fee_explain' }).some((e) => /任せていない/.test(e)));
  assert.ok(checkRecord({ ...base, audience: 'hq' }).length > 0);
});

test('運用フロー・文書・マイページに反映されている', () => {
  for (const k of ['kaitori', 'c2c', 'listing', 'franchise']) {
    const f = FLOWS.find((x) => x.key === k)!;
    assert.ok(f.steps.some((s) => s.actor === 'ai'), k);
    assert.ok(f.rules.some((r) => /AI電話/.test(r)), k);
    assert.ok(f.docs.includes('12-ai-calls'), k);
  }
  const doc = fs.readFileSync(path.join(root, 'docs/legal/12-ai-calls.md'), 'utf8');
  for (const w of ['AIであることの明示', '録音・記録への同意', '個人情報の扱い', '誤認防止', 'AIにさせないこと', '台本', '通話結果の記録', 'マイページの表示', '通知の出し方', '条文の案', '判断待ち']) assert.match(doc, new RegExp(w));
  for (const f of ['01-kaitori', '02-direct', '03-listing-shop', '04-franchise', '05-common', '07-legal-checklist', '08-system', '09-flows', '10-mypage-reviews-accounting', 'README']) {
    assert.match(fs.readFileSync(path.join(root, `docs/legal/${f}.md`), 'utf8'), /12-ai-calls\.md|AI電話/, f);
  }
  const card = fs.readFileSync(path.join(root, 'components/ops/RoleMyPage.tsx'), 'utf8');
  assert.match(card, /data-ai-call/);
  assert.match(card, /AIからの電話を止める/);
});

test('発信番号は未確定（見本）として扱い、実番号に固定しない', async () => {
  const { CALLER_ID } = await import('../lib/ops/ai-call');
  assert.equal(CALLER_ID.number, null);
  assert.match(CALLER_ID.label, /未確定（見本）/);
  for (const p of AI_CALL_PATTERNS) assert.doesNotMatch(JSON.stringify(p), /050-1721-5674/, p.audience);
  for (const p of PRINCIPLES) for (const i of p.items) if (/050-1721-5674/.test(i)) assert.match(i, /未確定/);
  const card = fs.readFileSync(path.join(root, 'components/ops/RoleMyPage.tsx'), 'utf8');
  assert.doesNotMatch(card, /からかけます/);
  const doc = fs.readFileSync(path.join(root, 'docs/legal/12-ai-calls.md'), 'utf8');
  assert.match(doc, /発信番号は未確定（見本）/);
  for (const line of doc.split('\n').filter((l) => l.includes('050-1721-5674'))) assert.match(line, /お問い合わせ窓口|未確定/);
});
