// 電子契約の保存と進行（サーバー専用・サービスロール）。
// 誰が見てよいか・操作してよいかは、呼び出し側が loadForViewer / adminContext で確かめる。
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { createNotification } from '@/lib/notifications';
import { emailLayout, isEmailConfigured, sendEmail } from '@/lib/email';
import { alertOps, escapeHtml } from '@/lib/ops-alert';
import { lineUserIdFromEmail } from '@/lib/line';
import { kycStatusOf, sellerVerified } from '@/lib/kyc-gate';
import { escrowNumbers, sameNumbers } from '@/lib/contracts/escrow-fields';
import { canonicalJson, eventHash, newToken, normalizeBody, sha256, verifyContract, type ChainEvent, type VerifyResult } from '@/lib/contracts/integrity';
import { TEMPLATES, cleanFields, fieldProblems, renderContract, yen, type ContractStatus, type ContractType, type Fields, type PartyRole } from '@/lib/contracts/templates';
import { mailSiteUrl } from '@/lib/site-url';

export type Db = ReturnType<typeof createServiceClient>;
export type Contract = {
  id: string; contract_no: string; type: ContractType; status: ContractStatus; is_test: boolean; template_version: string; title: string;
  fields: Fields; body: string; body_sha256: string; escrow_id: string | null; source_ref: string | null; created_by: string | null;
  sent_at: string | null; agreed_at: string | null; completed_at: string | null; cancelled_at: string | null; cancel_reason: string | null; created_at: string; updated_at: string;
};
export type Party = {
  id: string; contract_id: string; role: PartyRole; name: string; email: string | null; user_id: string | null; token_sha256: string | null;
  identity_ok_at: string | null; identity_method: string | null; identity_note: string | null; identity_by: string | null;
};
export type Consent = {
  id: string; contract_id: string; party_id: string; user_id: string | null; typed_name: string; checks: string[]; body_sha256: string; template_version: string;
  identity_status: string; via: 'login' | 'link'; ip: string | null; user_agent: string | null; agreed_at: string;
};
export type Bundle = { contract: Contract; parties: Party[]; consents: Consent[]; events: ChainEvent[]; verify: VerifyResult };

export const E_CONTRACTS_MIGRATION = '20240814_e_contracts.sql';
const SITE = () => process.env.NEXT_PUBLIC_SITE_URL ?? 'https://buymo.me';

/** プレビュー環境では契約を作らない・動かさない（本番と同じデータにつながることがあるため）。 */
export function contractsWritable(): boolean {
  return process.env.VERCEL_ENV !== 'preview' && process.env.VERCEL_ENV !== 'development';
}

/** 表があるか（データベースの更新前は false）。 */
export async function contractsReady(db: Db = createServiceClient()): Promise<boolean> {
  const { error } = await db.from('e_contracts').select('id').limit(1);
  return !error;
}

// ── 文面の確認（本部が「この文面で使う」と決めた版だけ、実際の契約に使える） ──
type Approval = { version: string; at: string; by: string };
const APPROVAL_KEY = 'e_contract_templates';

export async function templateApprovals(db: Db = createServiceClient()): Promise<Partial<Record<ContractType, Approval>>> {
  const { data } = await db.from('app_settings').select('value').eq('key', APPROVAL_KEY).maybeSingle();
  return ((data as { value?: Partial<Record<ContractType, Approval>> } | null)?.value ?? {});
}
export async function templateApproved(type: ContractType, db: Db = createServiceClient()): Promise<boolean> {
  return (await templateApprovals(db))[type]?.version === TEMPLATES[type].version;
}
export async function setTemplateApproval(type: ContractType, on: boolean, by: string, db: Db = createServiceClient()): Promise<string | null> {
  const cur = await templateApprovals(db);
  if (on) cur[type] = { version: TEMPLATES[type].version, at: new Date().toISOString(), by };
  else delete cur[type];
  const { error } = await db.from('app_settings').upsert({ key: APPROVAL_KEY, value: cur, updated_at: new Date().toISOString() });
  return error ? '保存できませんでした。もう一度お試しください。' : null;
}

