import { YenInput } from '@/components/YenInput';
import { yenOf } from '@/lib/yen';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Tag, CheckCircle2, XCircle, RefreshCw, Clock } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { formatYen, formatDate } from '@/lib/format';
import { sellerAcceptOffer, sellerRejectOffer, sellerCounterOffer, buyerAcceptCounter, buyerCancelOffer } from './actions';
import type { Offer } from '@/lib/types';

export const dynamic = 'force-dynamic';

const STATUS_LABEL: Record<string, { label: string; className: string }> = {
  pending:   { label: '返答待ち',   className: 'bg-amber-100 text-amber-700' },
  countered: { label: '反対提示中', className: 'bg-navy-100 text-navy-700' },
  accepted:  { label: '成立',       className: 'bg-emerald-100 text-emerald-700' },
  rejected:  { label: '拒否',       className: 'bg-red-100 text-red-700' },
  cancelled: { label: 'キャンセル', className: 'bg-slate-100 text-slate-500' },
  expired:   { label: '期限切れ',   className: 'bg-slate-100 text-slate-500' },
};

type OfferRow = Offer & {
  listings?: { id: string; title: string; maker: string; model: string; price: number } | null;
  buyer?:  { display_name: string } | null;
  seller?: { display_name: string } | null;
};

/** オファー額の定価比・値引き額を表示。 */
function OfferDelta({ amount, price }: { amount?: number | null; price?: number | null }) {
  if (!price || price <= 0 || !amount) return null;
  const pct = Math.round((amount / price) * 100);
  const diff = price - amount;
  return (
    <p className="mt-0.5 text-xs font-bold text-slate-500">
      定価の<span className="text-navy-600">{pct}%</span>
      {diff > 0 && <> ・ <span className="text-emerald-600">{formatYen(diff)} の値引き</span></>}
      {diff < 0 && <> ・ <span className="text-amber-600">定価より {formatYen(-diff)} 高い</span></>}
    </p>
  );
}

type SP = Promise<{ error?: string; kyc?: string }>;

/** 結果の案内つきで画面を開き直す。 */
function back(res: { error: string | null; needKyc?: boolean }): never {
  redirect(res.error ? `/dashboard/offers?error=${encodeURIComponent(res.error)}${res.needKyc ? '&kyc=1' : ''}` : '/dashboard/offers');
}

