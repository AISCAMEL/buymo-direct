// 査定提示 → チャレンジ提案 → 出品 → 買取保証 → 次は買いたい（偽物の DB・偽物の送信先だけを使う。実在のお客様には送らない）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journeyConfig } from '../lib/seller-journey/config';
import { buildOffer, step, deadlines, dueReminder, signLink, verifyLink, canAccess, canClaim, photoChecklist, REQUIRED_PHOTOS, termsFromOffer, parseBuyIntent, savedSearchParams, type JourneyState } from '../lib/seller-journey/core';
import * as S from '../lib/seller-journey/service';
import type { Appraisal, JourneyRepo, JourneyRow, Ctx } from '../lib/seller-journey/service';

const DAY = 86_400_000;
const T0 = new Date('2026-12-01T00:00:00Z');

class MemRepo implements JourneyRepo {
  apps = new Map<string, Appraisal & Record<string, unknown>>();
  js: JourneyRow[] = [];
  offers: { appraisal_id: string; version: number; superseded: boolean }[] = [];
  events: { journey_id: string; type: string; actor: string }[] = [];
  notices = new Map<string, string>();
  searches: { userId: string; params: Record<string, string> }[] = [];
  async ready() { return true; }
  async getAppraisal(id: string) { return this.apps.get(id) ?? null; }
  async attachUser(id: string, uid: string) { const a = this.apps.get(id); if (!a || a.user_id) return false; a.user_id = uid; return true; }
  async mirrorAppraisal(id: string, p: Record<string, unknown>) { Object.assign(this.apps.get(id)!, p); }
  async getJourney(aid: string) { const j = this.js.find((x) => x.appraisal_id === aid); return j ? structuredClone(j) : null; }
  async getJourneyById(id: string) { const j = this.js.find((x) => x.id === id); return j ? structuredClone(j) : null; }
  async createJourney(row: Partial<JourneyRow> & { appraisal_id: string }) {
    if (this.js.some((x) => x.appraisal_id === row.appraisal_id)) return null;
    const j: JourneyRow = { id: `j${this.js.length + 1}`, user_id: null, pilot: true, stage: 'offered', rev: 0, offer_version: null, offer: null, choice: null, choice_at: null, terms: null, agreed_version: null, agreed_at: null, listing_id: null, listing_started_at: null, photos: [], used_tokens: [], stats: {}, next_contact_at: null, assignee: null, consent: {}, buy_intent: null, buy_search_id: null, created_at: '', updated_at: '', ...row };
    this.js.push(j); return structuredClone(j);
  }
  async updateJourney(id: string, rev: number, p: Partial<JourneyRow>) {
    const j = this.js.find((x) => x.id === id); if (!j || j.rev !== rev) return false;
    Object.assign(j, structuredClone(p), { rev: rev + 1 }); return true;
  }
  async addOffer(aid: string) { const v = this.offers.filter((o) => o.appraisal_id === aid).length + 1; this.offers.forEach((o) => { if (o.appraisal_id === aid) o.superseded = true; }); this.offers.push({ appraisal_id: aid, version: v, superseded: false }); return v; }
  async addEvent(journey_id: string, type: string, actor: string) { this.events.push({ journey_id, type, actor }); }
  async claimNotice(k: string) { if (this.notices.has(k)) return false; this.notices.set(k, 'pending'); return true; }
  async markNotice(k: string, s: string) { this.notices.set(k, s); }
  async noticeKeys(jid: string) { return new Set([...this.notices.keys()].filter((k) => k.startsWith(`sj:${jid}:`))); }
  async activeJourneys(stages: string[]) { return this.js.filter((j) => stages.includes(j.stage)).map((j) => structuredClone(j)); }
  async saveSearch(userId: string, _n: string, params: Record<string, string>) { this.searches.push({ userId, params }); return `s${this.searches.length}`; }
  async userEmail() { return 'member@example.test'; }
}