// ── 記録（1件ずつつながる） ──
export async function addEvent(db: Db, contractId: string, type: string, actor: string, detail: Record<string, unknown> = {}): Promise<void> {
  for (let i = 0; i < 5; i++) {
    const { data, error: readErr } = await db.from('e_contract_events').select('n, sha256').eq('contract_id', contractId).order('n', { ascending: false }).limit(1).maybeSingle();
    if (readErr) throw new Error(`契約の記録を読めません: ${readErr.message}`);
    const last = data as { n: number; sha256: string } | null;
    const clean = JSON.parse(canonicalJson(detail)) as Record<string, unknown>;
    const e = { contract_id: contractId, n: (last?.n ?? 0) + 1, type, actor, detail: clean, at: new Date().toISOString(), prev_sha256: last?.sha256 ?? null };
    const { error } = await db.from('e_contract_events').insert({ ...e, sha256: eventHash(e) });
    if (!error) return;
    if (error.code !== '23505') throw new Error(`契約の記録を保存できません: ${error.message}`);
  }
  throw new Error('契約の記録が混み合っています');
}

export async function loadContract(id: string, db: Db = createServiceClient()): Promise<Bundle | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data: c, error } = await db.from('e_contracts').select('*').eq('id', id).maybeSingle();
  if (error || !c) return null;
  const [p, s, e] = await Promise.all([
    db.from('e_contract_parties').select('*').eq('contract_id', id).order('created_at').order('role', { ascending: false }),
    db.from('e_contract_consents').select('*').eq('contract_id', id).order('agreed_at'),
    db.from('e_contract_events').select('*').eq('contract_id', id).order('n'),
  ]);
  const err = p.error ?? s.error ?? e.error;
  if (err) throw new Error(`契約書を読み込めません: ${err.message}`);
  const contract = c as Contract;
  const consents = (s.data ?? []) as Consent[];
  const events = (e.data ?? []) as ChainEvent[];
  return { contract, parties: (p.data ?? []) as Party[], consents, events, verify: verifyContract(contract, consents, events) };
}

// ── 作成 ──
export type NewParty = { role: PartyRole; name: string; email: string | null; userId?: string | null };

const contractNo = (test: boolean) => {
  const d = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10).replace(/-/g, '');
  return `${test ? 'TEST' : 'EC'}-${d}-${newToken().hash.slice(0, 6).toUpperCase()}`;
};

export async function createContract(db: Db, p: { type: ContractType; fields: Fields; parties: NewParty[]; isTest: boolean; escrowId?: string | null; sourceRef?: string | null; createdBy: string | null; actor: string }): Promise<{ id: string } | { error: string }> {
  const { title, body: raw } = renderContract(p.type, p.fields, p.isTest);
  const body = normalizeBody(raw);
  const { data, error } = await db.from('e_contracts').insert({
    contract_no: contractNo(p.isTest), type: p.type, is_test: p.isTest, template_version: TEMPLATES[p.type].version, title,
    fields: p.fields, body, body_sha256: sha256(body), escrow_id: p.escrowId ?? null, source_ref: p.sourceRef ?? null, created_by: p.createdBy,
  }).select('id').single();
  if (error || !data) return { error: error?.code === '23505' ? 'この取引の契約書は、すでに作られています。' : '契約書を作れませんでした。もう一度お試しください。' };
  const id = (data as { id: string }).id;
  const { error: pe } = await db.from('e_contract_parties').insert(p.parties.map((x) => ({ contract_id: id, role: x.role, name: x.name, email: x.email?.trim().toLowerCase() || null, user_id: x.userId ?? null })));
  if (pe) { await db.from('e_contracts').delete().eq('id', id); return { error: '相手方を登録できませんでした。もう一度お試しください。' }; }
  try { await addEvent(db, id, 'created', p.actor, { template_version: TEMPLATES[p.type].version, body_sha256: sha256(body), is_test: p.isTest }); }
  catch { await db.from('e_contracts').delete().eq('id', id); return { error: '契約の記録を保存できませんでした。もう一度お試しください。' }; }
  return { id };
}

