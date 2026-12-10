import { NextResponse } from 'next/server';
import { isAdminUser } from '@/lib/admin';
import { valuateHybrid } from '@/lib/valuation';
import {
  coerceValuationAiSettings, getValuationAiSettings, setValuationAiSettings, marketAiAvailable,
  lookupHaishaMarket, haishaOfferFromMarket,
} from '@/lib/valuation-ai';

// 概算査定のハイブリッド補正：設定の保存と、下書き設定での試算（管理画面 /admin/valuation-ai）。
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET() {
  if (!(await isAdminUser())) return NextResponse.json({ error: '権限がありません' }, { status: 403 });
  return NextResponse.json({ settings: await getValuationAiSettings(), aiOn: marketAiAvailable() });
}

export async function POST(req: Request) {
  if (!(await isAdminUser())) return NextResponse.json({ error: '権限がありません' }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as {
    action?: string; settings?: unknown;
    test?: { kind?: string; maker?: string; makerLabel?: string; model?: string; year?: number; mileageKm?: number; condition?: string; accident?: string; fresh?: boolean; carName?: string; run?: string; tableOffer?: number };
  };
  const settings = coerceValuationAiSettings(body.settings);

  if (body.action === 'save') {
    const r = await setValuationAiSettings(settings);
    return NextResponse.json(r.ok ? { ok: true, settings } : { ok: false, error: r.error ?? '保存に失敗しました' });
  }

  if (body.action === 'test') {
    const t = body.test ?? {};
    const started = Date.now();
    if (t.kind === 'haisha') {
      const carName = String(t.carName ?? '').trim();
      const tableOffer = Math.max(0, Math.round(Number(t.tableOffer) || 0));
      if (!carName) return NextResponse.json({ error: '車名を入れてください' }, { status: 400 });
      const look = await lookupHaishaMarket({ carName, run: t.run, dispIdx: 2, tableOffer }, t.fresh ? { ...settings, cacheDays: 0 } : settings, 55_000);
      if (look.status !== 'hit') return NextResponse.json({ ok: false, status: look.status, error: look.status === 'error' ? look.error : '時間内に終わりませんでした', ms: Date.now() - started });
      return NextResponse.json({ ok: true, kind: 'haisha', ms: Date.now() - started, cached: look.cached, estimate: look.estimate, tableOffer, offer: haishaOfferFromMarket(tableOffer, look.estimate, settings.haisha) });
    }
    const year = Number(t.year), mileageKm = Number(t.mileageKm);
    if (!t.maker || !Number.isFinite(year) || !Number.isFinite(mileageKm)) return NextResponse.json({ error: 'メーカー・年式・走行距離を入れてください' }, { status: 400 });
    const input = {
      maker: String(t.maker), model: t.model ? String(t.model).trim() : undefined, year, mileageKm,
      condition: String(t.condition ?? 'good'),
      accident: t.accident === 'repaired' ? ('repaired' as const) : ('none' as const),
    };
    // 試算は待ち時間の上限を長めにして最後まで調べる
    const out = await valuateHybrid(input, { makerLabel: t.makerLabel || undefined, settings, noCache: !!t.fresh, timeoutMs: 55_000 });
    const table = await valuateHybrid(input, { settings: { ...settings, enabled: false } });
    return NextResponse.json({
      ok: true, kind: 'kaitori', ms: Date.now() - started, correction: out.correction,
      shown: { lower: out.result.lower, upper: out.result.upper, est: out.result.est, retailEst: out.result.retailEst },
      tableOnly: { lower: table.result.lower, upper: table.result.upper, est: table.result.est, retailEst: table.result.retailEst },
    });
  }

  return NextResponse.json({ error: '不明な操作です' }, { status: 400 });
}