function setup(opts: { env?: Record<string, string>; failEmail?: boolean } = {}) {
  const repo = new MemRepo();
  repo.apps.set('A1', { id: 'A1', user_id: 'U1', contact_email: 'owner@example.test', contact_name: 'テスト', maker: 'トヨタ', model: 'プリウス', year: 2019, prefecture: '東京都', photos: [{ url: 'https://x.test/f.jpg', caption: 'フロント（正面）' }, { url: 'https://x.test/s.jpg', caption: '車検証' }] });
  repo.apps.set('A2', { id: 'A2', user_id: 'U2', contact_email: 'other@example.test', contact_name: '他人', maker: 'ホンダ', model: 'フィット', year: 2018, prefecture: '大阪府' });
  repo.apps.set('A3', { id: 'A3', user_id: null, contact_email: 'guest@example.test', contact_name: '未登録', maker: 'スズキ', model: 'ワゴンR', year: 2017, prefecture: '東京都' });
  const sent: { ch: string; to: string; text: string }[] = [];
  const failed: string[] = [];
  let now = T0;
  const c: Ctx = {
    repo, now: () => now, secret: 'test-secret', cfg: journeyConfig(opts.env ?? {}),
    notify: {
      async email(to, subject, html) { if (opts.failEmail) return { ok: false, error: 'boom' }; sent.push({ ch: 'email', to, text: subject + html }); return { ok: true }; },
      async line(uid, text) { sent.push({ ch: 'line', to: uid, text }); return { ok: true }; },
      opsEmail: () => 'ops@example.test', site: () => 'https://buymo.example',
      async failed(j) { failed.push(j.dedupe_key); },
    },
  };
  return { c, repo, sent, failed, at: (d: Date) => { now = d; } };
}
const staff = { id: 'STAFF', isAdmin: true };
const u1 = { id: 'U1', isAdmin: false, email: 'owner@example.test' };
const u2 = { id: 'U2', isAdmin: false, email: 'other@example.test' };

test('設定：既定は 有効期限7日・出品/保証30日、環境変数で変更でき、提示済みの案件は提示時点の条件を保つ', async () => {
  const d = journeyConfig({});
  assert.equal(d.offerValidDays, 7); assert.equal(d.listingDays, 30); assert.equal(d.mode, 'pilot');
  const changed = journeyConfig({ OFFER_VALID_DAYS: '10', LISTING_DAYS: '45', GUARANTEE_CLAIM_DAYS: '3' });
  assert.equal(changed.offerValidDays, 10); assert.equal(changed.listingDays, 45);
  assert.equal(journeyConfig({ OFFER_VALID_DAYS: 'abc' }).offerValidDays, 7);
  const o = buildOffer({ buyPrice: 1_000_000, listPrice: 1_300_000, guaranteePrice: 900_000 }, d, T0);
  assert.ok(o.ok);
  if (!o.ok) return;
  assert.equal(o.offer.validUntil, new Date(T0.getTime() + 7 * DAY).toISOString());
  // 設定を変えても、提示済みのスナップショットの期限・日数は変わらない
  const dl = deadlines(o.offer, new Date(T0.getTime() + 2 * DAY).toISOString());
  assert.equal(dl.listingUntil, new Date(T0.getTime() + 32 * DAY).toISOString());
  assert.equal(dl.claimUntil, new Date(T0.getTime() + 39 * DAY).toISOString());
  const o2 = buildOffer({ buyPrice: 1_000_000, listPrice: 1_300_000, guaranteePrice: 900_000 }, changed, T0);
  assert.ok(o2.ok && o2.offer.listingDays === 45 && o.offer.listingDays === 30);
});