/** 下書きの内容を直す（送付後は DB が止める）。 */
export async function updateDraft(db: Db, id: string, fields: Fields, parties: { role: PartyRole; name: string; email: string | null }[], actor: string): Promise<string | null> {
  const b = await loadContract(id, db);
  if (!b || b.contract.status !== 'draft') return '送付した契約書は直せません。取り消して作り直してください。';
  const { title, body: raw } = renderContract(b.contract.type, fields, b.contract.is_test);
  const body = normalizeBody(raw);
  for (const x of parties) {
    const { error } = await db.from('e_contract_parties').update({ name: x.name, email: x.email?.trim().toLowerCase() || null }).eq('contract_id', id).eq('role', x.role);
    if (error) return '相手方を保存できませんでした。';
  }
  const { data, error } = await db.from('e_contracts').update({ title, fields, body, body_sha256: sha256(body), template_version: TEMPLATES[b.contract.type].version }).eq('id', id).eq('status', 'draft').select('id');
  if (error || !data?.length) return '保存できませんでした。もう一度お試しください。';
  await addEvent(db, id, 'edited', actor, { body_sha256: sha256(body) });
  return null;
}

// ── メール ──
async function mailTo(to: string, subject: string, html: string): Promise<'sent' | 'off' | 'failed'> {
  if (process.env.VERCEL_ENV !== 'production') { console.info(`[contracts] 本番以外のためメールを送りません: ${subject}`); return 'off'; }
  if (!isEmailConfigured()) return 'off';
  const r = await sendEmail({ to, subject, html });
  if (!r.ok) console.error('[contracts] メールを送れませんでした:', r.error ?? '不明');
  return r.ok ? 'sent' : 'failed';
}
const p = (s: string) => `<p style="margin:8px 0;color:#475569;font-size:14px;line-height:1.7">${s}</p>`;
const btn = (href: string, label: string) => `<p style="margin:18px 0"><a href="${escapeHtml(href)}" style="background:#0C3A44;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">${label}</a></p>`;

/** リンクを作り直して（前のリンクは使えなくなる）、同意のお願いを送る。返す url は本部が手で送るときに使う。 */
export async function issueLink(db: Db, contract: Contract, party: Party, actor: string): Promise<{ url: string; mail: 'sent' | 'off' | 'failed' | 'none' } | { error: string }> {
  const t = newToken();
  const { error } = await db.from('e_contract_parties').update({ token_sha256: t.hash }).eq('id', party.id);
  if (error) return { error: 'リンクを作れませんでした。もう一度お試しください。' };
  const url = `${mailSiteUrl()}/contracts/${contract.id}/open?t=${t.token}`;
  let mail: 'sent' | 'off' | 'failed' | 'none' = 'none';
  if (party.email) {
    mail = await mailTo(party.email, `【BUYMO】${contract.title}のご確認のお願い`, emailLayout('契約書のご確認のお願い',
      p(`${escapeHtml(party.name)} 様`) + p('契約書をご用意しました。内容を最後までお読みいただき、よろしければ画面で同意をお願いします。ご不明な点は、同意の前にお気軽にお問い合わせください。')
      + p(`契約書：${escapeHtml(contract.title)}<br>契約番号：${escapeHtml(contract.contract_no)}`) + btn(url, '契約書を確認する')
      + p('このリンクはご本人専用です。ほかの方に転送しないでください。')));
  }
  await addEvent(db, contract.id, 'link', actor, { party_id: party.id, mail });
  if (party.user_id) await createNotification(party.user_id, 'system', '契約書のご確認をお願いします', contract.title, `/contracts/${contract.id}`).catch(() => {});
  return { url, mail };
}

