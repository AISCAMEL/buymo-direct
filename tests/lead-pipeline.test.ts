import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  applyOp, campaignBlockedByPipeline, canResumeCampaign, isPipelineLead, nextActionOf, normalizeLead, parseJstLocal, statusFor, stayOf, toJstLocal,
  type Op, type OpInput, type PipelineLead,
} from '../lib/lead-pipeline';
import { fillTemplate, TEMPLATE_KEYS } from '../lib/lead-templates';
import { FRANCHISE_STEPS, LISTING_STEPS, OFFER_STEPS } from '../lib/lead-campaign';

const ROOT = path.join(__dirname, '..');
const NOW = new Date('2026-12-21T03:00:00Z'); // 12:00 JST

function lead(over: Partial<PipelineLead> = {}): PipelineLead {
  return {
    id: 'L1', status: 'new', stage: 'new', stage_at: '2026-12-20T03:00:00Z', side_state: null, side_prev_stage: null, side_at: null,
    contact_tries: 0, records: {}, campaign_status: 'active', offers_sent: 0, created_at: '2026-12-20T03:00:00Z',
    user_id: 'u1', business_type_wish: 'dealer_franchise', source: 'fc', ...over,
  };
}
/** 操作を順に当てはめ、失敗したらその場で落とす */
function run(l: PipelineLead, steps: [Op, OpInput?][]): PipelineLead {
  let cur = l;
  for (const [op, input] of steps) {
    const r = applyOp(cur, op, input ?? {}, NOW, 'admin');
    if (!r.ok) throw new Error(`${op}: ${r.error}`);
    cur = { ...cur, ...r.patch, campaign_status: r.patch.campaign_status ?? cur.campaign_status };
  }
  return cur;
}
const TO_REVIEW: [Op, OpInput?][] = [
  ['docs', { at: '2026-12-21T10:00', via: 'LINE', what: '資料' }],
  ['cand', { c1: '2026-12-24T10:00', c2: '2026-12-25T14:00', c3: '2026-12-26T19:00', via: 'メール' }],
  ['fix', { at: '2026-12-24T10:00', method: 'Google Meet', url: 'https://meet.google.com/abc-defg-hij' }],
  ['remind'],
  ['memo', { text: '前向き', temp: '高い' }],
];

test('対象：掲載店・FC・加盟店希望は段取り、プロ・相談（プロ向け入口）は従来どおり', () => {
  assert.equal(isPipelineLead('dealer_franchise', 'fc-lp'), true);
  assert.equal(isPipelineLead('dealer_listing', 'for-shops'), true);
  assert.equal(isPipelineLead('corporation', 'join'), true);
  assert.equal(isPipelineLead('sole_proprietor', 'join'), true);
  assert.equal(isPipelineLead('pro', 'join'), false);
  assert.equal(isPipelineLead('pro', 'recruit'), false);
  assert.equal(isPipelineLead('undecided', 'join'), false);
});

test('status は段階から自動で決まる（new/contacted/converted/closed）', () => {
  assert.equal(statusFor('new', null), 'new');
  for (const s of ['docs', 'schedule', 'meeting', 'review', 'contract', 'issue'] as const) assert.equal(statusFor(s, null), 'contacted');
  assert.equal(statusFor('training', null), 'converted');
  assert.equal(statusFor('docs', 'lost'), 'closed');
  assert.equal(statusFor('new', 'unreachable'), 'contacted');
});

