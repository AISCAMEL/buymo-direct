'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getDealerForUser } from '@/lib/dealer';
import { checkListing, HIDE_CODES, medianFor, type MarketRow } from '@/lib/listing-check';
import { maskContacts } from '@/lib/moderation';
import { IMPORT_MAX, importKey, parseCSV, toImportRow, type ImportRow } from '@/lib/listing-import';

export type ImportResult = { row: number; title: string; ok: boolean; note?: string; error?: string };

/**
 * CSVの一括出品。加盟店の人なら販売店の在庫（dealer_id つき）として登録する（出品フォームと同じ扱い）。
 * 連絡先は伏せ字にし、本部確認が必要な内容は非公開（draft）で登録。同じ車の二重取り込みは断る。
 */
export async function importListings(csv: string): Promise<{ error: string | null; results: ImportResult[] }> {
  const fail = (error: string) => ({ error, results: [] });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail('ログインの有効期限が切れています。もう一度ログインしてください。');

  const [header, ...lines] = parseCSV(String(csv ?? ''));
  if (!header || lines.length === 0) return fail('取り込む車がありません。CSVの2行目以降に車の情報を入れてください。');
  if (lines.length > IMPORT_MAX) return fail(`1回に取り込めるのは${IMPORT_MAX}台までです（このCSVは${lines.length}台）。分けて取り込んでください。`);

  const dealerId = (await getDealerForUser(user.id))?.dealerId ?? null;

  const results: ImportResult[] = [];
  const items: { no: number; row: ImportRow; masked: boolean }[] = [];
  lines.forEach((cols, i) => {
    const no = i + 1;
    const parsed = toImportRow(header, cols);
    if ('error' in parsed) {
      results.push({ row: no, title: cols[0] || `${no}台目`, ok: false, error: parsed.error });
      return;
    }
    // 本部確認の判定は伏せ字にする前の文で行うため、ここでは元の文のまま持つ
    const { row } = parsed;
    const masked = maskContacts(row.title) !== row.title || (!!row.description && maskContacts(row.description) !== row.description);
    items.push({ no, row, masked });
  });

  if (items.length > 0) {
    // 自分（自店）の登録済みの車。走行距離で絞ってから、同じ車かどうかを見る
    const { data: mine, error: mineErr } = await supabase
      .from('listings')
      .select('title, maker, model, year, mileage_km, prefecture')
      .or(dealerId ? `seller_id.eq.${user.id},dealer_id.eq.${dealerId}` : `seller_id.eq.${user.id}`)
      .in('mileage_km', [...new Set(items.map((x) => x.row.mileage_km))]);
    if (mineErr) return fail('登録済みの車を確認できませんでした。時間をおいてもう一度お試しください。');
    const seen = new Set((mine ?? []).map((l) => importKey(l as ImportRow)));

    const { data: market } = await supabase
      .from('listings')
      .select('maker, model, price')
      .eq('status', 'active')
      .in('maker', [...new Set(items.map((x) => x.row.maker))])
      .limit(1000);

    for (const { no, row, masked } of items) {
      const saved: ImportRow = { ...row, title: maskContacts(row.title), description: row.description && maskContacts(row.description) };
      const key = importKey(saved);
      if (seen.has(key)) {
        results.push({ row: no, title: saved.title, ok: false, error: '同じ車がすでに登録されています（別の車ならタイトルを変えてください）' });
        continue;
      }
      const hold = checkListing(row, { marketMedian: medianFor((market ?? []) as MarketRow[], row.maker, row.model) })
        .some((f) => HIDE_CODES.has(f.code));
      const { error } = await supabase.from('listings').insert({
        seller_id: user.id,
        status: hold ? 'draft' : 'active',
        fee_rate: dealerId ? 3.0 : 0,
        ...(dealerId ? { dealer_id: dealerId } : {}),
        ...saved,
      });
      if (error) {
        console.error('[import] 保存に失敗:', error.message);
        results.push({ row: no, title: saved.title, ok: false, error: '保存できませんでした。内容を確認してもう一度お試しください。' });
        continue;
      }
      seen.add(key);
      const note = [
        hold && '本部で確認するため、いまは非公開です',
        masked && '連絡先の書き込みを伏せ字にしました',
      ].filter(Boolean).join('。');
      results.push({ row: no, title: saved.title, ok: true, note: note || undefined });
    }
  }

  results.sort((a, b) => a.row - b.row);
  revalidatePath('/dashboard/listings');
  revalidatePath('/dealer/listings');
  return { error: null, results };
}