/** 控え：全文・同意の記録・改ざん検知コードを、相手方の全員と本部へ送る。 */
export async function sendCopies(db: Db, id: string, actor: string): Promise<{ sent: number; off: number; failed: number }> {
  const out = { sent: 0, off: 0, failed: 0 };
  const b = await loadContract(id, db);
  if (!b) return out;
  const { contract, parties, consents } = b;
  const done = contract.status === 'completed';
  const rec = consents.map((c) => `${escapeHtml(TEMPLATES[contract.type].roles.find((r) => r.role === parties.find((x) => x.id === c.party_id)?.role)?.label ?? '')}：${escapeHtml(c.typed_name)}（${escapeHtml(jst(c.agreed_at))} 同意）`).join('<br>');
  for (const x of parties) {
    if (!x.email) continue;
    const r = await mailTo(x.email, `【BUYMO】${contract.title}の控え（${contract.contract_no}）`, emailLayout(done ? '契約が完了しました（控え）' : 'ご同意の控え',
      p(`${escapeHtml(x.name)} 様`) + p(done ? '契約が完了しました。控えをお送りします。大切に保管してください。' : 'ご同意を受け付けました。控えをお送りします。契約の完了は、あらためてお知らせします。')
      + p(`契約番号：${escapeHtml(contract.contract_no)}<br>${rec}`)
      + p(`改ざん検知コード（SHA-256）：<br><span style="font-family:monospace;font-size:12px;word-break:break-all">${contract.body_sha256}</span>`)
      + p('契約書は、このメールのほか、契約書のご案内のリンクやマイページの「契約書」からも見返せます。')
      + `<pre style="white-space:pre-wrap;font-family:sans-serif;font-size:13px;line-height:1.8;border:1px solid #e2e8f0;padding:16px;border-radius:8px">${escapeHtml(contract.body)}</pre>`));
    out[r]++;
  }
  await addEvent(db, id, 'copy', actor, { ...out, body_sha256: contract.body_sha256 });
  await alertOps(done ? '契約が完了しました' : '契約書に同意がありました', [`${contract.title}（${contract.contract_no}）`, `改ざん検知コード：${contract.body_sha256}`], `/admin/contracts/${id}`);
  return out;
}

export function jst(v: string | null | undefined): string {
  return v ? new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', dateStyle: 'medium', timeStyle: 'medium' }).format(new Date(v)) : '—';
}

// ── 送付 ──
export async function sendContract(db: Db, id: string, actor: string): Promise<{ error: string } | { links: { party: string; url: string; mail: string }[] }> {
  const b = await loadContract(id, db);
  if (!b) return { error: '契約書が見つかりません。' };
  const { contract, parties } = b;
  if (contract.status !== 'draft') return { error: 'この契約書は、すでに送付されています。' };
  const problems = fieldProblems(contract.type, contract.fields);
  if (problems.length) return { error: problems.join('／') };
  if (contract.template_version !== TEMPLATES[contract.type].version) return { error: '契約書のひな形が新しくなっています。内容を開いて保存し直してください。' };
  if (!contract.is_test && !(await templateApproved(contract.type, db))) return { error: 'この種類の文面は、まだ「実際の契約に使う」になっていません。契約書の一覧で文面を確認してください。' };
  if (!b.verify.ok) return { error: '契約書の内容が、作ったときと食い違っています。新しく作り直してください。' };
  const at = new Date().toISOString();
  const { data, error } = await db.from('e_contracts').update({ status: 'sent', sent_at: at }).eq('id', id).eq('status', 'draft').eq('body_sha256', contract.body_sha256).select('id');
  if (error || !data?.length) return { error: '送付できませんでした。もう一度お試しください。' };
  await addEvent(db, id, 'sent', actor, { body_sha256: contract.body_sha256, sent_at: at });
  const links: { party: string; url: string; mail: string }[] = [];
  for (const x of parties) {
    const r = await issueLink(db, contract, x, actor);
    if ('url' in r) links.push({ party: x.name, url: r.url, mail: r.mail });
  }
  return { links };
}

