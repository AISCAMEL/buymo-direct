// エスクロー手数料・名義変更代行の「いま有効な規定」と「DBの保存値」を返す（読み取りのみ・公開情報）。
// 料金は公開ページにも出している情報で、app_settings は公開読み取り（RLS: settings_public_read）。
// 本番反映の確認用：保存値（stored）に escrowFeeTiers / escrowFeeCampaign があるか、旧方式のキーが残っているか、
// アプリが実際に使う値（effective）を比べられる。書き込みは一切しない。
import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { mergePricingConfig, escrowFeeRuleOf } from '@/lib/pricing-config';
import { isEscrowFeeCampaignActive, escrowFeeRuleLabel, buyerEscrowFee, sellerEscrowFee, ESCROW_FEE_EXAMPLES } from '@/lib/escrow-fee';
import { titleServiceFee } from '@/lib/title-service';

export const dynamic = 'force-dynamic';

const KEYS = ['escrowFeeTiers', 'escrowFeeCampaign', 'escrowTiers', 'escrowFeeRate', 'escrowFeeCap', 'escrowFeePayer', 'directSaleFeeTiers', 'transferNormal', 'transferKei', 'garageProofFee'] as const;

export async function GET() {
  let stored: Record<string, unknown> | null = null;
  let storedRow = false;
  let readError: string | null = null;
  try {
    const { data, error } = await createServiceClient().from('app_settings').select('value, updated_at').eq('key', 'pricing').maybeSingle();
    if (error) readError = error.message;
    const v = (data as { value?: unknown; updated_at?: string | null } | null)?.value;
    storedRow = !!data;
    if (v && typeof v === 'object') {
      stored = {};
      for (const k of KEYS) if (k in (v as object)) stored[k] = (v as Record<string, unknown>)[k];
      stored.updated_at = (data as { updated_at?: string | null }).updated_at ?? null;
    }
  } catch (e) {
    readError = e instanceof Error ? e.message : 'read_failed';
  }
  const cfg = mergePricingConfig(stored as never);
  const rule = escrowFeeRuleOf(cfg);
  const now = new Date();
  return NextResponse.json(
    {
      now: now.toISOString(),
      stored: { row: storedRow, keys: stored, error: readError },
      effective: {
        escrowFeeTiers: cfg.escrowFeeTiers,
        escrowFeeCampaign: cfg.escrowFeeCampaign,
        campaignActive: isEscrowFeeCampaignActive(rule, now),
        label: escrowFeeRuleLabel(rule, now),
        examples: ESCROW_FEE_EXAMPLES.map((price) => ({ price, buyer: buyerEscrowFee(price, rule, true, now), seller: sellerEscrowFee(price, rule, true, false, now), dealerListingSeller: sellerEscrowFee(price, rule, true, true, now) })),
        title: { remote: titleServiceFee('remote', cfg), standard: titleServiceFee('standard', cfg), kei: titleServiceFee('kei', cfg), garageProofFee: cfg.garageProofFee, requiredWithEscrow: true },
        directSaleFeeTiers: cfg.directSaleFeeTiers,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
