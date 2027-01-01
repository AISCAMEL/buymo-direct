import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Bot, ClipboardCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { getDealerForUser } from '@/lib/dealer';
import { ListingForm, type ListingInitial } from '@/components/ListingForm';
import { PRIVATE_CAPTIONS } from '@/lib/photo-guide';
import { SellIntro } from '@/components/SellIntro';
import { Suspense } from 'react';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: '車を個人売買で出品する｜ダイレクト販売・買取保証つき',
  description: '愛車を買いたい方へ直接売るダイレクト販売です。かんたん出品・おまかせ出品・自分で入力の3通り。売れなかったときはBUYMOが買い取る買取保証つきです。',
  alternates: { canonical: '/sell' },
};

export default async function SellPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const sp = await searchParams;
  if (!user) {
    // かんたん出品・査定から渡された内容（車種・価格の目安など）は、ログイン後も引き継ぐ。広告の計測用の値だけなら説明ページを見せる
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === 'string') q.set(k, v);
    const carried = [...q.keys()].some((k) => !/^(utm_|gclid|fbclid|yclid|ttclid|lang$)/.test(k));
    if (carried) redirect(`/login?redirect=${encodeURIComponent(`/sell?${q}`)}`);
    return <SellIntro />;
  }
  const fromAppraisalId = typeof sp.fromAppraisal === 'string' ? sp.fromAppraisal : undefined;

  // 加盟店オーナー/スタッフなら販売店(B2C)出品として dealer_id を付与
  const dealerCtx = await getDealerForUser(user.id);
  const dealerId = dealerCtx?.dealerId ?? null;

  // 査定からの引き継ぎ（本人の査定 or 管理者のみ）
  let initial: ListingInitial | undefined;
  let initialImages: { url: string; caption?: string | null }[] = [];
  let carriedFrom = false;
  if (fromAppraisalId) {
    const { data: prof } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
    const isAdmin = (prof as { role?: string } | null)?.role === 'admin';
    try {
      const service = createServiceClient();
      const { data: ap } = await service.from('appraisal_requests').select('*').eq('id', fromAppraisalId).maybeSingle();
      const a = ap as Record<string, unknown> | null;
      if (a && (isAdmin || a.user_id === user.id) && !a.listing_id) {
        const descParts: string[] = [];
        if (a.grade) descParts.push(`グレード: ${a.grade}`);
        if (a.equipment) descParts.push(`装備・オプション: ${a.equipment}`);
        const flags = [a.one_owner && 'ワンオーナー', a.has_records && '整備記録簿あり', a.non_smoking && '禁煙車'].filter(Boolean);
        if (flags.length) descParts.push(flags.join(' / '));
        if (a.shaken_until) descParts.push(`車検満了: ${a.shaken_until}`);
        if (a.notes) descParts.push(String(a.notes));

        initial = {
          maker: (a.maker as string) || '',
          model: a.model === '(未指定)' ? '' : (a.model as string) || '',
          year: a.year as number,
          mileage_km: a.mileage_km as number,
          // 本部の提示があれば、ダイレクト販売の推奨価格で始める
          price: (a.hq_direct as number) ?? (a.price_high as number) ?? (a.ai_price_high as number) ?? undefined,
          body_type: (a.body_type as string) ?? null,
          transmission: (a.transmission as string) ?? null,
          fuel: (a.fuel as string) ?? null,
          color: (a.color as string) ?? null,
          prefecture: a.prefecture === '(未指定)' ? null : (a.prefecture as string) ?? null,
          repair_history: !!a.repair_detail,
          vin: (a.vin as string) ?? null,
          description: descParts.join('\n') || null,
          listing_type: 'direct',
        };
        const photos = Array.isArray(a.photos) ? (a.photos as { url?: string; caption?: string }[]) : [];
        initialImages = photos
          .filter((p) => p && typeof p.url === 'string' && !PRIVATE_CAPTIONS.has(p.caption ?? ''))
          .map((p) => ({ url: p.url as string, caption: p.caption ?? null }));
        carriedFrom = true;
      }
    } catch {
      /* 引き継ぎ失敗は通常出品として続行 */
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="mb-0.5 text-2xl font-black">{dealerId ? '在庫を出品する（ダイレクト販売）' : '車を出品する'}</h1>
          <p className="text-sm text-slate-500">
            {dealerId
              ? '写真と車両情報を入力するだけ。加盟店のダイレクト販売（B2C）として掲載されます。'
              : '出品は無料。エスクロー決済・名義変更代行・買取保証つきで安心です。'}
          </p>
        </div>
        <Link
          href="/listings/valuation"
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-gold-200 bg-gold-50 px-3 py-2 text-xs font-bold text-gold-600 transition-colors hover:bg-gold-100"
        >
          <Bot className="h-3.5 w-3.5" />
          まず相場を知る
        </Link>
      </div>

      {carriedFrom && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-navy-200 bg-navy-50 px-4 py-3 text-sm text-navy-700">
          <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-navy-500" />
          <span>査定でご入力いただいた<span className="font-bold">車両情報と写真を引き継ぎました</span>。内容を確認し、タイトルと価格を入れて出品してください。</span>
        </div>
      )}

      {/* 出品のしかたを選ぶ（個人の方・査定からの引き継ぎでないとき） */}
      {!dealerId && !carriedFrom && (
        <section aria-labelledby="sell-methods" className="mb-5">
          <h2 id="sell-methods" className="h-accent mb-3 text-lg font-black text-navy-800">出品のしかたを選んでください</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <Link href="/sell/wizard" className="group flex flex-col gap-1.5 rounded-2xl border-2 border-accent-500 bg-white p-4 transition hover:shadow-md">
              <span className="badge-accent">おすすめ</span>
              <span className="text-base font-black text-navy-800">かんたん出品</span>
              <span className="text-xs leading-relaxed text-slate-500">質問に答えるだけで出品ページが完成。AIが相場の目安も出します。目安：約10分</span>
              <span className="mt-auto pt-1 text-sm font-black text-accent-600">かんたん出品を始める →</span>
            </Link>
            <Link href="/sell/omakase" className="group flex flex-col gap-1.5 rounded-2xl border border-slate-200 bg-white p-4 transition hover:shadow-md">
              <span className="text-base font-black text-navy-800">おまかせ出品</span>
              <span className="text-xs leading-relaxed text-slate-500">写真と情報を送るだけ。出品ページの作成はBUYMOのスタッフが行います。</span>
              <span className="mt-auto pt-1 text-sm font-black text-accent-600">おまかせで相談する →</span>
            </Link>
            <a href="#form" className="group flex flex-col gap-1.5 rounded-2xl border border-slate-200 bg-white p-4 transition hover:shadow-md">
              <span className="text-base font-black text-navy-800">自分で入力して出品</span>
              <span className="text-xs leading-relaxed text-slate-500">車の情報・写真・価格をすべて自分で入力します。慣れている方向け。目安：約20分</span>
              <span className="mt-auto pt-1 text-sm font-black text-accent-600">入力フォームへ ↓</span>
            </a>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Link href="/documents/pictures" className="rounded-xl bg-slate-50 px-4 py-3 text-sm hover:bg-slate-100">
              <b className="text-navy-800">出品の前に：売れやすい写真の撮り方</b>
              <span className="block text-xs text-slate-500">撮る角度を見本つきで案内します →</span>
            </Link>
            <Link href="/documents/necessary" className="rounded-xl bg-slate-50 px-4 py-3 text-sm hover:bg-slate-100">
              <b className="text-navy-800">出品の前に：必要な書類</b>
              <span className="block text-xs text-slate-500">車検証・自賠責・リサイクル券など →</span>
            </Link>
          </div>
        </section>
      )}

      {/* 安心・導線バー */}
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-navy-50 px-4 py-2.5 text-xs font-bold text-navy-700">
        <span>✓ 出品手数料無料</span>
        {!dealerId && <span>✓ 買取保証つき</span>}
        <span>✓ エスクロー決済で安全</span>
        <span>✓ 名義変更まで代行</span>
        <Link href="/listings/valuation" className="ml-auto text-accent-600 hover:underline">
          すぐ現金化したい方は「無料査定（買取）」→
        </Link>
        <Link href="/haisha" className="text-accent-600 hover:underline">
          廃車・事故車・不動車は「その場提示」買取→
        </Link>
      </div>

      <h2 id="form" className="h-accent mb-3 scroll-mt-24 text-lg font-black text-navy-800">{dealerId || carriedFrom ? '車両情報を入力' : '自分で入力して出品'}</h2>
      <Suspense>
        <ListingForm userId={user.id} initial={initial} initialImages={initialImages} fromAppraisalId={carriedFrom ? fromAppraisalId : undefined} dealerId={dealerId} />
      </Suspense>
    </div>
  );
}