// ── 本人確認 ──
/** 会員の審査結果から、相手方の本人確認の状態を調べる。 */
export async function identityStatus(db: Db, contract: Contract, party: Party): Promise<'verified' | 'pending' | 'unverified'> {
  if (party.identity_ok_at) return 'verified';
  if (!party.user_id) return 'unverified';
  if (party.role === 'seller' && contract.escrow_id) {
    const { data: tx } = await db.from('escrow_transactions').select('listing_id').eq('id', contract.escrow_id).maybeSingle();
    const l = (tx as { listing_id?: string } | null)?.listing_id;
    if (l) { const s = await sellerVerified(db, party.user_id, l); if (s.ok) return 'verified'; }
  }
  const s = await kycStatusOf(db, party.user_id);
  return s === 'verified' ? 'verified' : s === 'pending' ? 'pending' : 'unverified';
}
export const IDENTITY_LABEL = { verified: '本人確認済み', pending: '本人確認の審査中', unverified: '本人確認がまだです' } as const;

/** 会員の審査が済んでいたら、契約にも「本人確認済み」を記録する。 */
async function syncIdentity(db: Db, b: Bundle): Promise<void> {
  for (const x of b.parties) {
    if (x.identity_ok_at || (await identityStatus(db, b.contract, x)) !== 'verified') continue;
    const at = new Date().toISOString();
    const { data } = await db.from('e_contract_parties').update({ identity_ok_at: at, identity_method: '会員の本人確認（運営が書類を審査）' }).eq('id', x.id).is('identity_ok_at', null).select('id');
    if (data?.length) { x.identity_ok_at = at; await addEvent(db, b.contract.id, 'identity', '自動', { party_id: x.id, method: '会員の本人確認（運営が書類を審査）' }); }
  }
}

/**
 * 同意と本人確認のそろい具合から、契約の状態を進める。何度呼んでも同じ結果になる。
 * 個人間売買は、両者の同意と本人確認がそろえば自動で完了。BUYMO が当事者の契約は、本部の承諾で完了する。
 */
export async function refreshContract(id: string, db: Db = createServiceClient(), accept?: { actor: string }): Promise<{ status: ContractStatus; error?: string; copies?: { sent: number; off: number; failed: number } | null } | null> {
  const b = await loadContract(id, db);
  if (!b) return null;
  let { status } = b.contract;
  if (status !== 'sent' && status !== 'agreed') return { status };
  await syncIdentity(db, b);
  if (status === 'sent') {
    // 同意は保存できたのに記録が欠けたとき（通信切れなど）は、ここで補う
    for (const c of b.consents) if (!b.events.some((e) => e.type === 'agreed' && e.detail.party_id === c.party_id)) await addEvent(db, id, 'agreed', c.typed_name, consentDetail(c));
    if (!b.parties.every((x) => b.consents.some((c) => c.party_id === x.id))) return { status };
    const { data } = await db.from('e_contracts').update({ status: 'agreed', agreed_at: new Date().toISOString() }).eq('id', id).eq('status', 'sent').select('id');
    if (data?.length) await addEvent(db, id, 'all_agreed', '自動', { body_sha256: b.contract.body_sha256 });
    status = 'agreed';
  }
  if (TEMPLATES[b.contract.type].operatorIsParty && !accept) return { status };
  if (b.parties.some((x) => !x.identity_ok_at)) return { status, error: '本人確認が済んでいない相手がいるため、完了にできません。' };
  const fresh = await loadContract(id, db);
  if (!fresh?.verify.ok) return { status, error: '契約書か記録に食い違いがあるため、完了にできません。本部で確認してください。' };
  const { data, error } = await db.from('e_contracts').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', id).eq('status', 'agreed').select('id');
  if (error || !data?.length) return { status, error: error ? '完了にできませんでした。もう一度お試しください。' : undefined };
  await addEvent(db, id, 'completed', accept?.actor ?? '自動', { body_sha256: b.contract.body_sha256 });
  for (const x of b.parties) if (x.user_id) await createNotification(x.user_id, 'system', '契約が完了しました', b.contract.title, `/contracts/${id}`).catch(() => {});
  const copies = await sendCopies(db, id, '自動').catch((e) => { console.error('[contracts] 控えの送付に失敗:', e instanceof Error ? e.message : e); return null; });
  return { status: 'completed', copies };
}

