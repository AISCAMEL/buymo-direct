'use server';

import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { sendEmail, emailLayout, opsEmail } from '@/lib/email';
import { BLOCK_KIND_LABEL, findBlock } from '@/lib/leads/blocks';
import { createNotification } from '@/lib/notifications';
import { createAttemptLimiter } from '@/lib/attempt-limit';

// 申込の動線は2つに分かれている（混ぜない）。
// - 掲載店（Direct側）: source=for-shops / wish=dealer_listing
// - FC加盟店（LP側）:   source=fc, fc-seminar, fc-lp / wish=dealer_franchise
//   fc-lp はバイモFC LP（/lp/fc）の資料請求・個別相談フォーム（app/lp/fc/apply/route.ts から送る）。
const DEALER_SOURCES = new Set(['for-shops', 'fc', 'fc-seminar', 'fc-lp', 'recruit', 'seminar']);
const FRANCHISE_SOURCES = new Set(['fc', 'fc-seminar', 'fc-lp']);
/** /lp/fc の資料請求・個別相談。会社名・エリアは任意、電話は必須。案内文は「資料をお送りする」前提。 */
const FC_LP_SOURCE = 'fc-lp';
const byIp = createAttemptLimiter({ max: 15, windowMs: 15 * 60_000 });

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function trackLabel(source: string, wish: string): string {
  if (FRANCHISE_SOURCES.has(source) || wish === 'dealer_franchise') return 'FC加盟店';
  if (DEALER_SOURCES.has(source) || wish === 'dealer_listing') return '掲載店';
  return '加盟・プロ希望';
}

/** 申込直後の自動返信（申込者宛て）と運営通知。失敗しても申込自体は成功扱いにする。 */
async function notifyLead(params: {
  name: string;
  email: string;
  phone: string | null;
  company: string;
  storeName: string;
  area: string;
  rawMessage: string;
  source: string;
  wish: string;
  userId: string | null;
  isDuplicate: boolean;
}): Promise<void> {
  const label = trackLabel(params.source, params.wish);
  const isDealer = label === '掲載店' || label === 'FC加盟店';
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://buymo.me').replace(/\/$/, '');
  const isFcLp = params.source === FC_LP_SOURCE;
  const pagePath = isFcLp ? '/lp/fc' : label === 'FC加盟店' ? '/fc' : label === '掲載店' ? '/for-shops' : '/recruit';
  const replyTitle = isFcLp ? 'FC加盟店の資料請求・個別相談を受け付けました' : `${label}のお申し込みを受け付けました`;

  // 1) 申込者への自動返信
  const replyBody =
    `<p style="margin:0 0 12px;line-height:1.7">${esc(params.name)} 様</p>` +
    (isFcLp
      ? `<p style="margin:0 0 12px;line-height:1.7">バイモFC（車買取フランチャイズ）の資料請求・個別相談のお申し込みを受け付けました。ありがとうございます。</p>` +
        `<p style="margin:0 0 12px;line-height:1.7">担当より通常1〜3営業日でご連絡し、資料のお送りや個別相談の日程をご案内します。お申し込みは、加盟の申し込みではありません。</p>`
      : `<p style="margin:0 0 12px;line-height:1.7">BUYMO ${label}のお申し込みを受け付けました。ありがとうございます。</p>`) +
    (isFcLp
      ? ''
      : isDealer
      ? `<p style="margin:0 0 12px;line-height:1.7">担当より通常1〜3営業日でご連絡し、資料をお送りします。あわせて、オンライン相談の日程と、審査に必要な書類をご案内します。${label === 'FC加盟店' ? '加盟時の費用は合計110万円（税込）、月額は55,000円（税別）です。内訳は下の案内ページでご確認いただけます。' : '料金表などの金額の詳細は、審査が通ったあとにご案内します。'}</p>`
        : `<p style="margin:0 0 12px;line-height:1.7">担当より通常1〜3営業日でご連絡します。</p>`) +
    `<p style="margin:0 0 12px;line-height:1.7">お急ぎの場合は、電話（050-1721-5674・24時間受付）でもご相談いただけます。</p>` +
    `<p style="margin:20px 0"><a href="${site}${pagePath}" style="display:inline-block;background:#0F766E;color:#fff;padding:12px 20px;border-radius:8px;font-weight:bold;text-decoration:none">${isFcLp ? 'バイモFCの案内を見る' : `${label}の案内を見る`}</a></p>` +
    `<p style="margin:16px 0 0;font-size:12px;color:#94a3b8">このメールに心当たりがない場合は破棄してください。</p>`;
  const reply = await sendEmail({
    to: params.email,
    subject: `【BUYMO】${replyTitle}`,
    html: emailLayout(replyTitle, replyBody),
  });
  if (!reply.ok) console.error('[join] autoreply failed', { source: params.source, skipped: reply.skipped, error: reply.error });

  if (params.isDuplicate) return; // 連投時は自動返信の再送のみ（運営通知・新規リードは作らない）

  // 2) 運営への通知
  const ops = opsEmail();
  if (ops) {
    const rows = [
      ['区分', label],
      ['申込元', params.source],
      ['お名前', params.name],
      ['メール', params.email],
      ['電話', params.phone ?? ''],
      ['会社名・屋号', params.company],
      ['店舗名', params.storeName],
      ['エリア', params.area],
      ['ご質問・ご要望', params.rawMessage],
    ]
      .filter(([, v]) => v)
      .map(([k, v]) => `<tr><th style="text-align:left;padding:6px 12px 6px 0;color:#64748b;white-space:nowrap">${esc(k)}</th><td style="padding:6px 0">${esc(v)}</td></tr>`)
      .join('');
    const opsBody =
      (isFcLp
        ? `<p style="margin:0 0 12px;line-height:1.7">バイモFC LP（/lp/fc）から資料請求・個別相談の申込が入りました。管理画面で確認し、資料のお送り・相談日程のご案内へ進めてください。</p>`
        : `<p style="margin:0 0 12px;line-height:1.7">BUYMO ${label}の申込が入りました。管理画面で確認し、資料の送付へ進めてください（①新規受付 → ②資料送付）。</p>`) +
      `<table style="border-collapse:collapse;font-size:14px">${rows}</table>` +
      `<p style="margin:20px 0"><a href="${site}/admin/leads" style="display:inline-block;background:#0F766E;color:#fff;padding:12px 20px;border-radius:8px;font-weight:bold;text-decoration:none">管理画面でリードを見る</a></p>` +
      (reply.ok ? '' : `<p style="color:#b91c1c;font-size:13px">※ 申込者への自動返信メールが送信できませんでした（${esc(reply.skipped ? 'メール未設定' : (reply.error ?? '送信失敗'))}）。手動でご連絡ください。</p>`);
    const sent = await sendEmail({
      to: ops,
      subject: `【BUYMO】${label}の申込が入りました（${params.company || params.name}）`,
      html: emailLayout(`${label}の申込通知`, opsBody),
    });
    if (!sent.ok) console.error('[join] ops notify failed', { source: params.source, skipped: sent.skipped, error: sent.error });
  } else {
    console.error('[join] OPS_EMAIL 未設定のため運営通知を送れません', { source: params.source });
  }

  // 3) ログイン済み申込者のマイページ通知（LINEは自動返信と重なるため送らない）
  if (params.userId) {
    try {
      await createNotification(
        params.userId,
        'system',
        replyTitle,
        isFcLp
          ? '担当より通常1〜3営業日でご連絡し、資料のお送りや個別相談の日程をご案内します。'
          : '担当より通常1〜3営業日でご連絡し、資料をお送りします。オンライン相談の日程もご案内します。',
        pagePath,
        { line: false },
      );
    } catch (e) {
      console.error('[join] mypage notification failed', e);
    }
  }
}

