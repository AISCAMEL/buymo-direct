'use server';

import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';

/** 加盟店・プロ希望フォームの送信（未ログインでも可・service roleで保存）。 */
export async function submitLead(formData: FormData): Promise<{ ok: boolean; error?: string }> {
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
    company ? `会社名・屋号: ${company}` : '',
    storeName ? `店舗名: ${storeName}` : '',
    area ? `エリア: ${area}` : '',
  ].filter(Boolean).join('\n');
  const message = [dealerInfo, rawMessage].filter(Boolean).join('\n---\n') || null;

  if (!name || !email) return { ok: false, error: 'お名前とメールアドレスをご入力ください。' };
  if ((source === 'recruit' || source === 'seminar') && (!company || !area)) {
    return { ok: false, error: '会社名・屋号とエリアをご入力ください。' };
  }
  if (!String(formData.get('privacy_consent') || '').trim()) {
    return { ok: false, error: 'プライバシーポリシーへの同意が必要です。' };
  }

  // ハニーポット（ボット対策）：人間には見えない項目が埋まっていたら無視（成功扱い）
  if (String(formData.get('website') || '').trim() || String(formData.get('website2') || '').trim()) return { ok: true };

  let userId: string | null = null;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  } catch { /* 未ログインでも可 */ }

  try {
    const svc = createServiceClient();
    // 連投スパム抑止：同一メールで直近10分以内の申込があればスキップ（成功扱い）
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: recent } = await svc
      .from('dealer_leads')
      .select('id')
      .eq('email', email)
      .gte('created_at', since)
      .maybeSingle();
    if (recent) return { ok: true };

    const { error } = await svc.from('dealer_leads').insert({
      user_id: userId,
      name,
      email,
      phone,
      business_type_wish: wish,
      message,
      source,
      status: 'new',
    });
    if (error) return { ok: false, error: error.message };

    // ログイン済みユーザーが申し込んだら業者トラックへ（買取系を利用可能に）。
    // 加盟（個人事業主/法人）＝買取加盟(全開放)、それ以外（スキル提供等）＝skill(後出し)。
    if (userId) {
      const kind = wish === 'sole_proprietor' || wish === 'corporation' ? 'buyback' : 'skill';
      await svc.from('profiles').update({ account_type: 'business', business_kind: kind }).eq('id', userId);
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : '送信に失敗しました' };
  }
  return { ok: true };
}