export function consentDetail(c: Pick<Consent, 'party_id' | 'typed_name' | 'body_sha256' | 'checks' | 'identity_status' | 'via' | 'ip' | 'user_agent' | 'agreed_at'>): Record<string, unknown> {
  return { party_id: c.party_id, typed_name: c.typed_name, body_sha256: c.body_sha256, checks: c.checks, identity_status: c.identity_status, via: c.via, ip: c.ip, user_agent: c.user_agent, agreed_at: new Date(c.agreed_at).toISOString() };
}

export async function cancelContract(db: Db, id: string, reason: string, actor: string): Promise<string | null> {
  const b = await loadContract(id, db);
  if (!b || b.contract.status === 'cancelled') return 'この契約書は取り消せません。';
  const { data, error } = await db.from('e_contracts').update({ status: 'cancelled', cancelled_at: new Date().toISOString(), cancel_reason: reason }).eq('id', id).eq('status', b.contract.status).select('id');
  if (error || !data?.length) return '取り消せませんでした。画面を開き直してください。';
  await addEvent(db, id, 'cancelled', actor, { reason, from: b.contract.status });
  if (b.contract.status !== 'draft') for (const x of b.parties) if (x.user_id) await createNotification(x.user_id, 'system', '契約書が取り消されました', `${b.contract.title}（理由：${reason}）`, `/contracts/${id}`).catch(() => {});
  return null;
}

// ── 閲覧できる人の確認 ──
export const tokenCookie = (id: string) => `ec_${id.replace(/-/g, '')}`;
export type Viewer = { party: Party; via: 'login' | 'link'; userId: string | null };

/** ログイン中の本人（会員番号か、確認済みの同じメール）か、メールのリンクから来た人だけに見せる。 */
export async function loadForViewer(id: string, db: Db = createServiceClient()): Promise<{ bundle: Bundle; viewer: Viewer } | null> {
  const bundle = await loadContract(id, db);
  if (!bundle || bundle.contract.status === 'draft') return null;
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (user) {
    const mail = user.email_confirmed_at ? user.email?.toLowerCase() : null;
    const mine = bundle.parties.find((x) => x.user_id === user.id) ?? (mail ? bundle.parties.find((x) => !x.user_id && x.email === mail) : undefined);
    if (mine) {
      if (!mine.user_id) { const { error } = await db.from('e_contract_parties').update({ user_id: user.id }).eq('id', mine.id).is('user_id', null); if (!error) mine.user_id = user.id; }
      return { bundle, viewer: { party: mine, via: 'login', userId: user.id } };
    }
  }
  const token = (await cookies()).get(tokenCookie(id))?.value;
  const hash = token ? sha256(token) : null;
  const linked = hash ? bundle.parties.find((x) => x.token_sha256 === hash) : undefined;
  return linked ? { bundle, viewer: { party: linked, via: 'link', userId: null } } : null;
}

export async function contractsOfUser(user: { id: string; email?: string | null; email_confirmed_at?: string | null }, db: Db = createServiceClient()): Promise<(Contract & { role: PartyRole; agreed: boolean })[]> {
  const q1 = await db.from('e_contract_parties').select('id, role, contract_id').eq('user_id', user.id);
  const q2 = user.email && user.email_confirmed_at ? await db.from('e_contract_parties').select('id, role, contract_id').eq('email', user.email.toLowerCase()).is('user_id', null) : { data: [] };
  const rows = [...(q1.data ?? []), ...(q2.data ?? [])] as { id: string; role: PartyRole; contract_id: string }[];
  if (!rows.length) return [];
  const [{ data: cs }, { data: ag }] = await Promise.all([
    db.from('e_contracts').select('*').in('id', rows.map((r) => r.contract_id)).neq('status', 'draft').order('created_at', { ascending: false }),
    db.from('e_contract_consents').select('party_id').in('party_id', rows.map((r) => r.id)),
  ]);
  const done = new Set(((ag ?? []) as { party_id: string }[]).map((a) => a.party_id));
  return ((cs ?? []) as Contract[]).map((c) => { const r = rows.find((x) => x.contract_id === c.id)!; return { ...c, role: r.role, agreed: done.has(r.id) }; });
}