export default async function OffersPage({ searchParams }: { searchParams: SP }) {
  const { error: notice, kyc } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/dashboard/offers');

  const { data: rows } = await supabase
    .from('offers')
    .select('*, listings(id, title, maker, model, price)')
    .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`)
    .order('updated_at', { ascending: false });

  // offers の FK は auth.users 向きで profiles を埋め込めないため、表示名は別クエリで引いて合成する
  const rawRows = (rows ?? []) as unknown as OfferRow[];
  const profileIds = [...new Set(rawRows.flatMap((o) => [o.buyer_id, o.seller_id]).filter(Boolean))];
  const nameById = new Map<string, string>();
  if (profileIds.length > 0) {
    const { data: profs } = await supabase.from('profiles').select('id, display_name').in('id', profileIds);
    for (const p of (profs ?? []) as { id: string; display_name: string | null }[]) {
      if (p.display_name) nameById.set(p.id, p.display_name);
    }
  }
  const offers: OfferRow[] = rawRows.map((o) => ({
    ...o,
    buyer: { display_name: nameById.get(o.buyer_id) ?? '—' },
    seller: { display_name: nameById.get(o.seller_id) ?? '—' },
  }));
  // 期限を過ぎたものは「期限切れ」として見せる
  for (const o of offers) {
    const exp = (o as { expires_at?: string | null }).expires_at;
    if ((o.status === 'pending' || o.status === 'countered') && exp && new Date(exp) < new Date()) o.status = 'expired';
  }
  const received = offers.filter((o) => o.seller_id === user.id);
  const sent     = offers.filter((o) => o.buyer_id  === user.id);

  return (
    <div className="space-y-10">
      <h1 className="text-2xl font-black">オファー管理</h1>
      {notice && (
        <div className="-mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold text-amber-900">
          <p>{notice.slice(0, 200)}</p>
          {kyc && <Link href="/dashboard/kyc" className="mt-2 inline-block underline">本人確認へ進む</Link>}
        </div>
      )}

      {/* 受け取ったオファー（売主として） */}
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-black">
          <Tag className="h-5 w-5 text-navy-500" /> 受け取ったオファー（{received.length}件）
        </h2>
        {received.length === 0 ? (
          <div className="card p-8 text-center text-sm text-slate-500">受け取ったオファーはありません。</div>
        ) : (
          <ul className="space-y-4">
            {received.map((o) => {
              const info = STATUS_LABEL[o.status] ?? STATUS_LABEL.expired;
              return (
                <li key={o.id} className="card space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <Link href={`/listings/${o.listings?.id}`} className="font-bold hover:underline">
                        {o.listings?.title ?? '—'}
                      </Link>
                      <p className="text-xs text-slate-400">
                        定価 {formatYen(o.listings?.price ?? 0)} ・ 買主：{o.buyer?.display_name ?? '—'} ・ {formatDate(o.created_at)}
                      </p>
                    </div>
                    <span className={`badge ${info.className}`}>{info.label}</span>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-lg font-black text-navy-700">{formatYen(o.amount)}</p>
                    <OfferDelta amount={o.amount} price={o.listings?.price} />
                    {o.message && <p className="mt-1 text-sm text-slate-600">「{o.message}」</p>}
                  </div>

                  {o.status === 'pending' && (
                    <div className="space-y-3">
                      {/* 承認 */}
                      <form action={async () => {
                        'use server';
                        const res = await sellerAcceptOffer(o.id);
                        if (!res.error && res.escrowId) redirect(`/escrow/${res.escrowId}`);
                        back(res);
                      }}>
                        <button className="btn-accent w-full">
                          <CheckCircle2 className="h-4 w-4" /> このオファーを承認してエスクローへ
                        </button>
                      </form>

                      {/* 反対提示 */}
                      <form action={async (fd: FormData) => {
                        'use server';
                        const ca = yenOf(fd.get('counter_amount')) ?? 0;
                        const cm = String(fd.get('counter_message') ?? '');
                        back(await sellerCounterOffer(o.id, ca, cm));
                      }} className="space-y-2">
                        <div className="flex gap-2">
                          <YenInput
                            name="counter_amount"
                            min={1}
                            required
                            defaultValue={o.listings?.price ? Math.round((o.amount + o.listings.price) / 2) : o.amount}
                            className="input text-sm"
                            wrapClassName="min-w-0 flex-1"
                            placeholder="反対提示額（円）"
                          />
                          <button type="submit" className="btn-outline shrink-0 flex items-center gap-1 text-sm">
                            <RefreshCw className="h-3.5 w-3.5" /> 反対提示
                          </button>
                        </div>
                        <input
                          name="counter_message"
                          className="input text-sm"
                          placeholder="コメント（任意）"
                        />
                      </form>

                      {/* 拒否 */}
                      <form action={async () => {
                        'use server';
                        back(await sellerRejectOffer(o.id));
                      }}>
                        <button className="w-full text-center text-xs font-bold text-red-500 hover:underline">
                          <XCircle className="mr-1 inline h-3.5 w-3.5" /> 拒否する
                        </button>
                      </form>
                    </div>
                  )}

                  {o.status === 'accepted' && o.conversation_id && (
                    <Link href={`/messages/${o.conversation_id}`} className="btn-outline block text-center text-sm">
                      チャットを開く →
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 送ったオファー（買主として） */}
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-black">
          <Tag className="h-5 w-5 text-accent-600" /> 送ったオファー（{sent.length}件）
        </h2>
        {sent.length === 0 ? (
          <div className="card p-8 text-center text-sm text-slate-500">送ったオファーはありません。</div>
        ) : (
          <ul className="space-y-4">
            {sent.map((o) => {
              const info = STATUS_LABEL[o.status] ?? STATUS_LABEL.expired;
              return (
                <li key={o.id} className="card space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <Link href={`/listings/${o.listings?.id}`} className="font-bold hover:underline">
                        {o.listings?.title ?? '—'}
                      </Link>
                      <p className="text-xs text-slate-400">
                        売主：{o.seller?.display_name ?? '—'} ・ {formatDate(o.created_at)}
                      </p>
                    </div>
                    <span className={`badge ${info.className}`}>{info.label}</span>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-base font-bold text-navy-700">提示額：{formatYen(o.amount)}</p>
                    <OfferDelta amount={o.amount} price={o.listings?.price} />
                    {o.message && <p className="mt-0.5 text-sm text-slate-500">「{o.message}」</p>}
                  </div>

                  {/* 反対提示への対応 */}
                  {o.status === 'countered' && o.counter_amount && (
                    <div className="rounded-lg border border-navy-200 bg-navy-50 p-3 space-y-2">
                      <p className="text-sm font-bold text-navy-700">
                        売主からの提示：{formatYen(o.counter_amount)}
                      </p>
                      <OfferDelta amount={o.counter_amount} price={o.listings?.price} />
                      {o.counter_message && (
                        <p className="text-sm text-navy-600">「{o.counter_message}」</p>
                      )}
                      <div className="flex gap-2">
                        <form action={async () => {
                          'use server';
                          const res = await buyerAcceptCounter(o.id);
                          if (!res.error && res.escrowId) redirect(`/escrow/${res.escrowId}`);
                        back(res);
                        }} className="flex-1">
                          <button className="btn-accent w-full text-sm">
                            <CheckCircle2 className="h-3.5 w-3.5" /> 承諾してエスクローへ
                          </button>
                        </form>
                        <form action={async () => {
                          'use server';
                          back(await buyerCancelOffer(o.id));
                        }}>
                          <button className="btn-outline text-sm text-red-500 hover:bg-red-50">断る</button>
                        </form>
                      </div>
                    </div>
                  )}

                  {/* 保留中はキャンセル可 */}
                  {o.status === 'pending' && (
                    <form action={async () => {
                      'use server';
                      back(await buyerCancelOffer(o.id));
                    }}>
                      <button className="text-xs font-bold text-slate-400 hover:text-red-500 hover:underline">
                        <Clock className="mr-0.5 inline h-3 w-3" /> オファーを取り消す
                      </button>
                    </form>
                  )}

                  {o.status === 'accepted' && o.conversation_id && (
                    <Link href={`/messages/${o.conversation_id}`} className="btn-outline block text-center text-sm">
                      チャット・エスクローを開く →
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