test('3つの金額：出品価格と手元残額・差額・費用を分けて計算し、保証額が買取より高い提示は断る', () => {
  const cfg = journeyConfig({});
  const r = buildOffer({ buyPrice: 1_000_000, listPrice: 1_300_000, guaranteePrice: 900_000, prefecture: '大阪府' }, cfg, T0);
  assert.ok(r.ok); if (!r.ok) return;
  const fee = r.offer.soldCosts.reduce((s, x) => s + x.amount, 0);
  // 売り手のエスクロー手数料：130万円 → 200万円までの帯。T0（2026-12-01）はリリースキャンペーン中で19,900円（通常39,800円）
  assert.equal(fee, 19_900);
  assert.equal(r.offer.netIfSold, 1_300_000 - 19_900);
  const after = buildOffer({ buyPrice: 1_000_000, listPrice: 1_300_000, guaranteePrice: 900_000, prefecture: '大阪府' }, cfg, new Date('2027-04-01T00:00:00+09:00'));
  assert.ok(after.ok); if (!after.ok) return;
  assert.equal(after.offer.soldCosts.reduce((s, x) => s + x.amount, 0), 39_800);
  assert.equal(r.offer.diffVsBuy, r.offer.netIfSold - 1_000_000);
  assert.ok(r.offer.netIfGuarantee < 900_000, '遠方は陸送費の目安を引く');
  assert.ok(r.offer.afterDrop && r.offer.afterDrop.listPrice === 1_235_000);
  assert.ok(r.offer.basis.some((b) => b.includes('手元残額（見込み）')));
  assert.ok(r.offer.conditions.some((c) => c.includes('ローン')));
  assert.deepEqual(buildOffer({ buyPrice: 1_000_000, listPrice: 1_300_000, guaranteePrice: 1_100_000 }, cfg, T0), { ok: false, error: 'guarantee_above_buy' });
  assert.deepEqual(buildOffer({ buyPrice: 1_000_000, listPrice: 900_000, guaranteePrice: 800_000 }, cfg, T0), { ok: false, error: 'list_below_buy' });
});

test('状態遷移：提示→チャレンジ→写真→条件提示→合意→出品→期限→買取保証。合意なしに出品できない', () => {
  const cfg = journeyConfig({});
  const o = buildOffer({ buyPrice: 1_000_000, listPrice: 1_300_000, guaranteePrice: 900_000 }, cfg, T0);
  assert.ok(o.ok); if (!o.ok) return;
  let s: JourneyState = { stage: 'offered', offer: o.offer, terms: null, agreedVersion: null, listingStartedAt: null };
  const go = (a: Parameters<typeof step>[1], at = T0) => { const r = step(s, a, at); assert.ok(r.ok, JSON.stringify(r)); if (r.ok) s = r.next; };
  go({ type: 'choose', choice: 'challenge' });
  assert.equal(s.stage, 'photos');
  assert.deepEqual(step(s, { type: 'start_listing' }, T0), { ok: false, error: 'not_agreed' });
  go({ type: 'present_terms', terms: termsFromOffer(o.offer, cfg) });
  assert.equal(s.stage, 'terms');
  assert.deepEqual(step(s, { type: 'start_listing' }, T0), { ok: false, error: 'not_agreed' });
  assert.deepEqual(step(s, { type: 'agree', version: 99 }, T0), { ok: false, error: 'terms_changed' });
  go({ type: 'agree', version: 1 });
  go({ type: 'start_listing' }, new Date(T0.getTime() + DAY));
  assert.equal(s.stage, 'listing');
  // 出品中の条件変更は再合意が必要（合意前に変わった版には合意できない）
  go({ type: 'present_terms', terms: termsFromOffer(o.offer, cfg, { listPrice: 1_250_000 }) });
  assert.equal(s.stage, 'listing'); assert.equal(s.terms!.version, 2); assert.equal(s.agreedVersion, 1);
  go({ type: 'agree', version: 2 });
  assert.deepEqual(step(s, { type: 'expire' }, new Date(T0.getTime() + 10 * DAY)), { ok: false, error: 'not_yet_due' });
  go({ type: 'expire' }, new Date(T0.getTime() + 31 * DAY));
  assert.equal(s.stage, 'expired');
  assert.deepEqual(step(s, { type: 'claim' }, new Date(T0.getTime() + 40 * DAY)), { ok: false, error: 'claim_expired' });
  go({ type: 'claim' }, new Date(T0.getTime() + 33 * DAY));
  assert.equal(s.stage, 'guarantee');
  assert.deepEqual(step(s, { type: 'stop' }, T0), { ok: false, error: 'terminal' });
});