// ── 個人間売買（エスクロー）とのつなぎ ──
export type EscrowGate = { active: false } | { active: true; contract: Pick<Contract, 'id' | 'status' | 'contract_no'> | null; stale: boolean; ok: boolean; message: string | null };

/**
 * 個人間売買の契約書が使える状態か、支払いに進んでよいか。
 * 表がまだ無い・文面が未確認・加盟店の車のときは active:false（これまでの流れのまま）。
 */
export async function escrowContractGate(escrowId: string, db: Db = createServiceClient()): Promise<EscrowGate> {
  const { data, error } = await db.from('e_contracts').select('id, status, contract_no, fields').eq('escrow_id', escrowId).neq('status', 'cancelled').maybeSingle();
  if (error) {
    // 表が無い（データベースの更新前）ときだけ素通しする。それ以外の失敗では支払いを止める。
    if (error.code === '42P01' || error.code === 'PGRST205') return { active: false };
    return { active: true, contract: null, stale: false, ok: false, message: '契約書の状態を確認できませんでした。時間をおいてお試しください。' };
  }
  const { data: tx } = await db.from('escrow_transactions').select('amount, escrow_fee, seller_fee, title_fee, options_total, listings(dealer_id)').eq('id', escrowId).maybeSingle();
  const c = data as (Pick<Contract, 'id' | 'status' | 'contract_no' | 'fields'>) | null;
  if (!c) {
    const dealer = (tx as unknown as { listings?: { dealer_id?: string | null } } | null)?.listings?.dealer_id;
    if (dealer || !(await templateApproved('c2c_escrow', db))) return { active: false };
    return { active: true, contract: null, stale: false, ok: false, message: 'お支払いの前に、売買契約書を作成し、売主・買主の両方が同意してください。' };
  }
  const stale = !tx || !sameNumbers(c.fields, escrowNumbers(tx as Record<string, unknown>));
  let status = c.status;
  if (!stale && status === 'agreed') status = (await refreshContract(c.id, db))?.status ?? status;
  const ok = !stale && status === 'completed';
  const message = ok ? null
    : stale ? '契約書を作ったあとに金額が変わりました。契約書を作り直してください。'
      : status === 'agreed' ? '両者の同意が済みました。本人確認が終わると、契約が完了してお支払いに進めます。'
        : '売買契約書に、売主・買主の両方が同意すると、お支払いに進めます。';
  return { active: true, contract: { id: c.id, status, contract_no: c.contract_no }, stale, ok, message };
}

