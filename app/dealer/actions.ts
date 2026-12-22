'use server';

import { yenOf } from '@/lib/yen';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { requireDealer, generateApiKey } from '@/lib/dealer';
import { createServiceClient } from '@/lib/supabase/service';
import { sendDealerInviteEmail } from '@/lib/email';
import { alertOps } from '@/lib/ops-alert';
import { maskContacts } from '@/lib/moderation';
import { checkPhone } from '@/lib/appraisal-input';
import { PREFECTURES } from '@/lib/constants';

// ─── 加盟店申込 ─────────────────────────────────────────────────────────────

export async function applyDealer(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/dealer/register');

  // 既存チェック
  const { data: existing } = await supabase
    .from('dealers')
    .select('id, status')
    .eq('owner_id', user.id)
    .limit(1)
    .maybeSingle();
  if (existing) redirect('/dealer');

  const name = String(formData.get('name')).trim();
  const company_name = String(formData.get('company_name') || '').trim() || null;
  const prefecture = String(formData.get('prefecture'));
  const address = String(formData.get('address') || '').trim() || null;
  const phone = String(formData.get('phone') || '').trim() || null;
  const website_url = String(formData.get('website_url') || '').trim() || null;
  const description = maskContacts(String(formData.get('description') || '')) || null;

  if (!name || !PREFECTURES.includes(prefecture)) redirect('/dealer/register?error=input');
  if (phone && !checkPhone(phone)) redirect('/dealer/register?error=phone');

  const { data: dealer, error } = await supabase.from('dealers').insert({
    owner_id: user.id,
    name, company_name, prefecture, address, phone, website_url, description,
    status: 'pending',
  }).select('id').single();
  if (error || !dealer) {
    console.error('[dealer/register] 申込の保存に失敗:', error?.message);
    redirect('/dealer/register?error=save');
  }

  // オーナーを dealer_staff にも登録
  await supabase.from('dealer_staff').insert({
    dealer_id: dealer.id,
    user_id: user.id,
    role: 'owner',
  });

  // 加盟店申込で業者トラック（買取加盟＝全開放）へ
  // （区分は本人が直接変えられない項目のため、本人の行だけをサーバー権限で更新する）
  await createServiceClient().from('profiles').update({ account_type: 'business', business_kind: 'buyback' }).eq('id', user.id);

  after(() => alertOps('加盟店の申込が届きました', [`店舗名：${name}`, `都道府県：${prefecture}`], '/admin/dealers'));

  redirect('/dealer?applied=1');
}

// ─── 加盟店プロフィール更新 ───────────────────────────────────────────────────

export async function updateDealerProfile(formData: FormData): Promise<void> {
  const { dealer, supabase } = await requireDealer() as any;
  if (!dealer.isOwner) return;

  const str = (k: string) => String(formData.get(k) || '').trim() || null;
  let gallery: string[] = [];
  try {
    const g = JSON.parse(String(formData.get('gallery') || '[]'));
    if (Array.isArray(g)) gallery = g.filter((u) => typeof u === 'string').slice(0, 12);
  } catch { gallery = []; }

  await (supabase as any)
    .from('dealers')
    .update({
      name: String(formData.get('name')).trim(),
      company_name: str('company_name'),
      prefecture: String(formData.get('prefecture')),
      address: str('address'),
      phone: str('phone'),
      website_url: str('website_url'),
      description: maskContacts(str('description') ?? '') || null,
      // 追加プロフィール項目
      tagline: str('tagline'),
      cover_url: str('cover_url'),
      logo_url: str('logo_url'),
      rep_name: str('rep_name'),
      rep_photo_url: str('rep_photo_url'),
      rep_message: str('rep_message'),
      business_hours: str('business_hours'),
      holidays: str('holidays'),
      established: str('established'),
      service_area: str('service_area'),
      instagram_url: str('instagram_url'),
      line_url: str('line_url'),
      gallery,
      // 事業者情報・インボイス
      business_type: String(formData.get('business_type') || 'corporation') === 'sole_proprietor' ? 'sole_proprietor' : 'corporation',
      corporate_number: str('corporate_number'),
      trade_name: str('trade_name'),
      representative: str('representative'),
      antique_license_no: str('antique_license_no'),
      tax_status: String(formData.get('tax_status') || 'taxable') === 'exempt' ? 'exempt' : 'taxable',
      invoice_registered: ['on', 'true'].includes(String(formData.get('invoice_registered') || '')),
      invoice_number: str('invoice_number'),
      bank_info: str('bank_info'),
      updated_at: new Date().toISOString(),
    })
    .eq('id', dealer.dealerId);

  // 営業形態（店舗型/出張型/両対応）は分離して更新（service_style 未導入環境でも本体保存を壊さない）
  const styleRaw = String(formData.get('service_style') || '');
  const service_style = styleRaw === 'mobile' || styleRaw === 'both' ? styleRaw : 'shop';
  await (supabase as any).from('dealers').update({ service_style }).eq('id', dealer.dealerId).then(
    () => {},
    () => {},
  );

  revalidatePath('/dealer/settings');
  revalidatePath(`/dealers/${dealer.dealerId}`);
}