test('期限切れの金額は選べない（APIを直接たたいても拒否）・二重選択できない・他人の案件は見られない', async () => {
  const { c, repo, sent } = setup();
  assert.ok((await S.presentOffer(c, staff, { appraisalId: 'A1', buyPrice: 1_000_000, listPrice: 1_300_000, guaranteePrice: 900_000 })).ok);
  assert.deepEqual(await S.choose(c, u2, 'A1', 'buy_now'), { ok: false, error: 'forbidden' });
  assert.deepEqual(await S.presentOffer(c, u1, { appraisalId: 'A1', buyPrice: 1, listPrice: 2, guaranteePrice: 1 }), { ok: false, error: 'forbidden' });
  // 期限切れ
  const late = setup();
  await S.presentOffer(late.c, staff, { appraisalId: 'A1', buyPrice: 1_000_000, listPrice: 1_300_000, guaranteePrice: 900_000 });
  late.at(new Date(T0.getTime() + 8 * DAY));
  assert.deepEqual(await S.choose(late.c, u1, 'A1', 'challenge'), { ok: false, error: 'offer_expired' });
  // 二重選択（同時に2回）→ 1回だけ通る
  const [r1, r2] = await Promise.all([S.choose(c, u1, 'A1', 'challenge'), S.choose(c, u1, 'A1', 'buy_now')]);
  assert.equal([r1, r2].filter((r) => r.ok).length, 1);
  assert.deepEqual(await S.choose(c, u1, 'A1', 'buy_now'), { ok: false, error: 'already_chosen' });
  // お客様には選択の受付が email・line それぞれ1回、社内に1回
  const ack = sent.filter((s) => s.text.includes('受け付けました') && s.to !== 'ops@example.test');
  assert.equal(ack.filter((s) => s.ch === 'email').length, 1);
  assert.equal(ack.filter((s) => s.ch === 'line').length, 1);
  assert.equal(sent.filter((s) => s.to === 'ops@example.test').length, 1);
  assert.equal(repo.js[0].choice, r1.ok ? 'challenge' : 'buy_now');
});

test('提示の通知：金額・有効期限・保証・マイページのリンクを含み、社内情報を含まない。再提示は履歴を残し最新だけ有効', async () => {
  const { c, repo, sent } = setup();
  await S.presentOffer(c, staff, { appraisalId: 'A1', buyPrice: 1_000_000, listPrice: 1_300_000, guaranteePrice: 900_000 });
  const mail = sent.find((s) => s.ch === 'email')!;
  assert.match(mail.text, /1,000,000円/); assert.match(mail.text, /有効期限/); assert.match(mail.text, /買取保証額/);
  assert.match(mail.text, /https:\/\/buymo\.example\/dashboard\/appraisal\/A1\?t=/);
  assert.doesNotMatch(mail.text, /AI|本部|社内|admin|査定ID/);
  assert.equal(sent.filter((s) => s.ch === 'line').length, 1);
  await S.presentOffer(c, staff, { appraisalId: 'A1', buyPrice: 1_050_000, listPrice: 1_300_000, guaranteePrice: 900_000 });
  assert.equal(repo.offers.length, 2); assert.equal(repo.offers.filter((o) => !o.superseded).length, 1);
  assert.equal(repo.js[0].offer!.buyPrice, 1_050_000); assert.equal(repo.js[0].offer_version, 2);
  assert.equal(repo.apps.get('A1')!.price_low, 1_050_000); // 既存の画面にも最新だけ
  assert.equal(sent.filter((s) => s.ch === 'email').length, 2); // 版ごとに1回
});