test('①→⑧を通しで進め、各段階の記録が残る', () => {
  let l = run(lead(), TO_REVIEW);
  assert.equal(l.stage, 'review');
  assert.equal(l.records.docs?.via, 'LINE');
  assert.equal(l.records.docs?.at, '2026-12-21T01:00:00.000Z', '日本時間として保存');
  assert.equal(l.records.cand?.list.length, 3);
  assert.equal(l.records.fix?.url, 'https://meet.google.com/abc-defg-hij');
  assert.ok(l.records.remind);
  assert.equal(l.records.memo?.temp, '高い');
  l = run(l, [
    ['review', { checks: ['本人確認書類（法人は登記簿・印鑑証明）', '活動エリアの確定', '条件（費用・契約内容）の合意'], reason_license: '申請中', area: 'いわき市' }],
    ['contract_sent', { at: '2026-12-21T11:00', service: 'PDF' }],
    ['contract_signed', { at: '2026-12-22T11:00' }],
  ]);
  assert.equal(l.stage, 'issue');
  assert.equal(l.status, 'contacted', '⑦は発行前なので contacted');
  l = run(l, [['issue', { dealer_id: 'd1' }]]);
  assert.equal(l.stage, 'training');
  assert.equal(l.status, 'converted');
  assert.equal(l.campaign_status, 'converted');
  l = run(l, [['training_date', { at: '2027-01-29T09:00' }], ['start', { at: '2027-02-01T09:00' }]]);
  assert.equal(nextActionOf(l, NOW.getTime()).what, '開始済み');
  assert.ok((l.records.log ?? []).length >= 11, '履歴が残る');
});

test('次にやることの文（各段階）', () => {
  const w = (l: PipelineLead) => nextActionOf(l, NOW.getTime()).what;
  assert.equal(w(lead()), '資料を送る');
  const l2 = run(lead(), TO_REVIEW.slice(0, 1));
  assert.equal(w(l2), 'オンライン相談の候補日を3つ送る');
  const l3 = run(lead(), TO_REVIEW.slice(0, 2));
  assert.equal(w(l3), '確定日時を入れる');
  const l4 = run(lead(), TO_REVIEW.slice(0, 3));
  assert.match(w(l4), /^面談する/);
  assert.equal(w({ ...lead(), stage: 'meeting' }), '面談メモを残す');
  assert.equal(w({ ...lead(), stage: 'review' }), '審査書類と条件を確認する');
  assert.equal(w({ ...lead(), stage: 'contract' }), '契約書を送る');
  assert.equal(w({ ...lead(), stage: 'issue', user_id: null }), '会員登録をお願いする');
  assert.equal(nextActionOf({ ...lead(), stage: 'issue', user_id: null }, NOW.getTime()).primary?.disabled, undefined, '押すとメールで会員を探す');
});

test('入力の検証（空・必須チェック・段階違い・URL）', () => {
  const bad = (l: PipelineLead, op: Op, input: OpInput = {}) => { const r = applyOp(l, op, input, NOW); assert.equal(r.ok, false, op); return r.ok ? '' : r.error; };
  assert.match(bad(lead(), 'docs', { at: '' }), /送った日時/);
  assert.match(bad(lead(), 'cand', { c1: '2026-12-24T10:00' }), /②資料送付/);
  const l3 = run(lead(), TO_REVIEW.slice(0, 2));
  assert.match(bad(l3, 'fix', { at: '' }), /確定日時/);
  assert.match(bad(l3, 'fix', { at: '2026-12-24T10:00', url: 'javascript:alert(1)' }), /https/);
  assert.match(bad(l3, 'memo', { text: 'x' }), /③で日時が確定/);
  const l4 = run(lead(), TO_REVIEW.slice(0, 3));
  assert.match(bad(l4, 'memo', { text: '' }), /面談メモ/);
  const l5 = run(lead(), TO_REVIEW);
  assert.match(bad(l5, 'review', { checks: ['活動エリアの確定'] }), /チェック/);
  const must = ['活動エリアの確定', '条件（費用・契約内容）の合意'];
  assert.match(bad(l5, 'review', { checks: must }), /本人確認書類/);
  assert.match(bad(l5, 'review', { checks: must, reason_identity: '郵送待ち', reason_license: ' ' }), /古物商許可/);
  const okReview = run(l5, [['review', { checks: must, reason_identity: '郵送待ち', reason_license: '申請中' }]]);
  assert.equal(okReview.stage, 'contract');
  assert.deepEqual(okReview.records.review?.unchecked, [{ label: '本人確認書類', reason: '郵送待ち' }, { label: '古物商許可', reason: '申請中' }]);
  assert.match(bad({ ...lead(), stage: 'issue', user_id: null }, 'issue'), /会員登録/);
  assert.match(bad({ ...lead(), stage: 'contract' }, 'contract_signed', { at: '2026-12-22T10:00' }), /送った記録/);
  assert.match(bad(lead(), 'back'), /前の段階/);
});