/** 取引（エスクロー）の内容から売買契約書を作って、両者へ送る。金額が変わっていれば前の契約書を取り消して作り直す。 */
export async function createEscrowContract(escrowId: string, actor: string, createdBy: string, db: Db = createServiceClient()): Promise<{ id: string } | { error: string }> {
  const gate = await escrowContractGate(escrowId, db);
  if (!gate.active) return { error: 'この取引では、契約書は必要ありません。' };
  if (gate.contract && !gate.stale) return { id: gate.contract.id };
  const { data } = await db.from('escrow_transactions').select('*, listings(*)').eq('id', escrowId).maybeSingle();
  const tx = data as (Record<string, unknown> & { buyer_id: string; seller_id: string; status: string; transfer_reported_at: string | null; installment_1_paid: boolean | null; options: { label?: string; amount?: number }[] | null; listings: Record<string, unknown> | null }) | null;
  if (!tx) return { error: '取引が見つかりません。' };
  if (tx.status !== 'initiated' || tx.transfer_reported_at || tx.installment_1_paid) return { error: 'お支払いの手続きが始まっているため、契約書は作り直せません。' };
  const l = tx.listings ?? {};
  const people = await Promise.all((['seller', 'buyer'] as const).map(async (role) => {
    const uid = role === 'seller' ? tx.seller_id : tx.buyer_id;
    const [{ data: prof }, { data: u }] = await Promise.all([db.from('profiles').select('display_name').eq('id', uid).maybeSingle(), db.auth.admin.getUserById(uid)]);
    const mail = u?.user?.email ?? null;
    return { role, userId: uid, name: ((prof as { display_name?: string | null } | null)?.display_name || (role === 'seller' ? '売主' : '買主')), email: mail && !lineUserIdFromEmail(mail) ? mail : null };
  }));
  const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));
  const fields = cleanFields('c2c_escrow', {
    seller_name: people[0].name, buyer_name: people[1].name,
    car_name: [l.maker, l.model].map(text).filter(Boolean).join(' ') || text(l.title), car_vin: text(l.vin),
    car_year: l.year ? `${l.year}年` : '', car_mileage: l.mileage_km === null || l.mileage_km === undefined ? '' : `${Number(l.mileage_km).toLocaleString('ja-JP')}km`,
    repair: l.repair_history === true ? 'あり' : l.repair_history === false ? 'なし' : '',
    listing_url: `${SITE()}/listings/${text(l.id)}`, listing_text: [text(l.title), text(l.description), text(l.sale_terms)].filter(Boolean).join('\n'),
    options: (tx.options ?? []).map((o) => `・${o.label ?? 'オプション'}：${yen(o.amount)}`).join('\n'), escrow_no: escrowId, ...escrowNumbers(tx),
  });
  if (gate.contract) { const e = await cancelContract(db, gate.contract.id, '取引の金額が変わったため作り直し', actor); if (e) return { error: e }; }
  const r = await createContract(db, { type: 'c2c_escrow', fields, parties: people, isTest: false, escrowId, createdBy, actor });
  if ('error' in r) return r;
  const s = await sendContract(db, r.id, actor);
  if ('error' in s) { await cancelContract(db, r.id, '送付できなかったため', actor); return s; }
  return r;
}

/** 取引がキャンセルされたら、契約書も取り消す（表が無いときは何もしない）。 */
export async function cancelEscrowContract(escrowId: string, actor: string, db: Db = createServiceClient()): Promise<void> {
  const { data } = await db.from('e_contracts').select('id').eq('escrow_id', escrowId).neq('status', 'cancelled').maybeSingle();
  if (data) await cancelContract(db, (data as { id: string }).id, '取引がキャンセルされたため', actor);
}

// ── 同意 ──
export async function recordConsent(db: Db, bundle: Bundle, viewer: Viewer, p: { typedName: string; checks: string[]; bodySha256: string; ip: string | null; userAgent: string | null }): Promise<string | null> {
  const { contract } = bundle;
  if (contract.status !== 'sent') return 'この契約書には、いま同意できません。画面を開き直してください。';
  if (bundle.consents.some((c) => c.party_id === viewer.party.id)) return null;
  const name = p.typedName.normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 60) return 'お名前（氏名）を入力してください。';
  if (p.bodySha256 !== contract.body_sha256 || !bundle.verify.ok) return '契約書の内容を確認できませんでした。画面を開き直してください。';
  const need = TEMPLATES[contract.type].checks(contract.fields);
  if (need.length !== p.checks.length || need.some((x, i) => x !== p.checks[i])) return '大事な点の確認に、すべてチェックを入れてください。';
  const row = {
    contract_id: contract.id, party_id: viewer.party.id, user_id: viewer.userId, typed_name: name, checks: need, body_sha256: contract.body_sha256,
    template_version: contract.template_version, identity_status: await identityStatus(db, contract, viewer.party), via: viewer.via, ip: p.ip, user_agent: p.userAgent, agreed_at: new Date().toISOString(),
  };
  const { error } = await db.from('e_contract_consents').insert(row);
  if (error && error.code !== '23505') { console.error('[contracts] 同意を保存できません:', error.message); return '同意を保存できませんでした。もう一度お試しください。'; }
  if (error) return null;
  await addEvent(db, contract.id, 'agreed', name, consentDetail(row));
  return null;
}
