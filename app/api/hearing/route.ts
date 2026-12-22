import { NextResponse, after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isAdminUser } from '@/lib/admin';
import { alertOps } from '@/lib/ops-alert';
import { createNotification } from '@/lib/notifications';
import { createServiceClient } from '@/lib/supabase/service';
import { getDealerForUser } from '@/lib/dealer';
import { checkPhone, PHONE_ERROR } from '@/lib/appraisal-input';
import { saveHearing, listHearing, type HearingData } from '@/lib/hearing';

export const dynamic = 'force-dynamic';

/** 同一オリジンからの送信か（簡易・外部からの悪用抑止）。 */
function sameOrigin(req: Request): boolean {
  try {
    const origin = req.headers.get('origin') ?? req.headers.get('referer') ?? '';
    if (!origin) return true; // 直叩き以外は許容（ネイティブWebView等）
    const host = req.headers.get('x-forwarded-host') ?? new URL(req.url).host;
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** 公開フォーム（QR）からのヒアリング送信。 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: '不正なリクエストです' }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const customerName = String(b.customerName ?? '').trim();
  const tel = String(b.tel ?? '').trim();
  if (!customerName && !tel) {
    return NextResponse.json({ error: 'お名前または連絡先を入力してください' }, { status: 400 });
  }
  if (tel && !checkPhone(tel)) return NextResponse.json({ error: PHONE_ERROR }, { status: 400 });
  const num = (v: unknown) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

  const res = await saveHearing({
    dealerId: typeof b.dealerId === 'string' && b.dealerId ? b.dealerId : null,
    storeLabel: typeof b.storeLabel === 'string' ? b.storeLabel.slice(0, 80) : null,
    source: b.source === 'paper' ? 'paper' : 'web',
    customerName: customerName || null,
    tel: tel || null,
    maker: String(b.maker ?? '').trim() || null,
    model: String(b.model ?? '').trim() || null,
    modelYear: num(b.modelYear),
    mileageKm: num(b.mileageKm),
    plate: String(b.plate ?? '').trim() || null,
    hearing: (b.hearing && typeof b.hearing === 'object' ? b.hearing : {}) as HearingData,
    note: String(b.note ?? '').trim() || null,
  });
  if (!res.ok) return NextResponse.json({ ok: false, error: res.error }, { status: 500 });
  after(async () => {
    await alertOps('ヒアリングシートが届きました', ['管理画面で内容を確認してください。'], '/admin/hearing');
    // 加盟店の番号は公開フォームの入力なので、承認済みの加盟店だけに知らせる
    if (typeof b.dealerId !== 'string' || !b.dealerId) return;
    try {
      const { data } = await createServiceClient().from('dealers').select('owner_id').eq('id', b.dealerId).eq('status', 'approved').maybeSingle();
      const ownerId = (data as { owner_id?: string } | null)?.owner_id;
      if (ownerId) await createNotification(ownerId, 'system', 'ヒアリングシートが届きました', 'お客様がヒアリングシートを送信しました。内容をご確認ください。', '/dealer/hearing');
    } catch (e) {
      console.error('[hearing] 加盟店への通知に失敗:', e instanceof Error ? e.message : e);
    }
  });
  return NextResponse.json({ ok: true, id: res.id });
}

/** 管理/加盟店向け：ヒアリング一覧。 */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '権限がありません' }, { status: 403 });
  if (await isAdminUser()) {
    return NextResponse.json({ sheets: await listHearing(null) });
  }
  const dealer = await getDealerForUser(user.id);
  if (dealer) return NextResponse.json({ sheets: await listHearing(dealer.dealerId) });
  return NextResponse.json({ error: '権限がありません' }, { status: 403 });
}