test('見送り・連絡つかず・再開・1つ前に戻す', () => {
  // ③で見送り → 再開で③へ
  let l = run(lead(), TO_REVIEW.slice(0, 2));
  l = run(l, [['lost', { reason: '時期が合わない', memo: '来年' }]]);
  assert.equal(l.side_state, 'lost'); assert.equal(l.side_prev_stage, 'schedule'); assert.equal(l.status, 'closed');
  assert.equal(applyOp(l, 'docs', {}, NOW).ok, false, '見送り中は進められない');
  l = run(l, [['resume']]);
  assert.equal(l.side_state, null); assert.equal(l.stage, 'schedule'); assert.equal(l.status, 'contacted');
  // 連絡つかず → 再連絡 → 再開
  l = run(l, [['unreachable', { tries: '2' }], ['retry']]);
  assert.equal(l.side_state, 'unreachable'); assert.equal(l.contact_tries, 3); assert.equal(l.status, 'contacted');
  l = run(l, [['resume']]);
  assert.equal(l.stage, 'schedule');
  // 1つ前に戻す
  l = run(l, [['back']]);
  assert.equal(l.stage, 'docs'); assert.equal(l.status, 'contacted');
  // 連絡つかず → 見送り → 再開で止めた段階（docs）へ
  l = run(l, [['unreachable', { tries: '1' }], ['lost', { reason: 'その他' }], ['resume']]);
  assert.equal(l.stage, 'docs');
  // 発行済み・開始済みの扱い
  const issued = run({ ...lead(), stage: 'issue' }, [['issue', { dealer_id: 'd' }]]);
  assert.equal(applyOp(issued, 'back', {}, NOW).ok, false, '発行済みは戻せない');
  assert.equal(applyOp({ ...lead(), stage: 'training', status: 'converted' }, 'back', {}, NOW).ok, false, '移行前の加盟済みも戻せない');
});

test('ステップメール：②へ進んだら止め、①へ戻しても再開できない', () => {
  let l = run(lead(), TO_REVIEW.slice(0, 1));
  assert.equal(l.campaign_status, 'stopped');
  assert.equal(l.records.campaign_stop, 'advanced');
  l = run(l, [['back']]);
  assert.equal(l.stage, 'new'); assert.equal(l.status, 'new');
  assert.equal(l.campaign_status, 'stopped', '①に戻しても止めたまま');
  assert.equal(canResumeCampaign(l), false);
  assert.equal(applyOp(l, 'campaign_resume', {}, NOW).ok, false);
  assert.equal(campaignBlockedByPipeline({ status: 'new', stage: 'new', records: l.records }), true, '日次処理でも送らない');
});

