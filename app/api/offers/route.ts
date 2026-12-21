import { NextResponse, after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createNotification } from '@/lib/notifications';
import { formatYen } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/**
 * 買主がオファーを提示（1 出品につき 1 件のみ）。
 *
 * 以前は Server Action（app/dashboard/offers/actions の makeOffer）経由だったが、
 * アクションの応答に含まれる車両詳細ページ（ISR・多数のDB往復を含む重量級ページ）の
 * 再描画が本番で失敗し（"An error occurred in the Server Components render"）、
 * 送信フロー自体が巻き込まれて失敗していたため、再描画を伴わない Route Handler に移行した。
 * 処理内容（認証・出品確認・offers への upsert・RLS 前提）は従来の makeOffer と同一。
 * 失敗箇所を特定できるよう、各段階のエラーをサーバーログに残す。
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as {
      listingId?: unknown;
      amount?: unknown;
      message?: unknown;
    } | null;
    const listingId = typeof body?.listingId === 'string' ? body.listingId : '';
    const amount = typeof body?.amount === 'number' ? body.amount : NaN;
    const message = typeof body?.message === 'string' ? body.message : '';
    if (!listingId) return NextResponse.json({ error: '出品が指定されていません' });
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: '金額を入力してください' });
    }

    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError) console.error('[api/offers] getUser error:', authError);
    if (!user) return NextResponse.json({ error: '未ログインです' });

    // 出品の確認
    const { data: listing, error: listingError } = await supabase
      .from('listings')
      .select('seller_id, status, title, expires_at')
      .eq('id', listingId)
      .maybeSingle();
    if (listingError) {
      console.error('[api/offers] listing fetch error:', listingError);
      return NextResponse.json({ error: '出品の確認に失敗しました' });
    }
    if (!listing) return NextResponse.json({ error: '出品が見つかりません' });
    const expired = !!listing.expires_at && new Date(listing.expires_at).getTime() <= Date.now();
    if (listing.status !== 'active' || expired) {
      return NextResponse.json({ error: 'この出品は現在受付できません' });
    }
    if (listing.seller_id === user.id) {
      return NextResponse.json({ error: '自分の出品にはオファーできません' });
    }

    const { error } = await supabase.from('offers').upsert(
      {
        listing_id: listingId,
        buyer_id: user.id,
        seller_id: listing.seller_id,
        amount,
        message: message.trim() || null,
        status: 'pending',
        counter_amount: null,
        counter_message: null,
        expires_at: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'listing_id,buyer_id' }
    );
    if (error) {
      console.error('[api/offers] upsert error:', error);
      return NextResponse.json({ error: error.message });
    }

    // 売主へのお知らせ（失敗してもオファーは成立）
    after(async () => {
      try {
        await createNotification(
          listing.seller_id,
          'message',
          '価格のオファーが届きました',
          `「${listing.title}」に ${formatYen(amount)} のオファーが届きました。内容を確認して返信してください。`,
          '/dashboard/offers',
        );
      } catch (e) {
        console.error('[api/offers] 売主への通知に失敗:', e);
      }
    });

    return NextResponse.json({ error: null });
  } catch (err) {
    console.error('[api/offers] unexpected error:', err);
    return NextResponse.json({
      error: '送信に失敗しました。時間をおいて再度お試しください',
    });
  }
}
