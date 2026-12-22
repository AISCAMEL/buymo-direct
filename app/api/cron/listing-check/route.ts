// 毎日のAI出品監視。出品中の車を点検し、決定事項のルールで対応する。
//   表記（連絡先の書き込み）… 自動で伏せ字にする
//   事実（価格・走行・車検など）… 出品者に確認の通知を送る（書き換えない）
//   連絡先での誘導・極端に安い価格 … 非公開にして本部確認（出品者に通知）
// 認証：Bearer CRON_SECRET / x-alert-secret / ?secret=ALERT_CRON_SECRET、または管理者。
import { NextRequest, NextResponse } from 'next/server';
import { cronStopped } from '@/lib/cron-gate';
import { createServiceClient } from '@/lib/supabase/service';
import { beforeStart, cronStart } from '@/lib/cron-start';
import { maskContacts } from '@/lib/moderation';
import { HIDE_CODES } from '@/lib/listing-check';
import { checkAllListings } from '@/lib/listing-check-run';
import { createNotification } from '@/lib/notifications';
import { isAdminUser } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

function authed(req: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  const alertSecret = process.env.ALERT_CRON_SECRET;
  const authHeader = req.headers.get('authorization');
  const provided = req.headers.get('x-alert-secret') ?? req.nextUrl.searchParams.get('secret');
  return Boolean((cronSecret && authHeader === `Bearer ${cronSecret}`) || (alertSecret && provided === alertSecret));
}

export async function GET(req: NextRequest) {
  if (!authed(req) && !(await isAdminUser())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  // 秘密鍵での呼び出し（定期処理）だけを止める。管理者が画面から動かすのは今まで通り
  const stopped = authed(req) ? cronStopped('listing-check') : null;
  if (stopped) return stopped;
  // 定期実行では、動かし始める前からある出品は変えない・知らせない（件数だけ返す。本部は /admin/listing-checks で確認できる）
  let since: Date | null = null;
  if (authed(req)) {
    try { since = await cronStart('listing-check'); } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
  }
  const svc = createServiceClient();
  const checked = await checkAllListings(svc, ['active']);

  let masked = 0;
  let hidden = 0;
  let asked = 0;
  let held = 0;
  for (const l of checked) {
    if (beforeStart(l.created_at, since)) { if (l.findings.length) held++; continue; }
    const codes = new Set(l.findings.map((f) => f.code));

    // 表記：連絡先は自動で伏せ字に
    if (codes.has('contact_info') || codes.has('fee_avoid')) {
      const patch: Record<string, string | null> = {};
      const d = l.description ? maskContacts(l.description) : l.description;
      const c = l.owner_comment ? maskContacts(l.owner_comment) : l.owner_comment;
      const t = maskContacts(l.title);
      if (d !== l.description) patch.description = d;
      if (c !== l.owner_comment) patch.owner_comment = c;
      if (t !== l.title) patch.title = t;
      if (Object.keys(patch).length) {
        await svc.from('listings').update(patch).eq('id', l.id);
        masked++;
        await createNotification(l.seller_id, 'system', '出品の連絡先を伏せ字にしました',
          `「${l.title}」の説明に連絡先が書かれていたため、安全のため伏せ字にしました。やりとりはメッセージでお願いします。`,
          `/listings/${l.id}`).catch(() => {});
      }
    }

    // 極端な価格・誘導：非公開にして本部確認
    const hide = l.findings.filter((f) => HIDE_CODES.has(f.code));
    if (hide.length) {
      await svc.from('listings').update({ status: 'draft' }).eq('id', l.id);
      hidden++;
      await createNotification(l.seller_id, 'system', '出品を一時的に非公開にしました（本部で確認中）',
        `「${l.title}」：${hide.map((f) => f.title).join('・')}。本部が確認し、問題がなければ公開に戻します。入力ミスの場合は出品を編集してください。`,
        `/listings/${l.id}/edit`).catch(() => {});
      continue;
    }

    // 事実の確認：出品者に依頼（出品から3日以上たった車は週1回だけ＝月曜）
    const ask = l.findings.filter((f) => f.level === 'ask' && f.code !== 'few_photos' && f.code !== 'short_desc');
    const ageDays = (Date.now() - new Date(l.created_at).getTime()) / 86400000;
    const isMonday = new Date().getUTCDay() === 1;
    if (ask.length && (ageDays < 1.5 || isMonday)) {
      asked++;
      await createNotification(l.seller_id, 'system', '出品内容の確認をお願いします',
        `「${l.title}」：${ask.map((f) => f.title).join('・')}。内容が正しければそのままで大丈夫です。`,
        `/listings/${l.id}/edit`).catch(() => {});
    }
  }

  return NextResponse.json({ ok: true, checked: checked.length, masked, hidden, asked, held });
}