test('ステップメール：連絡つかず中は止め、①へ戻ったときだけ再開できる（自動では再開しない）', () => {
  let l = run(lead(), [['unreachable', { tries: '3' }]]);
  assert.equal(l.campaign_status, 'stopped');
  assert.equal(campaignBlockedByPipeline({ status: l.status, stage: l.stage, side_state: l.side_state, records: l.records }), true);
  assert.equal(canResumeCampaign(l), false, '連絡つかず中は再開できない');
  l = run(l, [['resume']]);
  assert.equal(l.stage, 'new'); assert.equal(l.status, 'new');
  assert.equal(l.campaign_status, 'stopped', '再開（つながった）では自動で配信しない');
  assert.equal(canResumeCampaign(l), true);
  l = run(l, [['campaign_resume']]);
  assert.equal(l.campaign_status, 'active');
  assert.equal(campaignBlockedByPipeline({ status: l.status, stage: l.stage, side_state: l.side_state, records: l.records }), false);
  // ②以降で連絡つかず → 再開しても止めたまま
  let m = run(lead(), [...TO_REVIEW.slice(0, 1), ['unreachable', { tries: '1' }], ['resume']]);
  assert.equal(m.stage, 'docs'); assert.equal(canResumeCampaign(m), false);
  // 見送りから①へ再開しても、再開はできない
  m = run(lead(), [['lost', { reason: 'その他' }], ['resume']]);
  assert.equal(m.stage, 'new'); assert.equal(canResumeCampaign(m), false);
  // ①で手動停止 → 再開できる
  const n = run(lead(), [['campaign_stop']]);
  assert.equal(n.campaign_status, 'stopped'); assert.equal(canResumeCampaign(n), true);
});

test('日次処理の判定（status・段階・連絡つかず・見送り）と、列が無い古い行', () => {
  assert.equal(campaignBlockedByPipeline({ status: 'new' }), false, '列が無い（マイグレーション前）・新規は従来どおり');
  assert.equal(campaignBlockedByPipeline({ status: 'contacted' }), true);
  assert.equal(campaignBlockedByPipeline({ status: 'new', stage: 'docs' }), true);
  assert.equal(campaignBlockedByPipeline({ status: 'new', stage: 'new', side_state: 'unreachable' }), true);
  const src = readFileSync(path.join(ROOT, 'app', 'api', 'lead-campaign', 'route.ts'), 'utf8');
  assert.ok(src.includes('plan.stopWhenHandled && campaignBlockedByPipeline(lead)'));
});

test('古い行の読み替え（列が無い・status だけ）', () => {
  assert.equal(normalizeLead({ id: 'a', status: 'contacted', created_at: '2026-12-01T00:00:00Z' }).stage, 'docs');
  assert.equal(normalizeLead({ id: 'a', status: 'converted', created_at: '2026-12-01T00:00:00Z' }).stage, 'training');
  assert.equal(normalizeLead({ id: 'a', status: 'closed', created_at: '2026-12-01T00:00:00Z' }).side_state, 'lost');
  const n = normalizeLead({ id: 'a', status: 'new', stage: 'schedule', records: { fix: { at: 'x', method: 'm', set_at: 'y' } }, created_at: '2026-12-01T00:00:00Z' });
  assert.equal(n.stage, 'schedule'); assert.equal(n.records.fix?.method, 'm');
  // 列の追加後、古い画面で status だけ変えられた行（stage は既定値 new のまま）
  const gap = (status: string) => normalizeLead({ id: 'g', status, stage: 'new', side_state: null, records: {}, created_at: '2026-12-01T00:00:00Z' });
  assert.equal(gap('contacted').stage, 'docs'); assert.equal(gap('contacted').records.migrated, true);
  assert.equal(gap('converted').stage, 'training');
  assert.equal(gap('closed').side_state, 'lost'); assert.equal(gap('closed').side_prev_stage, 'new');
  // 新しい画面の「①で連絡つかず」（status contacted）は読み替えない
  assert.equal(normalizeLead({ id: 'u', status: 'contacted', stage: 'new', side_state: 'unreachable', side_prev_stage: 'new', records: {}, created_at: '2026-12-01T00:00:00Z' }).stage, 'new');
});

test('日時：datetime-local は日本時間として扱う', () => {
  assert.equal(parseJstLocal('2027-01-10T19:00'), '2027-01-10T10:00:00.000Z');
  assert.equal(parseJstLocal(''), null);
  assert.equal(parseJstLocal('2027/01/10 19:00'), null);
  assert.equal(toJstLocal('2027-01-10T10:00:00.000Z'), '2027-01-10T19:00');
});

