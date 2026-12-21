'use client';

import { useRef, useState } from 'react';
import { Upload, Download, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { IMPORT_MAX } from '@/lib/listing-import';
import { importListings, type ImportResult } from './actions';

const TEMPLATE = [
  'タイトル,メーカー,モデル,年式,走行距離(km),価格(円),ボディタイプ,ミッション,燃料,カラー,都道府県,修復歴(0/1),説明',
  '"トヨタ プリウス 2020年 走行3万km 車検2年",トヨタ,プリウス,2020,30000,1500000,セダン,CVT,ハイブリッド,パールホワイト,東京都,0,"非喫煙 ワンオーナー"',
].join('\r\n');

export default function ImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [results, setResults] = useState<ImportResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false); // 二度押しで同じCSVを2回送らない

  async function onImport() {
    if (!file || busy.current) return;
    busy.current = true;
    setImporting(true);
    setResults(null);
    setError(null);
    try {
      const res = await importListings(await file.text());
      if (res.error) setError(res.error);
      else setResults(res.results);
    } catch {
      setError('取り込みが途中で止まった可能性があります。出品管理で登録済みの車を確認してから、同じCSVをもう一度取り込んでください（登録済みの車は二重に登録されません）。');
    } finally {
      busy.current = false;
      setImporting(false);
    }
  }

  const ok = results?.filter((r) => r.ok).length ?? 0;
  const ng = results?.filter((r) => !r.ok).length ?? 0;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-black">一括出品（CSV インポート）</h1>

      <div className="card space-y-4 p-5">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold text-slate-700">① テンプレートをダウンロード</p>
          <a
            href={`data:text/csv;charset=utf-8,﻿${encodeURIComponent(TEMPLATE)}`}
            download="import-template.csv"
            className="btn-outline flex items-center gap-1 text-sm"
          >
            <Download className="h-4 w-4" /> テンプレート
          </a>
        </div>
        <hr className="border-slate-100" />
        <p className="text-sm font-bold text-slate-700">② CSV ファイルを選択してインポート</p>
        <div className="flex gap-3">
          <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-lg border-2 border-dashed border-slate-300 px-4 py-3 text-sm text-slate-500 hover:bg-slate-50">
            <Upload className="h-4 w-4 shrink-0" />
            {file ? file.name : 'CSVファイルを選択'}
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <button onClick={onImport} disabled={!file || importing} className="btn-accent shrink-0 disabled:opacity-50">
            {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : 'インポート'}
          </button>
        </div>

        <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
          <p className="font-bold">注意事項</p>
          <ul className="mt-1 list-inside list-disc space-y-0.5">
            <li>1回のインポートは最大{IMPORT_MAX}台まで</li>
            <li>都道府県は「東京都」「大阪府」など正式名称で記入</li>
            <li>インポートした出品はすぐに「公開中」になります（価格が相場から極端に安い場合などは、本部が確認するまで非公開）</li>
            <li>電話番号・メールなどの連絡先は、自動で伏せ字になります</li>
            <li>すでに登録した同じ車は取り込まれません</li>
          </ul>
        </div>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-bold text-red-700">{error}</p>}

      {results && (
        <div className="card p-5 space-y-3">
          <p className="font-bold">
            インポート完了：
            <span className="text-emerald-600"> {ok}件成功 </span>
            {ng > 0 && <span className="text-red-500"> {ng}件失敗</span>}
          </p>
          <ul className="max-h-80 overflow-y-auto divide-y divide-slate-100 text-sm">
            {results.map((r) => (
              <li key={r.row} className={`flex items-start gap-2 py-2 ${r.ok ? '' : 'text-red-600'}`}>
                {r.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />}
                <span>{r.row}台目：{r.title}{(r.error ?? r.note) && ` — ${r.error ?? r.note}`}</span>
              </li>
            ))}
          </ul>
          <a href="/dashboard/listings" className="btn-accent block text-center text-sm">出品管理へ →</a>
        </div>
      )}
    </div>
  );
}
