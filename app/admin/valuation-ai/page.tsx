import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { getValuationAiSettings, marketAiAvailable, DEFAULT_VALUATION_AI_SETTINGS, type MarketEstimate } from '@/lib/valuation-ai';
import { AdminValuationAI } from '@/components/AdminValuationAI';
import { Calculator, AlertTriangle } from 'lucide-react';

export const dynamic = 'force-dynamic';

type Row = { key: string; kind: string; result: MarketEstimate; created_at: string };

export default async function AdminValuationAiPage() {
  await requireAdmin();
  const aiOn = marketAiAvailable();
  const settings = await getValuationAiSettings();
  let rows: Row[] = [];
  let tableReady = true;
  try {
    const { data, error } = await createServiceClient().from('market_estimates').select('key, kind, result, created_at').order('created_at', { ascending: false }).limit(30);
    if (error) tableReady = false;
    rows = (data ?? []) as Row[];
  } catch { tableReady = false; }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black"><Calculator className="h-6 w-6 text-accent-600" /> 概算査定の相場補正</h1>
        <p className="text-sm text-slate-500">
          買取LP・ジャンル別LP・廃車LPの「かんたん査定」は、価格表の計算を土台にしています。相場とズレやすい車・価格表にない車だけ、
          Claude が検索した相場情報で補正します。表示額は「相場の推定 × 係数 − 諸費用」で、幅（目安）で表示し、確定額は担当者が確認してご案内します。
          保存するとすぐ反映されます。
        </p>
      </div>
      {!aiOn && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>Vercel の環境変数に <span className="font-mono font-bold">ANTHROPIC_API_KEY</span>（Claude APIキー）がないため、補正は動きません。いまは価格表の金額だけを表示しています。</p>
        </div>
      )}
      {!tableReady && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>相場情報を保存する表（market_estimates）がまだありません。<a className="font-bold underline" href="/admin/migrations">データベースの更新</a>で未適用の分（20240806_market_estimates.sql）を適用してください。適用するまでは毎回調べ直すため、時間切れで価格表の金額になることが増えます。</p>
        </div>
      )}
      <AdminValuationAI initial={settings} defaults={DEFAULT_VALUATION_AI_SETTINGS} aiOn={aiOn} />
      <div className="card p-5">
        <h2 className="mb-2 text-base font-black text-navy-800">最近調べた相場（新しい順・30件）</h2>
        {rows.length === 0 ? <p className="text-sm text-slate-500">まだありません。</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-500"><tr><th className="py-1">日時</th><th>種別</th><th>条件</th><th>相場（中央値）</th><th>確からしさ</th><th>根拠</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-t border-slate-100 align-top">
                    <td className="py-1.5 whitespace-nowrap">{new Date(r.created_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}</td>
                    <td>{r.kind === 'haisha' ? '廃車' : '買取'}</td>
                    <td className="font-mono text-xs">{r.key}</td>
                    <td className="whitespace-nowrap">{Math.round((r.result?.retailMid ?? 0) / 10000).toLocaleString('ja-JP')}万円</td>
                    <td>{r.result?.confidence}</td>
                    <td className="text-xs text-slate-600">{r.result?.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
