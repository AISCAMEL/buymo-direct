import Link from 'next/link';
import Image from 'next/image';
import { ChevronRight } from 'lucide-react';
import { getPricingConfig } from '@/lib/settings';
import { escrowFeeRuleOf } from '@/lib/pricing-config';
import {
  ESCROW_CAMPAIGN_BANNER as B,
  ESCROW_CAMPAIGN_BANNER_END_MS,
  ESCROW_CAMPAIGN_BANNER_PHOTO as PHOTO,
  escrowCampaignBannerAriaLabel,
  shouldShowEscrowCampaignBanner,
} from '@/lib/escrow-campaign-banner';
import { HideAfter } from '@/components/HideAfter';

const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`;

/**
 * トップページのエスクロー手数料半額キャンペーンのバナー（全体が /escrow へのリンク）。
 * 表示条件は lib/escrow-campaign-banner.ts（設定ON・期間中・2027-03-31 23:59:59 JST まで・金額一致）。
 * 文字は写真に焼き込まず HTML で重ねる。ロゴは確定ロゴ（public/brand/buymo-logo.png）をそのまま使う。
 * - xl 未満（スマホ・タブレット・1279px までのPC）：写真を上（車とスタッフが見えるよう右寄せ）、文字と料金はその下の地色の上。重ならない。
 * - xl 以上（1280px〜のPC）：写真を高さいっぱい・右端そろえで丸ごと置き（左の余白はバナーの地色と同じ #DFAE09）、
 *   文字は写真の左余白の上に重ねる。
 * 地の色 #DFAE09 は写真の左余白の実測値（ESCROW_CAMPAIGN_BANNER_PHOTO.bg）。
 */
export async function EscrowCampaignHomeBanner({ className = '' }: { className?: string }) {
  const rule = escrowFeeRuleOf(await getPricingConfig());
  if (!shouldShowEscrowCampaignBanner(rule)) return null;
  const descId = 'escrow-campaign-banner-prices';

  return (
    <HideAfter until={ESCROW_CAMPAIGN_BANNER_END_MS}>
      <div className={className}>
        <Link
          href={B.href}
          aria-label={escrowCampaignBannerAriaLabel()}
          aria-describedby={descId}
          data-testid="escrow-campaign-home-banner"
          className="group relative block overflow-hidden rounded-[20px] bg-[#DFAE09] text-mustard-ink shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-navy-500 focus-visible:ring-offset-2"
        >
          {/* 背景写真（装飾なので alt は空。内容は文字とリンク名で伝える） */}
          <div
            aria-hidden="true"
            className="relative h-52 sm:h-64 md:h-80 lg:h-96 xl:absolute xl:inset-y-0 xl:right-0 xl:h-auto xl:aspect-[2000/848]"
          >
            <Image
              src={PHOTO.src}
              alt=""
              fill
              sizes="(max-width: 1279px) 100vw, 1400px"
              className="object-cover object-[92%_50%] transition duration-500 group-hover:scale-[1.02] xl:object-right"
            />
            {/* スマホ・タブレット：写真の下端を地の色へなじませる */}
            <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-b from-transparent to-[#DFAE09] xl:hidden" />
          </div>

          <div className="relative flex flex-col gap-2.5 px-5 pb-5 pt-1 sm:px-7 sm:pb-7 xl:w-[41%] xl:px-9 xl:py-8">
            <Image
              src="/brand/buymo-logo.png"
              alt="BUYMO"
              width={1089}
              height={559}
              sizes="96px"
              className="h-10 w-auto self-start sm:h-12"
            />
            <h2 className="text-xl font-black leading-snug sm:text-[26px]">
              {/* 「キャンペー／ン」のように途中で折れないよう、改行は「BUYMO Direct」の後だけにする */}
              {B.headingBrand} <span className="whitespace-nowrap">{B.headingRest}</span>
            </h2>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-black">
              <span className="rounded-full bg-navy-800 px-3 py-1 text-xs text-white sm:text-sm">{B.until}</span>
              <span className="text-lg sm:text-2xl">{B.subject}</span>
              <span className="text-4xl leading-none text-[#7A2905] sm:text-5xl">{B.half}</span>
            </p>

            <div id={descId}>
              <p className="mb-1.5 text-xs font-black sm:text-sm">{B.both}</p>
              <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4 xl:grid-cols-2">
                {B.tiers.map((t) => (
                  <li key={t.range} className="flex flex-col rounded-xl bg-white/95 px-2.5 py-2 shadow-sm sm:px-3">
                    <span className="text-[11px] font-bold leading-tight text-slate-600 sm:text-xs">{t.range}</span>
                    <span className="font-black leading-tight text-navy-800">
                      <span className="text-xs sm:text-sm">各</span>
                      <span className="text-lg sm:text-xl">{yen(t.fee)}</span>
                    </span>
                    <span className="text-[11px] leading-tight text-slate-600 sm:text-xs">
                      （通常<span className="line-through">{yen(t.regular)}</span>）
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-[11px] font-bold sm:text-xs">{B.note}</p>
            </div>

            <span
              aria-hidden="true"
              className="inline-flex items-center gap-1 self-start rounded-full bg-navy-800 px-5 py-2.5 text-sm font-black text-white transition group-hover:bg-navy-900"
            >
              詳しく見る <ChevronRight className="h-4 w-4" />
            </span>
          </div>
        </Link>
      </div>
    </HideAfter>
  );
}
