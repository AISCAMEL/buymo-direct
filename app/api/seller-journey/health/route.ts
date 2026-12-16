/**
 * GET /api/seller-journey/health
 * 査定提示〜出品の流れの接続状態（秘密の値・お客様の情報は返さない）。
 */
import { NextResponse } from 'next/server';
import { SupabaseJourneyRepo } from '@/lib/seller-journey/live';
import { journeyConfig } from '@/lib/seller-journey/config';
import { SupabaseStore } from '@/lib/leads/store';
import { liveTransport } from '@/lib/leads/transport';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const cfg = journeyConfig();
  const [tables, inquiries] = await Promise.all([
    new SupabaseJourneyRepo().ready().catch(() => false),
    new SupabaseStore().ready().catch(() => false),
  ]);
  return NextResponse.json({
    ok: true,
    tables,
    inquiries_tables: inquiries,
    mode: cfg.mode,
    offer_valid_days: cfg.offerValidDays,
    listing_days: cfg.listingDays,
    claim_days: cfg.claimDays,
    terms_version: cfg.termsVersion,
    email: !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
    line: !!process.env.LINE_MESSAGING_ACCESS_TOKEN,
    ops_email: !!liveTransport.opsEmail(),
    link_secret: !!(process.env.SELLER_LINK_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY),
    // 署名に専用の鍵（SELLER_LINK_SECRET）を使っているか（false は service role の鍵で代用中）
    link_secret_dedicated: !!process.env.SELLER_LINK_SECRET,
    // ビルド時にマイグレーションを適用できる設定か（本番だけ意味がある）
    db_url: !!process.env.SUPABASE_DB_URL,
  });
}
