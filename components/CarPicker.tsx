'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { CAR_CATALOG, normalizeSearch } from '@/lib/car-catalog';

// かんたん査定のメーカー・車種選び（サイトの査定ページ用）。車種カタログは LP と共通（lib/car-catalog.ts）。
// 車種名・メーカー名で探す → メーカー → 車種（人気の順）。一覧にない車種は自由入力。
export type CarPick = { maker: string; model: string; otherModel: boolean };

const DOMESTIC = CAR_CATALOG.filter((m) => m.o === 'd');
const IMPORTS = CAR_CATALOG.filter((m) => m.o === 'i');

export function CarPicker({ value, onChange, extraModels = [] }: { value: CarPick; onChange: (v: CarPick) => void; extraModels?: string[] }) {
  const [q, setQ] = useState('');
  const row = CAR_CATALOG.find((m) => m.n === value.maker);
  const models = useMemo(() => {
    const base = row ? row.m.map((r) => r[0]) : [];
    return [...base, ...extraModels.filter((x) => x !== 'その他' && !base.includes(x))];
  }, [row, extraModels]);

  const hits = useMemo(() => {
    const n = normalizeSearch(q);
    if (!n) return [];
    const out: { maker: string; model?: string; score: number }[] = [];
    CAR_CATALOG.forEach((mk, mi) => {
      const ms = normalizeSearch(`${mk.n} ${mk.a ?? ''}`).indexOf(n);
      if (ms >= 0) out.push({ maker: mk.n, score: (ms === 0 ? 0 : 3) + mi / 1000 });
      mk.m.forEach((r, ri) => {
        const i = normalizeSearch(`${r[0]} ${r[4] ?? ''}`).indexOf(n);
        if (i >= 0) out.push({ maker: mk.n, model: r[0], score: (i === 0 ? 1 : 4) + mi / 1000 + ri / 100000 });
      });
    });
    return out.sort((a, b) => a.score - b.score).slice(0, 10);
  }, [q]);

  return (
    <div className="space-y-3">
      <div>
        <label className="label" htmlFor="car-find">車種名・メーカー名で探す</label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input id="car-find" type="search" className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="例：プリウス、ランクル、ベンツ" autoComplete="off" />
        </div>
        {q && (
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {hits.length === 0 && <p className="text-sm text-slate-500">見つかりませんでした。下から選ぶか、車種の「その他（一覧にない）」で入力できます。</p>}
            {hits.map((h) => (
              <button key={`${h.maker}|${h.model ?? ''}`} type="button"
                onClick={() => { onChange({ maker: h.maker, model: h.model ?? '', otherModel: false }); setQ(''); }}
                className="rounded-xl border border-accent-300 bg-accent-50 px-3 py-2 text-left">
                <span className="block text-[11px] font-bold text-slate-500">{h.maker}</span>
                <span className="block text-sm font-black text-navy-800">{h.model ?? '車種を選ぶ'}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">メーカー *</label>
          <select required className="input" value={value.maker} onChange={(e) => onChange({ maker: e.target.value, model: '', otherModel: false })}>
            <option value="">選択してください</option>
            <optgroup label="国産">{DOMESTIC.map((m) => <option key={m.n} value={m.n}>{m.n}</option>)}</optgroup>
            <optgroup label="輸入">{IMPORTS.map((m) => <option key={m.n} value={m.n}>{m.n}</option>)}</optgroup>
            <option value="その他">その他のメーカー</option>
            {value.maker && !row && value.maker !== 'その他' && <option value={value.maker}>{value.maker}</option>}
          </select>
        </div>
        <div>
          <label className="label">車名（車種）</label>
          <select className="input" value={value.otherModel ? '__other__' : value.model} disabled={!value.maker}
            onChange={(e) => {
              const v = e.target.value;
              onChange(v === '__other__' ? { ...value, model: '', otherModel: true } : { ...value, model: v, otherModel: false });
            }}>
            <option value="">{value.maker ? '選択してください（人気の順）' : '先にメーカーを選択'}</option>
            {models.map((m) => <option key={m} value={m}>{m}</option>)}
            {value.model && !value.otherModel && !models.includes(value.model) && <option value={value.model}>{value.model}</option>}
            {value.maker && <option value="__other__">その他（一覧にない）</option>}
          </select>
          {value.otherModel && (
            <input type="text" className="input mt-2" value={value.model} onChange={(e) => onChange({ ...value, model: e.target.value })} placeholder="車名を入力" autoComplete="off" />
          )}
        </div>
      </div>
    </div>
  );
}
