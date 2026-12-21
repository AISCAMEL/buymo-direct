import { Tag, Sparkles, ShieldCheck, Handshake, Lock, Info } from 'lucide-react';
import { formatYen } from '@/lib/format';
import type { PriceLadder as Ladder } from '@/lib/price-ladder';

// AI査定の結果を「価格のはしご」で見せる。
//   ダイレクト販売（いちばん高い）＞ AI査定（基準・すぐ買取）＞ 買取保証（最低保証）、上に市場の販売相場（参考）。
// その下に、ダイレクト販売の受け取りイメージ（直接やりとり＝手数料0円の差益／エスクロー＝手数料を差し引き）。

function Bar({ label, sub, value, range, pct, tone, icon: Icon, badge }: {
  label: string; sub: string; value: number; range?: string; pct: number;
  tone: 'gold' | 'navy' | 'slate' | 'ghost'; icon: typeof Tag; badge?: string;
}) {
  const fill = {
    gold: 'bg-gold-500',
    navy: 'bg-navy-500',
    slate: 'bg-slate-400',
    ghost: 'border-2 border-dashed border-slate-300 bg-transparent',
  }[tone];
  return (
    <li className="grid gap-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="flex items-center gap-1.5 font-black text-navy-800">
          <Icon className="h-4 w-4 shrink-0 text-navy-500" />{label}
          {badge && <span className="rounded-full bg-gold-500 px-2 py-0.5 text-[10px] font-black text-navy-900">{badge}</span>}
        </span>
        <span className="whitespace-nowrap text-xl font-black tabular-nums text-navy-800">{range ?? formatYen(value)}</span>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${fill}`} style={{ width: `${Math.max(8, Math.min(100, pct))}%` }} />
      </div>
      <p className="text-xs text-slate-500">{sub}</p>
    </li>
  );
}

export function PriceLadder({ l, sellQuery }: { l: Ladder; sellQuery?: string }) {
  // 売り方を選んで出品へ（取引の方法を引き継ぐ）
  const sellHref = (deal: 'direct' | 'escrow') => `/sell?${sellQuery ? `${sellQuery}&` : ''}deal=${deal}`;
  const top = Math.max(l.market, l.direct, 1);
  const pct = (v: number) => (v / top) * 100;
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 p-4">
        <p className="mb-3 text-sm font-black text-navy-800">売り方で、受け取れる金額が変わります</p>
        <ul className="space-y-4">
          <Bar label="市場の販売相場（参考）" sub="販売店で売られている価格の目安です。" value={l.market} pct={pct(l.market)} tone="ghost" icon={Info} />
          <Bar label="ダイレクト販売" badge="いちばん高い" sub="BUYMOで買いたい人に直接売る目安。相場より少し安く出して、早く売れる価格を想定しています。" value={l.direct} pct={pct(l.direct)} tone="gold" icon={Tag} />
          <Bar label="AI査定（すぐ買取）" sub="BUYMOがすぐ買い取る場合の目安。手数料0円で、すぐ現金にできます。" value={l.ai} range={`${formatYen(l.aiLower)}〜${formatYen(l.aiUpper)}`} pct={pct(l.ai)} tone="navy" icon={Sparkles} />
          <Bar label="買取保証（最低保証）" sub="ダイレクト販売に出して30日売れなかったときに、BUYMOが買い取る目安です。" value={l.guarantee} pct={pct(l.guarantee)} tone="slate" icon={ShieldCheck} />
        </ul>
      </div>

      {/* ダイレクト販売の受け取りイメージ */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-gold-200 bg-gold-50 p-4">
          <p className="flex items-center gap-1.5 text-sm font-black text-navy-800"><Handshake className="h-4 w-4 text-navy-500" />直接やりとりで売る</p>
          <p className="mt-0.5 text-xs text-slate-600">買い手と直接やりとり。手数料は0円です。</p>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between gap-2"><dt className="text-slate-600">販売価格の目安</dt><dd className="font-bold tabular-nums">{formatYen(l.direct)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-slate-600">手数料</dt><dd className="font-bold tabular-nums">0円</dd></div>
            <div className="flex justify-between gap-2 border-t border-gold-200 pt-1"><dt className="font-black text-navy-800">受け取りの目安</dt><dd className="text-lg font-black tabular-nums text-navy-800">{formatYen(l.direct)}</dd></div>
          </dl>
          <p className="mt-2 rounded-lg bg-white px-3 py-1.5 text-center text-sm font-black text-navy-800">AI査定より <span className="text-accent-600">＋{formatYen(l.directGain)}</span></p>
          <a href={sellHref('direct')} className="btn-gold mt-3 w-full justify-center py-2.5 text-sm">直接やりとりで出品する（0円）</a>
        </div>
        <div className="rounded-xl border border-navy-200 bg-navy-50 p-4">
          <p className="flex items-center gap-1.5 text-sm font-black text-navy-800"><Lock className="h-4 w-4 text-navy-500" />エスクローで安心して売る</p>
          <p className="mt-0.5 text-xs text-slate-600">代金はBUYMOがいったんお預かり。名義変更まで見守ります。エスクロー手数料は買い手・売り手の双方から同額（車両価格に応じた定額・税込）で、売り手の分は受け取りから差し引きます。</p>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between gap-2"><dt className="text-slate-600">販売価格の目安</dt><dd className="font-bold tabular-nums">{formatYen(l.direct)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-slate-600">エスクロー手数料（売り手）</dt><dd className="font-bold tabular-nums">{l.escrowFee > 0 ? `−${formatYen(l.escrowFee)}` : '0円'}</dd></div>
            <div className="flex justify-between gap-2 border-t border-navy-200 pt-1"><dt className="font-black text-navy-800">受け取りの目安</dt><dd className="text-lg font-black tabular-nums text-navy-800">{formatYen(l.escrowNet)}</dd></div>
          </dl>
          <p className="mt-2 rounded-lg bg-white px-3 py-1.5 text-center text-sm font-black text-navy-800">AI査定より <span className="text-accent-600">{l.escrowGain >= 0 ? '＋' : '−'}{formatYen(Math.abs(l.escrowGain))}</span></p>
          <a href={sellHref('escrow')} className="btn-primary mt-3 w-full justify-center py-2.5 text-sm">エスクローで出品する</a>
        </div>
      </div>
      <p className="text-[11px] leading-relaxed text-slate-400">
        ※ ダイレクト販売は「直接やりとり（手数料0円）」と「エスクロー（買い手・売り手の双方に同額のエスクロー手数料・名義変更代行は必須で買い手負担）」から選べます。出品したあとでも変えられます。受け取りの目安は、ダイレクト販売の目安の価格で売れた場合の計算です。名義変更の代行を頼む場合は、別に代行料がかかります。
      </p>
    </div>
  );
}
