import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Bell, PlusCircle, Search, Gift, FileText, MessageCircle, ClipboardCheck, ShieldCheck, Wand2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { formatYen } from '@/lib/format';
import { ESCROW_NEXT_ACTION, isMyTurn } from '@/lib/escrow';
import type { EscrowStatus } from '@/lib/types';
import { checkListing } from '@/lib/listing-check';
import { unreadConversationIds } from '@/lib/unread';
import { badgeText, countLabel } from '@/lib/badge';
import { omakaseAppsFor } from '@/lib/omakase-db';
import { omakaseCar, omakaseView } from '@/lib/omakase';
import { GuideLink } from '@/components/GuideView';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'マイページ' };

type Todo = { key: string; title: string; note?: string; href: string; cta: string; tone: 'red' | 'amber' | 'navy' };

const APPRAISAL_LABEL: Record<string, string> = { pending: '査定の受付済み', in_review: '査定中', completed: '査定結果が届きました', won: 'ご成約', lost: '見送り', closed: '完了' };
const TERMINAL = ['completed', 'cancelled', 'disputed'];

export default async function DashboardHome() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/dashboard');

  // 必要な情報をまとめて取得（どれかが失敗しても画面は出す）
  const [profileR, escrowR, listingsR, appraisalR, favR, pointsR, unread, omakase] = await Promise.all([
    supabase.from('profiles').select('display_name, kyc_status').eq('id', user.id).maybeSingle(),
    supabase.from('escrow_transactions').select('id, status, amount, buyer_id, seller_id, listings(title, maker, model)')
      .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`).order('updated_at', { ascending: false }),
    supabase.from('listings').select('id, title, maker, model, year, mileage_km, price, prefecture, shaken_until, description, owner_comment, status, view_count, listing_images(count)')
      .eq('seller_id', user.id).in('status', ['active', 'draft', 'reserved']).order('created_at', { ascending: false }),
    supabase.from('appraisal_requests').select('id, maker, model, status, price_low, price_high, created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1),
    supabase.from('favorites').select('listing_id', { count: 'exact', head: true }).eq('user_id', user.id),
    (supabase as any).from('user_points').select('points').eq('user_id', user.id).maybeSingle(),
    unreadConversationIds(supabase, user.id),
    omakaseAppsFor({ userId: user.id, email: user.email_confirmed_at ? user.email : null }).then((r) => r.apps)
      .catch((e) => { console.error('[dashboard] おまかせ出品を読めませんでした:', e instanceof Error ? e.message : e); return []; }),
  ]);

  const profile = profileR.data as { display_name?: string | null; kyc_status?: string | null } | null;
  const escrows = (escrowR.data ?? []) as any[];
  const listings = (listingsR.data ?? []) as any[];
  const appraisal = ((appraisalR.data ?? []) as any[])[0] ?? null;
  const favCount = favR.count ?? 0;
  const points = (pointsR?.data as { points?: number } | null)?.points ?? 0;

  // ── やること（上から重要な順）
  const todos: Todo[] = [];
  for (const e of escrows.filter((x) => !TERMINAL.includes(x.status))) {
    const role: 'buyer' | 'seller' = e.buyer_id === user.id ? 'buyer' : 'seller';
    if (!isMyTurn(e.status as EscrowStatus, role)) continue;
    const car = e.listings?.title ?? (`${e.listings?.maker ?? ''} ${e.listings?.model ?? ''}`.trim() || '取引');
    todos.push({ key: `esc-${e.id}`, title: `${car}：${ESCROW_NEXT_ACTION[e.status as EscrowStatus]?.label ?? '対応が必要です'}`, note: `${role === 'buyer' ? '買主' : '売主'}として・${formatYen(e.amount)}`, href: `/escrow/${e.id}`, cta: '進める', tone: 'red' });
  }
  if (unread.size > 0) {
    todos.push({ key: 'msg', title: `未読のメッセージが${unread.size}件あります`, note: '返信が早いほど、取引がスムーズに進みます', href: '/messages', cta: '読む', tone: 'amber' });
  }
  for (const l of listings) {
    if (l.status === 'draft') {
      todos.push({ key: `held-${l.id}`, title: `${l.title}：本部が内容を確認中です（非公開）`, note: '入力ミスなら、出品を直すと早く公開できます', href: `/listings/${l.id}/edit`, cta: '出品を見直す', tone: 'amber' });
      continue;
    }
    if (l.status !== 'active') continue;
    const f = checkListing({ ...l, imageCount: Array.isArray(l.listing_images) ? Number(l.listing_images[0]?.count ?? 0) : undefined }).filter((x) => x.level === 'ask');
    if (f.length) todos.push({ key: `ai-${l.id}`, title: `AIから：${l.title}の${f[0].title}`, note: f.length > 1 ? `ほか${f.length - 1}件` : f[0].detail, href: `/listings/${l.id}/edit`, cta: '直す', tone: 'navy' });
  }
  if (appraisal?.status === 'completed') {
    todos.push({ key: 'appr', title: `${appraisal.maker} ${appraisal.model}の査定結果が届きました`, note: appraisal.price_high ? `${formatYen(appraisal.price_low ?? appraisal.price_high)}〜${formatYen(appraisal.price_high)}` : undefined, href: '/dashboard/appraisal', cta: '見る', tone: 'navy' });
  }
  if (profile?.kyc_status !== 'verified' && (listings.length > 0 || escrows.length > 0)) {
    todos.push({ key: 'kyc', title: '本人確認がまだです', note: '出品・購入の前に必要です', href: '/dashboard/kyc', cta: '本人確認へ', tone: 'amber' });
  }

  const TONE: Record<Todo['tone'], string> = { red: 'border-l-red-500', amber: 'border-l-amber-400', navy: 'border-l-navy-400' };
  const activeEscrows = escrows.filter((x) => !TERMINAL.includes(x.status));
  const views = listings.reduce((a, l) => a + (l.view_count ?? 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black">{profile?.display_name ? `${profile.display_name}さん、こんにちは` : 'マイページ'}</h1>
        <p className="mt-1 text-sm text-slate-500">いま対応が必要なことを、上から順に並べています。</p>
      </div>
      <GuideLink href="/dashboard/guide" text="はじめての方へ：マイページの使い方ガイド" />

      <section>
        <h2 className="mb-2 flex items-center gap-1.5 font-black"><Bell className="h-4 w-4 text-accent-600" />やること <span className="badge bg-navy-600 text-white">{todos.length}件</span></h2>
        {todos.length === 0 ? (
          <div className="card p-6 text-center text-sm text-slate-500">いま対応が必要なことはありません。</div>
        ) : (
          <ul className="space-y-2">
            {todos.map((t) => (
              <li key={t.key}>
                <Link href={t.href} className={`card flex items-center justify-between gap-3 border-l-4 p-4 transition hover:shadow-md ${TONE[t.tone]}`}>
                  <span className="min-w-0">
                    <span className="block font-bold">{t.title}</span>
                    {t.note && <span className="mt-0.5 block truncate text-xs text-slate-500">{t.note}</span>}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-sm font-bold text-navy-600">{t.cta}<ArrowRight className="h-4 w-4" /></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-black">売る</h2>
            <Link href="/sell" className="btn-accent text-sm"><PlusCircle className="h-4 w-4" />出品する</Link>
          </div>
          <Link href="/dashboard/listings" className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm hover:bg-slate-100">
            <span>出品中の車 <b>{listings.filter((l) => l.status === 'active').length}台</b>・見られた回数 <b>{views}回</b></span><ArrowRight className="h-4 w-4 text-slate-400" />
          </Link>
          <Link href="/dashboard/omakase" data-part="omakase-summary" className="mt-2 flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm hover:bg-slate-100">
            <span className="flex items-center gap-1.5"><Wand2 className="h-4 w-4 text-slate-400" />おまかせ出品：{omakase[0] ? `${omakaseCar(omakase[0])}（${omakaseView(omakase[0].status).stage}）${omakase.length > 1 ? `ほか${omakase.length - 1}件` : ''}` : 'まだありません'}</span>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </Link>
          <Link href="/dashboard/appraisal" className="mt-2 flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm hover:bg-slate-100">
            <span className="flex items-center gap-1.5"><ClipboardCheck className="h-4 w-4 text-slate-400" />買取査定：{appraisal ? `${appraisal.maker} ${appraisal.model}（${APPRAISAL_LABEL[appraisal.status] ?? appraisal.status}）` : 'まだありません'}</span>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </Link>
        </section>

        <section className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-black">買う</h2>
            <Link href="/listings" className="btn-outline text-sm"><Search className="h-4 w-4" />車を探す</Link>
          </div>
          <Link href="/dashboard/cases" className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm hover:bg-slate-100">
            <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-slate-400" />進行中の取引 <b>{activeEscrows.length}件</b></span><ArrowRight className="h-4 w-4 text-slate-400" />
          </Link>
          <Link href="/dashboard/favorites" className="mt-2 flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm hover:bg-slate-100">
            <span>お気に入り <b>{favCount}台</b></span><ArrowRight className="h-4 w-4 text-slate-400" />
          </Link>
        </section>

        <section className="card p-5">
          <h2 className="flex items-center gap-1.5 font-black"><Gift className="h-4 w-4 text-accent-600" />紹介する・ポイント</h2>
          <p className="mt-2 text-sm text-slate-600">紹介リンクを送って、成約で5,000円分のギフト。いまのポイント：<b className="tabular-nums">{points.toLocaleString('ja-JP')}pt</b></p>
          <div className="mt-3 flex gap-2">
            <Link href="/dashboard/referral" className="btn-accent text-sm">紹介リンクを見る</Link>
            <Link href="/dashboard/points" className="btn-outline text-sm">ポイント</Link>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="flex items-center gap-1.5 font-black"><FileText className="h-4 w-4 text-slate-400" />やりとり・お金</h2>
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            <li><Link href="/messages" className="flex items-center justify-between py-2 hover:text-navy-600"><span className="flex items-center gap-1.5"><MessageCircle className="h-4 w-4 text-slate-400" />メッセージ{badgeText(unread.size) && <span className="badge bg-red-500 text-white"><span aria-hidden="true">{badgeText(unread.size)}</span><span className="sr-only">未読 {countLabel(unread.size)}</span></span>}</span><ArrowRight className="h-4 w-4 text-slate-300" /></Link></li>
            <li><Link href="/dashboard/invoices" className="flex items-center justify-between py-2 hover:text-navy-600">見積書・請求書<ArrowRight className="h-4 w-4 text-slate-300" /></Link></li>
            <li><Link href="/dashboard/loans" className="flex items-center justify-between py-2 hover:text-navy-600">ローンの審査状況<ArrowRight className="h-4 w-4 text-slate-300" /></Link></li>
            <li><Link href="/dashboard/warranty" className="flex items-center justify-between py-2 hover:text-navy-600">故障保証・買取保証<ArrowRight className="h-4 w-4 text-slate-300" /></Link></li>
          </ul>
        </section>
      </div>

      <p className="flex items-center gap-1.5 text-xs text-slate-400"><Wand2 className="h-3.5 w-3.5" />出品中の車はAIが毎日点検し、直したほうがよいところを「やること」に出します。</p>
    </div>
  );
}
