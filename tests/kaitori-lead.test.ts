import { test } from 'node:test';
import assert from 'node:assert/strict';
import { announceKaitoriLead, isBusinessDay, leadText, recordKaitoriLead, slackLeadBlocks, sourceLine, utmOf, type KaitoriLead } from '../lib/kaitori-lead';

const lead: KaitoriLead = {
  kind: '買取LPの申込', genre: '車買取（買取LP・軽自動車）',
  maker: 'ホンダ', model: 'N-BOX', year: 2019, mileageKm: 52000, condition: '小さな傷・へこみあり', color: 'ホワイト', repair: 'なし',
  prefecture: null, estimate: { low: 580000, high: 720000 }, needsCheck: false,
  name: 'テスト 太郎', phone: '090-1234-5678', email: 'test@example.com', photos: ['https://example.com/p1.jpg'],
  source: { channel: '買取LP（軽自動車）', page: 'https://kaitori.buymo.me/kei', landing: 'https://kaitori.buymo.me/kei?utm_source=google&utm_campaign=kei', referrer: 'https://www.google.com/', utm: utmOf('https://kaitori.buymo.me/kei?utm_source=google&utm_campaign=kei') },
  notes: '【買取LP・軽自動車】テスト', appraisalId: '00000000-0000-0000-0000-000000000000',
};

test('Slack 通知に全項目（車種・年式・走行距離・状態・氏名・電話・メール・写真・流入元・案件ID）が入る', () => {
  const { blocks, text } = slackLeadBlocks(lead, 'CS-7100', 'https://buymo.me/admin/appraisals', true);
  const s = JSON.stringify(blocks);
  for (const v of ['CS-7100', '車買取（買取LP・軽自動車）', 'ホンダ N-BOX', '2019年', '52,000km', '小さな傷・へこみあり', 'テスト 太郎', '090-1234-5678', 'test@example.com', '1枚', 'https://example.com/p1.jpg', 'kaitori.buymo.me/kei', 'www.google.com', 'utm_source=google', '58万円〜72万円', '自動返信メール送信済み']) {
    assert.ok(s.includes(v), `Slack 通知に「${v}」がない`);
  }
  assert.ok(!s.includes('*電話*\\n—') && !s.includes('*メール*\\n—') && !s.includes('*ジャンル*\\n—'), '空欄（—）が残っている');
  assert.ok(text.includes('CS-7100'));
});

test('台帳のメモにも全項目が入る', () => {
  const t = leadText(lead, 'CS-7100');
  for (const v of ['案件ID：CS-7100', '車種：ホンダ N-BOX', '年式：2019年', '走行距離：52,000km', '状態：', '電話：090-1234-5678', 'メール：test@example.com', '写真：1枚', '流入元：']) assert.ok(t.includes(v), v);
  assert.match(sourceLine(lead.source), /参照元：www\.google\.com/);
});

test('営業日の判定（土日・祝日・年末年始は休み）', () => {
  assert.equal(isBusinessDay(new Date('2026-12-11T01:00:00Z')), true); // 金
  assert.equal(isBusinessDay(new Date('2026-12-12T01:00:00Z')), false); // 土
  assert.equal(isBusinessDay(new Date('2027-01-11T01:00:00Z')), false); // 成人の日
  assert.equal(isBusinessDay(new Date('2026-12-30T01:00:00Z')), false); // 年末
});

type Call = { url: string; body: Record<string, unknown> };
function mockFetch(gasReply: (b: Record<string, unknown>) => unknown, slackOk = true) {
  const calls: Call[] = [];
  const orig = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}'));
    calls.push({ url: String(url), body });
    if (String(url).includes('hooks.slack.com')) return new Response(slackOk ? 'ok' : 'invalid', { status: slackOk ? 200 : 400 });
    return new Response(JSON.stringify(gasReply(body)), { status: 200 });
  }) as typeof fetch;
  return { calls, restore: () => { globalThis.fetch = orig; } };
}

test('Webhook あり：台帳は type case（GAS の通知なし）→ サイトから全項目の Slack 通知', async () => {
  process.env.SLACK_KAITORI_WEBHOOK_URL = 'https://hooks.slack.com/services/T/B/x';
  process.env.GAS_LEAD_URL = 'https://script.example/exec';
  const m = mockFetch((b) => (b.type === 'case' ? { status: 'ok', action: 'created', id: 'CS-7101' } : { status: 'ok' }));
  try {
    const caseId = await recordKaitoriLead(lead);
    assert.equal(caseId, 'CS-7101');
    const gasCase = m.calls.find((c) => c.body.type === 'case')!;
    for (const k of ['name', 'phone', 'email', 'genre', 'source', 'memo']) assert.ok(gasCase.body[k], `台帳に ${k} がない`);
    const r = await announceKaitoriLead(lead, caseId, 'https://buymo.me/admin/appraisals', true);
    assert.deepEqual(r, { caseId: 'CS-7101', slack: 'site' });
    assert.ok(m.calls.some((c) => c.url.includes('hooks.slack.com') && JSON.stringify(c.body).includes('090-1234-5678')));
    assert.ok(!m.calls.some((c) => c.body.type === 'buymo_lead'), 'GAS の通知（buymo_lead）は送らない');
  } finally { m.restore(); delete process.env.SLACK_KAITORI_WEBHOOK_URL; }
});

test('Webhook あり・Slack 失敗：GAS の通知に切り替えて取りこぼさない', async () => {
  process.env.SLACK_KAITORI_WEBHOOK_URL = 'https://hooks.slack.com/services/T/B/x';
  const m = mockFetch(() => ({ status: 'ok', caseId: 'CS-7102' }), false);
  try {
    const r = await announceKaitoriLead(lead, 'CS-7101', 'https://buymo.me/admin/appraisals', true);
    assert.equal(r.slack, 'gas_fallback');
    assert.ok(m.calls.some((c) => c.body.type === 'buymo_lead'));
  } finally { m.restore(); delete process.env.SLACK_KAITORI_WEBHOOK_URL; }
});

test('Webhook なし：GAS の通知（電話・ジャンル入り。メール・車両・流入元はジャンル欄に。email 欄は空で旧案内メールを防ぐ）', async () => {
  const m = mockFetch(() => ({ status: 'ok', caseId: 'CS-7103' }));
  try {
    assert.equal(await recordKaitoriLead(lead), null);
    const r = await announceKaitoriLead(lead, null, 'https://buymo.me/admin/appraisals', true);
    assert.deepEqual(r, { caseId: 'CS-7103', slack: 'gas' });
    const b = m.calls.find((c) => c.body.type === 'buymo_lead')!.body;
    assert.equal(b.phone, '090-1234-5678');
    assert.equal(b.email, '');
    for (const v of ['車買取（買取LP・軽自動車）', 'ホンダ N-BOX 2019年', '52,000km', '状態：小さな傷・へこみあり', 'メール：test@example.com', '流入元：買取LP（軽自動車）']) assert.ok(String(b.genre).includes(v), v);
  } finally { m.restore(); }
});