test('写真：受け取り済みは担当者が取り込み、不足はチェックリスト。確認前は条件を出せない。代理登録と区別', async () => {
  const { c, repo } = setup();
  await S.presentOffer(c, staff, { appraisalId: 'A1', buyPrice: 1_000_000, listPrice: 1_300_000, guaranteePrice: 900_000 });
  await S.choose(c, u1, 'A1', 'challenge');
  assert.deepEqual(await S.importAppraisalPhotos(c, staff, 'A1', new Set(['車検証'])), { ok: true, value: 1 });
  assert.equal(repo.js[0].photos[0].source, 'appraisal');
  assert.deepEqual(await S.presentTerms(c, staff, 'A1'), { ok: false, error: 'photos_missing' });
  for (const l of REQUIRED_PHOTOS.slice(1)) await S.addPhoto(c, u1, 'A1', { url: `https://x.test/${encodeURIComponent(l)}.jpg`, caption: l });
  await S.addPhoto(c, staff, 'A1', { url: 'https://x.test/extra.jpg', caption: '傷・気になる箇所' });
  assert.equal(repo.js[0].photos.find((p) => p.url.endsWith('extra.jpg'))!.source, 'staff');
  assert.equal(photoChecklist(repo.js[0].photos).ready, false); // 担当者の確認待ち
  assert.deepEqual(await S.addPhoto(c, u2, 'A1', { url: 'https://x.test/z.jpg', caption: 'メーター' }), { ok: false, error: 'forbidden' });
  for (const p of [...repo.js[0].photos]) await S.reviewPhoto(c, staff, 'A1', p.url, 'approved');
  assert.equal(photoChecklist(repo.js[0].photos).ready, true);
  assert.ok((await S.presentTerms(c, staff, 'A1')).ok);
  assert.deepEqual(await S.agree(c, staff, 'A1', 1), { ok: false, error: 'forbidden' }); // 合意は本人だけ
  assert.deepEqual(await S.startListing(c, staff, 'A1', null), { ok: false, error: 'not_agreed' });
  assert.ok((await S.agree(c, u1, 'A1', 1)).ok);
  assert.deepEqual(await S.agree(c, u1, 'A1', 1), { ok: false, error: 'already_chosen' });
  assert.ok((await S.startListing(c, staff, 'A1', 'L1')).ok);
  assert.ok(repo.events.some((e) => e.type === 'agree:v1' && e.actor === 'customer'));
});

async function toListing() {
  const env = setup();
  const { c, repo } = env;
  await S.presentOffer(c, staff, { appraisalId: 'A1', buyPrice: 1_000_000, listPrice: 1_300_000, guaranteePrice: 900_000 });
  await S.choose(c, u1, 'A1', 'challenge');
  for (const l of REQUIRED_PHOTOS) await S.addPhoto(c, staff, 'A1', { url: `https://x.test/${encodeURIComponent(l)}.jpg`, caption: l });
  for (const p of [...repo.js[0].photos]) await S.reviewPhoto(c, staff, 'A1', p.url, 'approved');
  await S.presentTerms(c, staff, 'A1');
  await S.agree(c, u1, 'A1', 1);
  await S.startListing(c, staff, 'A1', 'L1');
  return env;
}

test('リマインダー：同じものは1回だけ・溜まった古い分はまとめて送らない・成約や停止で止まる', async () => {
  const { c, repo, sent, at } = await toListing();
  const count = () => sent.filter((s) => s.ch === 'line' && /出品1週目|出品2週目|近づいて|出品期限になりました/.test(s.text)).length;
  at(new Date(T0.getTime() + 7 * DAY + 3600_000));
  await S.tick(c); await S.tick(c); await S.tick(c);
  assert.equal(count(), 1, '1週目は1回だけ');
  at(new Date(T0.getTime() + 27 * DAY)); // 2週目と期限前が溜まっている → 新しい方だけ
  await S.tick(c);
  assert.equal(count(), 2);
  assert.ok(sent.some((s) => s.ch === 'line' && s.text.includes('近づいて')));
  assert.ok(!sent.some((s) => s.text.includes('出品2週目')));
  assert.ok(repo.js[0].next_contact_at, '担当者の次回連絡日が入る');
  // 期限到来 → 選択待ち・「期限になりました」1回
  at(new Date(T0.getTime() + 30 * DAY + 3600_000));
  await S.tick(c); await S.tick(c);
  assert.equal(repo.js[0].stage, 'expired');
  assert.equal(sent.filter((s) => s.ch === 'line' && s.text.includes('出品期限になりました')).length >= 1, true);
  const before = count();
  // 保証で買い取る → それ以降は何も送らない
  assert.ok((await S.claimGuarantee(c, u1, 'A1', true)).ok);
  at(new Date(T0.getTime() + 35 * DAY));
  await S.tick(c);
  assert.equal(count(), before);
});

