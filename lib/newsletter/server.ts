// メールマガジンの運営側処理（サーバー専用）。
// 購読者は profiles.accept_newsletter = true の会員。メールアドレスは auth から取る。
// 送信は既存の Resend 経由（lib/email）。実送信は管理画面の操作でのみ起きる。
import { createServiceClient } from '@/lib/supabase/service';
import { isEmailConfigured, opsEmail, sendEmail } from '@/lib/email';
import { loadDbColumns } from '@/lib/columns-db';
import {
  isNewsletterToken,
  renderNewsletterHtml,
  unsubscribeUrl,
  validateNewsletter,
  weeklyDraftBody,
  weeklyDraftSubject,
  type NewsletterCategory,
} from './core';

export type Subscriber = {
  userId: string;
  displayName: string | null;
  email: string | null;
  token: string;
};

export type Campaign = {
  id: string;
  subject: string;
  body_text: string;
  category: string;
  status: string;
  recipient_count: number;
  sent_count: number;
  failed_count: number;
  test_sent_at: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
};

export function newsletterSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://buymo.me').replace(/\/$/, '');
}

type ProfileRow = { id: string; display_name: string | null; newsletter_token: string };

/** 購読希望の会員一覧（メールアドレス付き）。テーブル未適用なら空を返す。 */
export async function listSubscribers(): Promise<Subscriber[]> {
  try {
    const svc = createServiceClient();
    const { data, error } = await svc
      .from('profiles')
      .select('id, display_name, newsletter_token')
      .eq('accept_newsletter', true)
      .order('created_at', { ascending: true })
      .limit(5000);
    if (error || !data) return [];
    const profiles = data as ProfileRow[];
    if (profiles.length === 0) return [];

    // auth のメールアドレスを引く（ページング）
    const wanted = new Set(profiles.map((p) => p.id));
    const emails = new Map<string, string>();
    for (let page = 1; page <= 20 && emails.size < wanted.size; page++) {
      const { data: pageData, error: authError } = await svc.auth.admin.listUsers({ page, perPage: 1000 });
      if (authError || !pageData || pageData.users.length === 0) break;
      for (const u of pageData.users) {
        if (wanted.has(u.id) && u.email) emails.set(u.id, u.email);
      }
      if (pageData.users.length < 1000) break;
    }
    return profiles.map((p) => ({
      userId: p.id,
      displayName: p.display_name,
      email: emails.get(p.id) ?? null,
      token: p.newsletter_token,
    }));
  } catch {
    return [];
  }
}

export async function listCampaigns(limit = 30): Promise<Campaign[]> {
  try {
    const svc = createServiceClient();
    const { data, error } = await svc
      .from('newsletter_campaigns')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data as Campaign[];
  } catch {
    return [];
  }
}

export async function getCampaign(id: string): Promise<Campaign | null> {
  try {
    const svc = createServiceClient();
    const { data, error } = await svc.from('newsletter_campaigns').select('*').eq('id', id).maybeSingle();
    if (error || !data) return null;
    return data as Campaign;
  } catch {
    return null;
  }
}

/** 下書きを新規作成（週刊テンプレートは新着車両・コラムを実データで差し込む）。 */
export async function createDraft(params: {
  category: NewsletterCategory;
  subject: string;
  body: string;
  createdBy: string;
}): Promise<{ id: string } | { error: string }> {
  let subject = params.subject.trim();
  let body = params.body;
  if (!subject && !body.trim()) {
    const site = newsletterSiteUrl();
    subject = weeklyDraftSubject(new Date());
    body = weeklyDraftBody({
      siteUrl: site,
      listings: await recentListings(site),
      columns: (await loadDbColumns(3)).map((c) => ({ title: c.title, url: `${site}/column/${c.slug}` })),
    });
  }
  const invalid = validateNewsletter(subject, body);
  if (invalid) return { error: invalid };
  try {
    const svc = createServiceClient();
    const { data, error } = await svc
      .from('newsletter_campaigns')
      .insert({ subject, body_text: body, category: params.category, created_by: params.createdBy })
      .select('id')
      .single();
    if (error || !data) return { error: '下書きを保存できませんでした（データベースの更新が未適用の可能性があります）' };
    return { id: (data as { id: string }).id };
  } catch {
    return { error: '下書きを保存できませんでした' };
  }
}

async function recentListings(site: string) {
  try {
    const svc = createServiceClient();
    const { data, error } = await svc
      .from('listings')
      .select('id, title, maker, model, year, price')
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(5);
    if (error || !data) return [];
    return (data as { id: string; title: string | null; maker: string | null; model: string | null; year: number | null; price: number | null }[]).map((l) => ({
      title: l.title || [l.maker, l.model].filter(Boolean).join(' ') || '車両',
      detail: [l.year ? `${l.year}年式` : null, l.price ? `${Math.round(l.price / 10000)}万円` : null].filter(Boolean).join('・') || undefined,
      url: `${site}/listings/${l.id}`,
    }));
  } catch {
    return [];
  }
}