/** 加盟店・プロ希望フォームの送信（未ログインでも可・service roleで保存）。 */
export async function submitLead(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  if (byIp.blocked(ip)) return { ok: false, error: '送信の回数が多いため、しばらくおいてからお試しください。' };
  byIp.fail(ip);
  const name = String(formData.get('name') || '').trim();
  const email = String(formData.get('email') || '').trim();
  const phone = String(formData.get('phone') || '').trim() || null;
  const wish = String(formData.get('business_type_wish') || 'undecided');
  const source = String(formData.get('source') || 'join') || 'join';
  const company = String(formData.get('company') || '').trim();
  const storeName = String(formData.get('store_name') || '').trim();
  const area = String(formData.get('area') || '').trim();
  const rawMessage = String(formData.get('message') || '').trim();
  // 掲載店・加盟店申込の会社名/店舗名/エリアは、専用列が無いため message 先頭に構造化して保存する
  const dealerInfo = [
    `申込区分: ${trackLabel(source, wish)}`,
    company ? `会社名・屋号: ${company}` : '',
    storeName ? `店舗名: ${storeName}` : '',
    area ? `エリア: ${area}` : '',
  ].filter(Boolean).join('\n');
  const message = [dealerInfo, rawMessage].filter(Boolean).join('\n---\n') || null;

  if (!name || !email) return { ok: false, error: 'お名前とメールアドレスをご入力ください。' };
  if (source === FC_LP_SOURCE) {
    if (!phone) return { ok: false, error: '電話番号をご入力ください。' };
  } else if (FRANCHISE_SOURCES.has(source)) {
    // 未経験の方も対象なので、会社名・屋号は任意（掲載店の申込は必須のまま）
    if (!area) return { ok: false, error: 'エリアをご入力ください。' };
  } else if (DEALER_SOURCES.has(source) && (!company || !area)) {
    return { ok: false, error: '会社名・屋号とエリアをご入力ください。' };
  }
  if (!String(formData.get('privacy_consent') || '').trim()) {
    return { ok: false, error: 'プライバシーポリシーへの同意が必要です。' };
  }

  // ハニーポット（ボット対策）：人間には見えない項目が埋まっていたら無視（成功扱い）
  if (String(formData.get('website') || '').trim() || String(formData.get('website2') || '').trim()) return { ok: true };
  const { contactValidationErrors } = await import('@/lib/contact-validation.server');
  const contactErrors = await contactValidationErrors({ phone, email, requireOne: true });
  if (contactErrors.length) return { ok: false, error: contactErrors[0] };

  let userId: string | null = null;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  } catch { /* 未ログインでも可 */ }

  const notifyParams = { name, email, phone, company, storeName, area, rawMessage, source, wish, userId };

  // ブロック中の相手（業者の営業など・/admin/inquiries/blocks）：申込は記録するが「見送り」にして、
  // 自動返信・運営通知・マイページ通知・ステップメールは送らない。確認に失敗したら null（ふだんどおり）。
  const block = await findBlock({ email, phone });
  if (block) {
    try {
      const svc = createServiceClient();
      const { data: row, error } = await svc.from('dealer_leads').insert({
        user_id: userId, name, email, phone, business_type_wish: wish, message, source, status: 'closed',
      }).select('id').single();
      if (error) throw new Error(error.message);
      const id = (row as { id: string }).id;
      const now = new Date().toISOString();
      const note = `ブロック中の相手（${BLOCK_KIND_LABEL[block.kind]}）からの申込のため、通知・自動返信を送っていません（${now}）`;
      // 段取りの列が無い環境でも止まらないよう、だめなら止めるだけにする
      const full = await svc.from('dealer_leads').update({ campaign_status: 'stopped', side_state: 'lost', side_prev_stage: 'new', side_at: now, note }).eq('id', id);
      if (full.error) await svc.from('dealer_leads').update({ campaign_status: 'stopped' }).eq('id', id);
    } catch (e) {
      console.error('[join] ブロック中の相手の申込の記録に失敗:', e instanceof Error ? e.message : e);
    }
    console.warn(`[join] ブロック中の相手（${block.kind}）からの申込：通知なしで記録しました（${source}）`);
    return { ok: true };
  }

  try {
    const svc = createServiceClient();
    // 連投スパム抑止：同一メール・同一申込元で直近10分以内の申込があれば新規リードは作らない。
    // ただし自動返信は再送する（「メールが返ってこない」状態を作らない）。
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: recent } = await svc
      .from('dealer_leads')
      .select('id')
      .eq('email', email)
      .eq('source', source)
      .gte('created_at', since)
      .maybeSingle();
    if (recent) {
      await notifyLead({ ...notifyParams, isDuplicate: true });
      return { ok: true };
    }

    const { error } = await svc.from('dealer_leads').insert({
      user_id: userId,
      name,
      email,
      phone,
      business_type_wish: wish,
      message,
      source,
      status: 'new',
      // campaign_status は既定 'active'。ステップメールは日次cron（/api/lead-campaign）が
      // 区分（掲載店/FC/プロ）ごとに送る。担当対応済み（status変更）・見送りでは止まる。
    });
    if (error) return { ok: false, error: error.message };

    // /lp/fc の申込は、既存のFC向けステップメール（/fc 用の文面）を送らない。
    // 列（campaign_status）が無い環境でも申込は成功扱いにするため、失敗は無視する。
    if (source === FC_LP_SOURCE) {
      try {
        await svc
          .from('dealer_leads')
          .update({ campaign_status: 'stopped' })
          .eq('email', email)
          .eq('source', source)
          .gte('created_at', since);
      } catch { /* best effort */ }
    }

    // ログイン済みユーザーが申し込んだら業者トラックへ（買取系を利用可能に）。
    if (userId) {
      const kind = wish === 'sole_proprietor' || wish === 'corporation' ? 'buyback' : 'skill';
      // すでに買取加盟（全開放）の方は、別の申込をしても区分を下げない
      const { data: prof } = await svc.from('profiles').select('business_kind').eq('id', userId).maybeSingle();
      const keep = (prof as { business_kind?: string | null } | null)?.business_kind === 'buyback';
      await svc.from('profiles').update({ account_type: 'business', business_kind: keep ? 'buyback' : kind }).eq('id', userId);
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : '送信に失敗しました' };
  }

  // 自動返信＋運営通知＋マイページ通知（申込保存後に必ず試みる）
  await notifyLead({ ...notifyParams, isDuplicate: false });
  return { ok: true };
}