test('定期処理を動かし始める前に期限・案内の日が来ていた分は、自動では動かさない・送らない', async () => {
  const late = await toListing();
  const n = late.sent.length;
  const since = new Date(T0.getTime() + 40 * DAY);
  late.at(new Date(since.getTime() + 3600_000));
  const r = await S.tick(late.c, undefined, since);
  assert.equal(r.held, 1); assert.equal(r.expired + r.lapsed + r.reminded, 0);
  assert.equal(late.repo.js[0].stage, 'listing'); assert.equal(late.sent.length, n);
  // 動かし始めたあとに来る案内は今まで通り
  const x = await toListing();
  const s2 = new Date(T0.getTime() + 8 * DAY); // 1週目の案内は動かす前
  x.at(new Date(s2.getTime() + 3600_000));
  assert.equal((await S.tick(x.c, undefined, s2)).reminded, 0);
  x.at(new Date(T0.getTime() + 27 * DAY));
  await S.tick(x.c, undefined, s2);
  assert.ok(x.sent.some((s) => s.ch === 'line' && s.text.includes('近づいて')));
  assert.ok(!x.sent.some((s) => /出品1週目|出品2週目/.test(s.text)));
  x.at(new Date(T0.getTime() + 30 * DAY + 3600_000));
  assert.equal((await S.tick(x.c, undefined, s2)).expired, 1);
});

test('成約で止まり、「次は買いたい」へ。希望は既存の保存した検索（通知に同意したときだけ）につながる', async () => {
  const { c, repo, sent, at } = await toListing();
  at(new Date(T0.getTime() + 5 * DAY));
  assert.ok((await S.markSold(c, staff, 'A1')).ok);
  at(new Date(T0.getTime() + 7 * DAY + 3600_000));
  await S.tick(c);
  assert.ok(!sent.some((s) => s.text.includes('出品1週目')));
  assert.ok(sent.some((s) => s.text.includes('次のお車')));
  const it = parseBuyIntent({ maker: 'トヨタ', model: 'アクア', budget: '1,200,000', timing: 'now', loan: 'on', notify: 'on' })!;
  assert.deepEqual(savedSearchParams(it), { maker: 'トヨタ', model: 'アクア', price: '4' });
  assert.deepEqual(await S.registerBuyIntent(c, u2, 'A1', it), { ok: false, error: 'forbidden' });
  assert.ok((await S.registerBuyIntent(c, u1, 'A1', it)).ok);
  assert.equal(repo.searches[0].userId, 'U1');
  assert.equal(repo.js[0].buy_search_id, 's1');
  assert.ok(sent.some((s) => s.to === 'ops@example.test' && s.text.includes('次は買いたい')));
  assert.deepEqual(await S.registerBuyIntent(c, u1, 'A1', it), { ok: false, error: 'already_chosen' });
});

test('送信失敗は既存の再送の仕組み（audit）へ。再実行しても同じ通知は重複しない', async () => {
  const { c, failed, sent } = setup({ failEmail: true });
  await S.presentOffer(c, staff, { appraisalId: 'A1', buyPrice: 1_000_000, listPrice: 1_300_000, guaranteePrice: 900_000 });
  assert.equal(failed.length, 1); assert.match(failed[0], /offer:v1:email$/);
  assert.equal(sent.filter((s) => s.ch === 'line').length, 1);
});

test('リンク：署名・期限・他の案件・使い捨て。ログインせずに申し込んだ案件は本人のアカウントに1回だけ紐づく', async () => {
  const exp = new Date(T0.getTime() + DAY);
  const t = signLink('A3', 'k', exp, 'jti1');
  assert.deepEqual(verifyLink(t, 'A3', 'k', T0), { ok: true, jti: 'jti1' });
  assert.deepEqual(verifyLink(t, 'A1', 'k', T0), { ok: false, error: 'other_case' });
  assert.deepEqual(verifyLink(t, 'A3', 'k', new Date(T0.getTime() + 2 * DAY)), { ok: false, error: 'expired' });
  assert.deepEqual(verifyLink(t + 'x', 'A3', 'k', T0), { ok: false, error: 'bad' });
  assert.equal(canAccess({ user_id: null }, { id: 'U9', isAdmin: false }), false);
  assert.equal(canClaim({ user_id: 'U1', contact_email: null }, { id: 'U2', email: null }, true), false);

  const { c, repo } = setup();
  await S.presentOffer(c, staff, { appraisalId: 'A3', buyPrice: 500_000, listPrice: 650_000, guaranteePrice: 450_000 });
  const tok = signLink('A3', 'test-secret', new Date(T0.getTime() + DAY), 'once');
  assert.deepEqual(await S.choose(c, { id: 'U9', isAdmin: false }, 'A3', 'consult'), { ok: false, error: 'forbidden' });
  assert.ok((await S.claimByLink(c, { id: 'U9', isAdmin: false, email: 'someone@example.test' }, 'A3', tok)).ok);
  assert.equal(repo.apps.get('A3')!.user_id, 'U9');
  // 同じリンクで別の人は紐づけられない（使い捨て・他人の案件は上書きしない）
  assert.deepEqual(await S.claimByLink(c, { id: 'U8', isAdmin: false, email: null }, 'A3', tok), { ok: false, error: 'forbidden' });
  assert.ok((await S.choose(c, { id: 'U9', isAdmin: false }, 'A3', 'consult')).ok);
});

