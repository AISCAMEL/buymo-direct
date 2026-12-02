// 出品中の車を見直す処理（毎日のcronと本部画面で共用）。サーバー専用。
import type { SupabaseClient } from '@supabase/supabase-js';
import { checkListing, medianFor, type CheckFinding, type MarketRow } from '@/lib/listing-check';

export const CHECK_SELECT =
  'id, seller_id, title, description, owner_comment, maker, model, year, mileage_km, price, prefecture, shaken_until, repair_history, status, created_at, listing_images(count)';

export type CheckedListing = {
  id: string;
  seller_id: string;
  title: string;
  description: string | null;
  owner_comment: string | null;
  maker: string;
  model: string;
  price: number;
  status: string;
  created_at: string;
  findings: CheckFinding[];
  marketMedian: number | null;
};

type Row = Record<string, any>;

/** 公開中（と本部確認中の下書き）を読み、1件ずつ点検する。 */
export async function checkAllListings(supabase: SupabaseClient, statuses: string[] = ['active', 'draft']): Promise<CheckedListing[]> {
  const { data } = await supabase
    .from('listings')
    .select(CHECK_SELECT)
    .in('status', statuses)
    .order('created_at', { ascending: false })
    .limit(1000);
  const rows = (data ?? []) as Row[];
  const market = rows.filter((r) => r.status === 'active') as (MarketRow & { id: string })[];
  return rows.map((r) => {
    const marketMedian = medianFor(market, r.maker, r.model, r.id);
    const imageCount = Array.isArray(r.listing_images) ? Number(r.listing_images[0]?.count ?? 0) : undefined;
    const findings = checkListing({ ...r, imageCount }, { marketMedian });
    return {
      id: r.id, seller_id: r.seller_id, title: r.title, description: r.description, owner_comment: r.owner_comment,
      maker: r.maker, model: r.model, price: r.price, status: r.status, created_at: r.created_at,
      findings, marketMedian,
    };
  });
}