// ─── 作業事例（施工事例） ──────────────────────────────────────────────────────

function parseWorkCase(formData: FormData) {
  const str = (k: string) => String(formData.get(k) || '').trim() || null;
  const num = (k: string) => {
    return yenOf(formData.get(k)) || null;
  };
  const r = Number(formData.get('rating'));
  return {
    category: str('category'),
    title: String(formData.get('title') || '').trim(),
    description: str('description'),
    before_url: str('before_url'),
    after_url: str('after_url'),
    price: num('price'),
    duration: str('duration'),
    car_name: str('car_name'),
    customer_name: str('customer_name'),
    customer_voice: str('customer_voice'),
    rating: r >= 1 && r <= 5 ? Math.round(r) : null,
    work_date: str('work_date'),
    published: ['on', 'true'].includes(String(formData.get('published') || '')),
    sort: Math.round(Number(formData.get('sort')) || 0),
  };
}

export async function createWorkCase(formData: FormData): Promise<void> {
  const { dealer, supabase } = await requireDealer() as any;
  if (!dealer.isOwner) return;
  const v = parseWorkCase(formData);
  if (!v.title) return;
  await supabase.from('dealer_work_cases').insert({ ...v, dealer_id: dealer.dealerId });
  revalidatePath('/dealer/works');
  revalidatePath(`/dealers/${dealer.dealerId}`);
  redirect('/dealer/works');
}

export async function updateWorkCase(id: string, formData: FormData): Promise<void> {
  const { dealer, supabase } = await requireDealer() as any;
  if (!dealer.isOwner) return;
  const v = parseWorkCase(formData);
  if (!v.title) return;
  await supabase.from('dealer_work_cases').update({ ...v, updated_at: new Date().toISOString() })
    .eq('id', id).eq('dealer_id', dealer.dealerId);
  revalidatePath('/dealer/works');
  revalidatePath(`/dealers/${dealer.dealerId}`);
  redirect('/dealer/works');
}

export async function deleteWorkCase(id: string): Promise<void> {
  const { dealer, supabase } = await requireDealer() as any;
  if (!dealer.isOwner) return;
  await supabase.from('dealer_work_cases').delete().eq('id', id).eq('dealer_id', dealer.dealerId);
  revalidatePath('/dealer/works');
  revalidatePath(`/dealers/${dealer.dealerId}`);
  redirect('/dealer/works');
}

export async function toggleWorkCasePublished(id: string, published: boolean): Promise<void> {
  const { dealer, supabase } = await requireDealer() as any;
  if (!dealer.isOwner) return;
  await supabase.from('dealer_work_cases').update({ published, updated_at: new Date().toISOString() })
    .eq('id', id).eq('dealer_id', dealer.dealerId);
  revalidatePath('/dealer/works');
  revalidatePath(`/dealers/${dealer.dealerId}`);
}

// ─── スタッフ招待 ─────────────────────────────────────────────────────────────

export async function inviteStaff(formData: FormData): Promise<void> {
  const { dealer, supabase } = await requireDealer() as any;
  if (!['owner', 'manager'].includes(dealer.role)) return;

  const email = String(formData.get('email')).trim().toLowerCase();
  const role = String(formData.get('role')) === 'manager' ? 'manager' : 'staff';
  if (!email) return;
  const { emailDomainError } = await import('@/lib/contact-validation.server');
  if (await emailDomainError(email)) redirect('/dealer/staff?error=email');

  const { data: inv } = await (supabase as any)
    .from('dealer_invitations')
    .insert({ dealer_id: dealer.dealerId, email, role })
    .select('token')
    .single();

  // 招待メール送信（届かない場合は、招待待ちの一覧のリンクを直接送れる）
  if (inv?.token) {
    const { data: d } = await (supabase as any)
      .from('dealers')
      .select('name')
      .eq('id', dealer.dealerId)
      .maybeSingle();
    await sendDealerInviteEmail(email, {
      dealerName: d?.name ?? '加盟店',
      roleLabel: role === 'manager' ? 'マネージャー' : 'スタッフ',
      token: inv.token,
    });
  }

  revalidatePath('/dealer/staff');
}

// ─── 招待の承認 ───────────────────────────────────────────────────────────────