/** 下書きの編集（送信済みは編集できない）。 */
export async function updateDraft(params: {
  id: string;
  category: NewsletterCategory;
  subject: string;
  body: string;
}): Promise<{ ok: true } | { error: string }> {
  const invalid = validateNewsletter(params.subject, params.body);
  if (invalid) return { error: invalid };
  try {
    const svc = createServiceClient();
    const { data, error } = await svc
      .from('newsletter_campaigns')
      .update({
        subject: params.subject.trim(),
        body_text: params.body,
        category: params.category,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.id)
      .eq('status', 'draft')
      .select('id');
    if (error) return { error: '保存できませんでした' };
    if (!data || data.length === 0) return { error: '送信済みのため編集できません' };
    return { ok: true };
  } catch {
    return { error: '保存できませんでした' };
  }
}

export async function deleteDraft(id: string): Promise<boolean> {
  try {
    const svc = createServiceClient();
    const { data, error } = await svc
      .from('newsletter_campaigns')
      .delete()
      .eq('id', id)
      .eq('status', 'draft')
      .select('id');
    return !error && !!data && data.length > 0;
  } catch {
    return false;
  }
}

function mailFor(campaign: Campaign, token: string) {
  const site = newsletterSiteUrl();
  const stop = unsubscribeUrl(site, token);
  return {
    html: renderNewsletterHtml({ subject: campaign.subject, body: campaign.body_text, siteUrl: site, unsubscribeUrl: stop }),
    headers: {
      // メールアプリの停止ボタンはワンクリックPOST先を指す（本文のリンクは確認ページ）
      'List-Unsubscribe': `<${site}/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
}

/** テスト送信：運営の通知先（OPS_EMAIL）だけに送る。購読者には送らない。 */
export async function sendTestMail(campaignId: string): Promise<{ ok: true; to: string } | { error: string }> {
  const campaign = await getCampaign(campaignId);
  if (!campaign) return { error: '号が見つかりません' };
  const to = opsEmail();
  if (!to) return { error: '運営の通知先メール（OPS_EMAIL）が未設定です' };
  if (!isEmailConfigured()) return { error: 'メール送信が未設定です（RESEND_API_KEY / EMAIL_FROM）' };
  const { html, headers } = mailFor(campaign, '00000000-0000-4000-8000-000000000000');
  const r = await sendEmail({
    to,
    subject: `【テスト】${campaign.subject}`,
    html,
    headers,
    idempotencyKey: `newsletter-test-${campaign.id}-${Date.now()}`,
  });
  if (!r.ok) return { error: r.skipped ? 'メール送信が未設定です' : `送れませんでした（${r.error ?? '不明'}）` };
  try {
    const svc = createServiceClient();
    await svc.from('newsletter_campaigns').update({ test_sent_at: new Date().toISOString() }).eq('id', campaign.id);
  } catch {
    // 記録だけ失敗しても送信は済んでいる
  }
  return { ok: true, to };
}

/**
 * 本送信：購読者全員へ1人ずつ送る（二重送信防止のため draft → sending を先に確保）。
 * 途中で止まっても deliveries に結果が残る。同じ号は再送できない。
 */
export async function sendCampaign(campaignId: string): Promise<
  { ok: true; sent: number; failed: number; skipped: number } | { error: string }
> {
  if (!isEmailConfigured()) return { error: 'メール送信が未設定です（RESEND_API_KEY / EMAIL_FROM）' };
  const svc = createServiceClient();

  // 先に状態を確保する（同時に押されても1回だけ）
  const { data: claimed, error: claimError } = await svc
    .from('newsletter_campaigns')
    .update({ status: 'sending', updated_at: new Date().toISOString() })
    .eq('id', campaignId)
    .eq('status', 'draft')
    .select('*');
  if (claimError || !claimed || claimed.length === 0) {
    return { error: 'この号は送信できません（送信済みか、見つかりません）' };
  }
  const campaign = claimed[0] as Campaign;

  const subscribers = await listSubscribers();
  const targets = subscribers.filter((s) => s.email);
  const skipped = subscribers.length - targets.length;

  await svc.from('newsletter_campaigns').update({ recipient_count: targets.length }).eq('id', campaign.id);
  if (targets.length > 0) {
    await svc.from('newsletter_deliveries').insert(
      targets.map((s) => ({ campaign_id: campaign.id, user_id: s.userId, email: s.email as string })),
    );
  }

  let sent = 0;
  let failed = 0;
  for (const s of targets) {
    const { html, headers } = mailFor(campaign, s.token);
    const r = await sendEmail({
      to: s.email as string,
      subject: campaign.subject,
      html,
      headers,
      idempotencyKey: `newsletter-${campaign.id}-${s.userId}`,
    });
    if (r.ok) sent++;
    else failed++;
    await svc
      .from('newsletter_deliveries')
      .update({
        status: r.ok ? 'sent' : 'failed',
        error: r.ok ? null : (r.error ?? '送信失敗'),
        sent_at: r.ok ? new Date().toISOString() : null,
      })
      .eq('campaign_id', campaign.id)
      .eq('user_id', s.userId);
  }

  const status = failed === 0 ? 'sent' : sent === 0 ? 'failed' : 'partial';
  await svc
    .from('newsletter_campaigns')
    .update({
      status,
      sent_count: sent,
      failed_count: failed,
      sent_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', campaign.id);
  return { ok: true, sent, failed, skipped };
}

/** 配信停止（メール内リンク／ワンクリック）。購読希望を切り、停止時刻を残す。 */
export async function unsubscribeByToken(token: string | null | undefined): Promise<boolean> {
  if (!isNewsletterToken(token)) return false;
  try {
    const svc = createServiceClient();
    const { data, error } = await svc
      .from('profiles')
      .update({ accept_newsletter: false, newsletter_unsubscribed_at: new Date().toISOString() })
      .eq('newsletter_token', token)
      .select('id');
    return !error && !!data && data.length > 0;
  } catch {
    return false;
  }
}