test('滞留日数と「急ぎ」', () => {
  assert.equal(stayOf(lead({ stage_at: '2026-12-21T02:00:00Z' }), NOW.getTime()).level, 'ok');
  assert.equal(stayOf(lead({ stage_at: '2026-12-20T02:00:00Z' }), NOW.getTime()).level, 'mid');
  assert.equal(stayOf(lead({ stage_at: '2026-12-18T02:00:00Z' }), NOW.getTime()).level, 'bad');
  const s = stayOf(lead({ stage: 'schedule', records: { fix: { at: '2026-12-24T01:00:00Z', method: 'Zoom', set_at: '' } }, stage_at: '2026-12-10T00:00:00Z' }), NOW.getTime());
  assert.match(s.text, /面談まであと 3日/);
});

test('文面テンプレート5種：メール・LINE、差し込み、送信の処理なし', () => {
  const l = run(lead(), TO_REVIEW.slice(0, 3));
  for (const k of TEMPLATE_KEYS) {
    const t = fillTemplate(k, { name: 'テスト 太郎', track: 'franchise', records: l.records, staff: '吉田' });
    assert.ok(t.mailSubject.startsWith('【'), k);
    assert.ok(t.mail.startsWith('テスト 太郎 様'), k);
    assert.ok(t.line.startsWith('テスト 太郎 様'), k);
  }
  const fixed = fillTemplate('fixed', { name: 'テスト', track: 'franchise', records: l.records });
  assert.ok(fixed.mail.includes('https://meet.google.com/abc-defg-hij'));
  assert.ok(fixed.mail.includes('12月24日'));
  assert.ok(fixed.mail.includes('｛担当者名｝'), '担当者名が未入力なら｛ ｝で残す');
  const cand = fillTemplate('cand', { name: 'テスト', track: 'listing', records: l.records });
  assert.ok(cand.line.includes('12月25日'));
  const src = readFileSync(path.join(ROOT, 'lib', 'lead-templates.ts'), 'utf8') + readFileSync(path.join(ROOT, 'components', 'admin', 'LeadPipelineCard.tsx'), 'utf8');
  for (const w of ['sendEmail', 'pushLine', 'fetch(', 'createNotification']) assert.equal(src.includes(w), false, `送信しない: ${w}`);
});

test('資料は先に送る：/fc 向けの文面に「最初から資料はお送りしません」を残さない', () => {
  const all = [...FRANCHISE_STEPS, ...LISTING_STEPS].map((s) => s.subject + s.body.join('')).join('\n');
  assert.equal(all.includes('最初から資料'), false);
  assert.ok(FRANCHISE_STEPS[0].body.join('').includes('資料をお送りし'));
  assert.equal(OFFER_STEPS.length, 4, 'プロ向けのオファーは変えない');
  for (const f of [['app', 'join', 'actions.ts'], ['app', 'fc', 'page.tsx']]) {
    const s = readFileSync(path.join(ROOT, ...f), 'utf8');
    assert.equal(/最初から資料は(お送り|送り)ません/.test(s), false, f.join('/'));
  }
});

test('マイグレーション：追加だけ・@verify・戻し方のSQLがある', () => {
  const up = readFileSync(path.join(ROOT, 'supabase', 'migrations', '20240812_dealer_lead_pipeline.sql'), 'utf8');
  assert.match(up.split('\n')[0], /^-- @verify dealer_leads\(stage,stage_at,side_state,side_prev_stage,side_at,contact_tries,records,note\)/);
  assert.equal(/drop\s+(table|column)/i.test(up.replace(/^--.*$/gm, '')), false, '既存の列・表を消さない');
  const down = readFileSync(path.join(ROOT, 'supabase', 'rollbacks', '20240812_dealer_lead_pipeline.down.sql'), 'utf8');
  for (const c of ['stage', 'stage_at', 'side_state', 'side_prev_stage', 'side_at', 'contact_tries', 'records', 'note']) assert.ok(down.includes(`drop column if exists ${c}`), c);
});