export async function acceptInvite(formData: FormData): Promise<{ error: string | null }> {
  const token = String(formData.get('token') ?? '').trim();
  if (!token) return { error: '招待トークンがありません。' };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'ログインが必要です。' };

  // RLS をバイパスして招待を検証（招待されたユーザーは dealer_invitations を読めないため）
  const svc = createServiceClient();
  const { data: inv } = await svc
    .from('dealer_invitations')
    .select('id, dealer_id, email, role, expires_at, accepted_at')
    .eq('token', token)
    .maybeSingle();

  if (!inv) return { error: '招待が見つかりません。リンクが無効です。' };
  if (inv.accepted_at) return { error: 'この招待はすでに承認済みです。' };
  if (new Date(inv.expires_at) < new Date()) return { error: '招待の有効期限が切れています。加盟店に再送を依頼してください。' };

  // セキュリティ：ログイン中のメールと招待先メールの一致を確認
  const userEmail = (user.email ?? '').trim().toLowerCase();
  if (userEmail !== String(inv.email).trim().toLowerCase()) {
    return { error: `この招待は ${inv.email} 宛です。該当アカウントでログインしてください。` };
  }

  const { error: insErr } = await svc.from('dealer_staff').insert({
    dealer_id: inv.dealer_id,
    user_id: user.id,
    role: inv.role,
    invited_by: null,
  });
  // 既にスタッフ（unique 違反）は許容
  if (insErr && !/duplicate|unique/i.test(insErr.message)) {
    return { error: insErr.message };
  }

  await svc.from('dealer_invitations').update({ accepted_at: new Date().toISOString() }).eq('id', inv.id);
  revalidatePath('/dealer/dashboard');
  return { error: null };
}

// ─── スタッフ削除 ─────────────────────────────────────────────────────────────

export async function removeStaff(staffId: string): Promise<void> {
  const { dealer, supabase } = await requireDealer() as any;
  if (!['owner', 'manager'].includes(dealer.role)) return;

  await (supabase as any).from('dealer_staff').delete().eq('id', staffId).eq('dealer_id', dealer.dealerId);
  revalidatePath('/dealer/staff');
}

// ─── スタッフロール変更 ────────────────────────────────────────────────────────

export async function updateStaffRole(staffId: string, role: string): Promise<void> {
  const { dealer, supabase } = await requireDealer() as any;
  if (!dealer.isOwner || !['manager', 'staff'].includes(role)) return;

  await (supabase as any)
    .from('dealer_staff')
    .update({ role })
    .eq('id', staffId)
    .eq('dealer_id', dealer.dealerId);

  revalidatePath('/dealer/staff');
}

// ─── API キー生成 ─────────────────────────────────────────────────────────────

export async function createApiKey(
  formData: FormData
): Promise<{ plain: string } | void> {
  const { dealer, supabase } = await requireDealer() as any;
  if (!dealer.isOwner) return;

  const name = String(formData.get('name')).trim();
  if (!name) return;

  const { plain, hash, prefix } = generateApiKey();

  await (supabase as any).from('dealer_api_keys').insert({
    dealer_id: dealer.dealerId,
    name,
    key_prefix: prefix,
    key_hash: hash,
  });

  revalidatePath('/dealer/api-keys');
  return { plain };
}

// ─── API キー削除 ─────────────────────────────────────────────────────────────

export async function deleteApiKey(keyId: string): Promise<void> {
  const { dealer, supabase } = await requireDealer() as any;
  if (!dealer.isOwner) return;

  await (supabase as any).from('dealer_api_keys').delete().eq('id', keyId).eq('dealer_id', dealer.dealerId);
  revalidatePath('/dealer/api-keys');
}

// ─── Webhook 管理 ──────────────────────────────────────────────────────────────

export async function createWebhook(formData: FormData): Promise<void> {
  const { dealer, supabase } = await requireDealer() as any;
  if (!dealer.isOwner) return;

  const url = String(formData.get('url')).trim();
  const events = String(formData.get('events') || 'deal.completed').split(',').map((e) => e.trim());

  if (!url.startsWith('https://')) return;

  await (supabase as any).from('dealer_webhooks').insert({
    dealer_id: dealer.dealerId,
    url,
    events,
  });
  revalidatePath('/dealer/api-keys');
}

export async function deleteWebhook(webhookId: string): Promise<void> {
  const { dealer, supabase } = await requireDealer() as any;
  if (!dealer.isOwner) return;

  await (supabase as any).from('dealer_webhooks').delete().eq('id', webhookId).eq('dealer_id', dealer.dealerId);
  revalidatePath('/dealer/api-keys');
}

export async function toggleWebhook(webhookId: string, active: boolean): Promise<void> {
  const { dealer, supabase } = await requireDealer() as any;
  if (!dealer.isOwner) return;

  await (supabase as any).from('dealer_webhooks').update({ active }).eq('id', webhookId).eq('dealer_id', dealer.dealerId);
  revalidatePath('/dealer/api-keys');
}