test('機能フラグ：off では提示できず、pilot は試験運用の案件だけお客様に見せる', async () => {
  const off = setup({ env: { SELLER_JOURNEY_MODE: 'off' } });
  assert.deepEqual(await S.presentOffer(off.c, staff, { appraisalId: 'A1', buyPrice: 1, listPrice: 2, guaranteePrice: 1 }), { ok: false, error: 'disabled' });
  const p = setup();
  await S.presentOffer(p.c, staff, { appraisalId: 'A1', buyPrice: 1_000_000, listPrice: 1_300_000, guaranteePrice: 900_000, pilot: false });
  assert.equal(p.sent.length, 0);
  assert.deepEqual(await S.choose(p.c, u1, 'A1', 'challenge'), { ok: false, error: 'not_found' });
});

test('送信失敗の再送：既存の processJob が notify_email / notify_line を送れる（audit からの再送と同じ経路）', async () => {
  const { MemoryStore } = await import('../lib/leads/store');
  const { processJob } = await import('../lib/leads/pipeline');
  const store = new MemoryStore(false);
  const sent: string[] = [];
  const tx = { email: async (to: string) => { sent.push(`email:${to}`); return { ok: true }; }, line: async (u: string) => { sent.push(`line:${u}`); return { ok: true }; }, opsEmail: () => null, slackConfigured: () => false, slack: async () => ({ ok: true }), gasConfigured: () => false, gas: async () => ({ ok: true }), site: () => 'https://buymo.example' };
  const j1 = await store.enqueue({ lead_id: null, kind: 'notify_email', dedupe_key: 'k1', payload: { to: 'a@example.test', subject: 's', html: 'h' } }, T0);
  const j2 = await store.enqueue({ lead_id: null, kind: 'notify_line', dedupe_key: 'k2', payload: { userId: 'U1', text: 't' } }, T0);
  assert.equal(await processJob(j1!, { store, tx, now: () => T0 }), 'sent');
  assert.equal(await processJob(j2!, { store, tx, now: () => T0 }), 'sent');
  assert.equal(await store.enqueue({ lead_id: null, kind: 'notify_email', dedupe_key: 'k1', payload: {} }, T0), null);
  assert.deepEqual(sent, ['email:a@example.test', 'line:U1']);
});

test('お客様向けの文面に「AI」「本部」・社内情報が入らない', async () => {
  const M = await import('../lib/seller-journey/messages');
  const cfg = journeyConfig({});
  const o = buildOffer({ buyPrice: 1_000_000, listPrice: 1_300_000, guaranteePrice: 900_000 }, cfg, T0);
  assert.ok(o.ok); if (!o.ok) return;
  const t = { ...termsFromOffer(o.offer, cfg), version: 1 };
  const all = [M.offerMessage('車', o.offer, 'https://x'), M.termsMessage('車', t, 'https://x', true), M.buyNextInvite('車', 'https://x'),
    ...(['challenge', 'buy_now', 'consult', 'decline'] as const).map((c) => M.choiceMessage('車', c, 'https://x')),
    ...(['listing', 'sold', 'expired', 'guarantee', 'closed', 'lapsed', 'stopped'] as const).map((s) => M.stageMessage('車', s, 'https://x')),
    ...cfg.reminders.map((r) => ({ title: r.title, text: r.body }))];
  for (const m of all) assert.doesNotMatch(m.title + m.text + t.care.join('') + o.offer.conditions.join(''), /AI|本部|社内|admin/);
});
