import Link from 'next/link';
import type { Metadata } from 'next';
import {
  ClipboardCheck, Search, PlusCircle, MessageCircle, LayoutList, Heart, Gift, Store,
  ChevronRight, MessagesSquare, BellRing, LogIn,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { unreadConversationIds } from '@/lib/unread';
import { liffId, lineUserIdFromEmail, isLinePushConfigured } from '@/lib/line';
import { LiffBridge } from '@/components/LiffBridge';
import { FaqChatButton } from '@/components/FaqChatButton';
import { GuideLink } from '@/components/GuideView';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'BUYMO × LINE', robots: { index: false } };

// LINE ミニアプリのホーム（LINE のリッチメニューから開く入口）。
// サイトと同じ会員・同じデータ。ここから個人売買・買取査定・マイページへ進む。
// LINE の中で開くと自動でログインする（LiffBridge）。

const APPRAISAL_LABEL: Record<string, string> = {
  pending: '受付済み',
  in_review: '査定中',
  completed: '結果が届きました',
  won: 'ご成約',
  lost: '見送り',
  closed: '完了',
};

const OA_ID = process.env.NEXT_PUBLIC_LINE_OA_ID || '@964nkhyl';

export default async function LineHome() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  let name: string | null = null;
  let unread = 0;
  type Appraisal = { maker: string | null; model: string | null; status: string };
  let appraisal: Appraisal | null = null;
  let listingCount = 0;
  if (user) {
    const [profileR, unreadSet, appraisalR, listingsR] = await Promise.all([
      supabase.from('profiles').select('display_name').eq('id', user.id).maybeSingle(),
      unreadConversationIds(supabase, user.id),
      supabase.from('appraisal_requests').select('maker, model, status').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1),
      supabase.from('listings').select('id', { count: 'exact', head: true }).eq('seller_id', user.id).in('status', ['active', 'draft', 'reserved']),
    ]);
    name = (profileR.data as { display_name?: string | null } | null)?.display_name
      ?? (user.user_metadata as { display_name?: string } | undefined)?.display_name ?? null;
    unread = unreadSet.size;
    appraisal = ((appraisalR.data ?? []) as Appraisal[])[0] ?? null;
    listingCount = listingsR.count ?? 0;
  }
  const isLineMember = !!user && (!!lineUserIdFromEmail(user.email) || !!(user.user_metadata as { line_user_id?: string } | undefined)?.line_user_id);

  const MAIN = [
    { href: '/listings/valuation', icon: ClipboardCheck, title: '無料で買取査定', sub: '約3分の入力で、プロが買取価格をご提示', tone: 'accent' as const },
    { href: '/listings', icon: Search, title: '車を探す', sub: '個人売買・オーナーから直接買う', tone: 'white' as const },
    { href: '/sell', icon: PlusCircle, title: '車を出品する', sub: '個人売買・中間マージンなし', tone: 'white' as const },
  ];

  const MENU = [
    { href: '/dashboard', icon: LayoutList, title: 'マイページ', sub: 'やること・取引の状況' },
    { href: '/messages', icon: MessageCircle, title: 'メッセージ', sub: unread > 0 ? `未読 ${unread}件` : '出品者・購入者とのやりとり', badge: unread },
    { href: '/dashboard/appraisal', icon: ClipboardCheck, title: '査定の状況', sub: appraisal ? `${[appraisal.maker, appraisal.model].filter(Boolean).join(' ') || '査定'}：${APPRAISAL_LABEL[appraisal.status] ?? appraisal.status}` : '申し込んだ査定の結果' },
    { href: '/dashboard/listings', icon: Store, title: '出品中の車', sub: listingCount > 0 ? `${listingCount}台` : '出品した車の管理' },
    { href: '/dashboard/favorites', icon: Heart, title: 'お気に入り', sub: '保存した車' },
    { href: '/referral', icon: Gift, title: '紹介する', sub: '成約で5,000円分のギフト' },
  ];

  return (
    <div className="-mx-4 -mt-6">
      {/* あいさつ */}
      <section className="bg-navy-800 px-5 pb-6 pt-7 text-white">
        <p className="text-xs font-bold tracking-widest text-accent-200">BUYMO × LINE</p>
        <h1 className="mt-1 text-2xl font-black leading-snug">
          {user ? `${name ?? 'ようこそ'}さん、こんにちは` : 'クルマの売り買いを、LINEから'}
        </h1>
        <p className="mt-1 text-sm text-white/80">
          {user ? 'サイトと同じアカウントです。取引の状況やメッセージもここから見られます。' : '個人売買も、プロの買取査定も。LINEでかんたんに始められます。'}
        </p>
        <div className="mt-4"><LiffBridge liffId={liffId()} loggedIn={!!user} /></div>
        {!user && (
          <a href="/api/auth/line?redirect=/line" className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#06C755] px-5 py-3.5 text-base font-black text-white hover:opacity-90">
            <LogIn className="h-5 w-5" /> LINEでログイン
          </a>
        )}
      </section>

      <div className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
        <GuideLink href="/line/guide" text="はじめての方へ：LINEでの使い方ガイド" />
        {/* 大きな入口3つ（サイトのトップと同じ） */}
        <div className="grid gap-3">
          {MAIN.map(({ href, icon: Icon, title, sub, tone }) => (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-2xl px-5 py-4 transition hover:-translate-y-0.5 ${tone === 'accent' ? 'bg-accent-500 text-white hover:bg-accent-600' : 'card text-navy-800 hover:shadow-md'}`}
            >
              <Icon className={`h-7 w-7 shrink-0 ${tone === 'accent' ? 'text-white' : 'text-navy-500'}`} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-lg font-black">{title}</span>
                <span className={`text-xs ${tone === 'accent' ? 'text-white/85' : 'text-slate-500'}`}>{sub}</span>
              </span>
              <ChevronRight className={`h-5 w-5 shrink-0 ${tone === 'accent' ? 'text-white' : 'text-accent-600'}`} />
            </Link>
          ))}
        </div>

        {/* マイページまわり */}
        <section>
          <h2 className="mb-3 text-lg font-black text-navy-800">{user ? 'あなたの状況' : 'ログインすると使えます'}</h2>
          <div className="grid grid-cols-2 gap-3">
            {MENU.map(({ href, icon: Icon, title, sub, badge }) => (
              <Link key={href} href={href} className="card relative flex flex-col gap-1 p-4 transition hover:shadow-md">
                <Icon className="h-6 w-6 text-navy-500" />
                <span className="font-black text-navy-800">{title}</span>
                <span className="text-xs leading-relaxed text-slate-500">{sub}</span>
                {badge ? <span className="absolute right-3 top-3 rounded-full bg-coral-500 px-2 py-0.5 text-xs font-black text-white">{badge}</span> : null}
              </Link>
            ))}
          </div>
        </section>

        {/* 相談 */}
        <section className="card flex flex-col gap-3 p-5">
          <h2 className="text-lg font-black text-navy-800">わからないことは、いつでも</h2>
          <p className="text-sm text-slate-600">AIが24時間お答えします。担当者に相談したいときは、トークでどうぞ。</p>
          <div className="flex flex-wrap gap-2">
            <FaqChatButton />
            <a href={`https://line.me/R/oaMessage/${encodeURIComponent(OA_ID)}/`} className="btn-outline">
              <MessagesSquare className="h-4 w-4" /> トークで相談
            </a>
          </div>
        </section>

        {/* LINE のお知らせ */}
        {isLineMember && (
          <p className="flex items-start gap-2 rounded-xl bg-navy-50 px-4 py-3 text-xs leading-relaxed text-navy-700">
            <BellRing className="mt-0.5 h-4 w-4 shrink-0" />
            {isLinePushConfigured()
              ? '新着メッセージ・査定結果・取引の進みは、このLINEにもお知らせします。'
              : 'サイトのお知らせは、マイページの「お知らせ」でご確認ください。'}
          </p>
        )}

        <Link href="/fc" className="flex items-center justify-between rounded-[18px] bg-navy-800 px-5 py-4 text-white">
          <span className="flex flex-col">
            <span className="text-xs font-black tracking-widest text-gold-500">BUYMO FC加盟店募集</span>
            <span className="text-sm font-bold">未経験の方も事業者の方も、BUYMOの看板で車の買取を</span>
          </span>
          <ChevronRight className="h-5 w-5" />
        </Link>
      </div>
    </div>
  );
}
