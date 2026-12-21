'use client';

import { YenInput, yenInputsOk } from '@/components/YenInput';
import { useMemo, useState } from 'react';
import { Save, Loader2, CheckCircle2, FlaskConical, RotateCcw } from 'lucide-react';
import type { ValuationAiSettings } from '@/lib/valuation-ai';

const MAKERS = ['トヨタ', 'レクサス', '日産', 'ホンダ', 'マツダ', 'スバル', 'スズキ', 'ダイハツ', '三菱', '輸入車', 'その他'];
const man = (n?: number | null) => (n == null ? '—' : `${Math.round(n / 10000).toLocaleString('ja-JP')}万円`);
const yen = (n?: number | null) => (n == null ? '—' : `${Math.round(n).toLocaleString('ja-JP')}円`);

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-2.5">
      <span className="text-sm font-bold text-navy-800">{label}</span>
      <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-accent-600' : 'bg-slate-300'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${on ? 'left-[22px]' : 'left-0.5'}`} />
      </button>
    </label>
  );
}

function Num({ label, value, onChange, step = 1, suffix, help }: { label: string; value: number; onChange: (v: number) => void; step?: number; suffix?: string; help?: string }) {
  return (
    <label className="block text-sm">
      <span className="font-bold text-navy-800">{label}</span>
      <span className="mt-1 flex items-center gap-2">
        <input type="number" step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="input w-full" />
        {suffix && <span className="shrink-0 text-xs text-slate-500">{suffix}</span>}
      </span>
      {help && <span className="mt-1 block text-xs text-slate-500">{help}</span>}
    </label>
  );
}

function Yen({ label, value, onChange, max, help }: { label: string; value: number; onChange: (v: number) => void; max?: number; help?: string }) {
  return (
    <label className="block text-sm">
      <span className="font-bold text-navy-800">{label}</span>
      <span className="mt-1 flex items-start gap-2">
        <YenInput value={value} max={max} required onChange={(v) => { if (v != null) onChange(v); }} wrapClassName="min-w-0 flex-1" />
        <span className="shrink-0 pt-3 text-xs text-slate-500">円</span>
      </span>
      {help && <span className="mt-1 block text-xs text-slate-500">{help}</span>}
    </label>
  );
}

type TestResult = {
  ok?: boolean; error?: string; ms?: number; kind?: string; status?: string;
  correction?: { applied: boolean; status: string; reason: string; tableRetail: number; marketMid?: number; confidence?: string; sources?: string[]; note?: string; error?: string };
  shown?: { lower: number; upper: number; est: number; retailEst: number };
  tableOnly?: { lower: number; upper: number; est: number; retailEst: number };
  estimate?: { retailLow: number; retailHigh: number; retailMid: number; confidence: string; samples: number; note: string; sources: string[] };
  tableOffer?: number; offer?: number; cached?: boolean;
};

export function AdminValuationAI({ initial, defaults, aiOn }: { initial: ValuationAiSettings; defaults: ValuationAiSettings; aiOn: boolean }) {
  const [s, setS] = useState<ValuationAiSettings>(initial);
  const [models, setModels] = useState(initial.volatileModels.join('\n'));
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const draft = useMemo(() => ({ ...s, volatileModels: models.split(/[\n,、]/).map((x) => x.trim()).filter(Boolean) }), [s, models]);
  const set = <K extends keyof ValuationAiSettings>(k: K, v: ValuationAiSettings[K]) => setS((x) => ({ ...x, [k]: v }));
  const setH = <K extends keyof ValuationAiSettings['haisha']>(k: K, v: ValuationAiSettings['haisha'][K]) => setS((x) => ({ ...x, haisha: { ...x.haisha, [k]: v } }));

  // 係数の見え方（例：相場200万円の車）
  const sampleRetail = 2_000_000;
  const sampleEst = Math.max(30000, Math.round((sampleRetail * s.coefficient - s.fixedCost) / 10000) * 10000);

  async function save() {
    if (!yenInputsOk()) return;
    setSaving(true); setErr(null);
    try {
      const res = await fetch('/api/admin/valuation-ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save', settings: draft }) });
      const d = await res.json();
      if (d.ok) { setSavedAt(Date.now()); setS(d.settings); setModels(d.settings.volatileModels.join('\n')); } else setErr(d.error ?? '保存に失敗しました');
    } catch { setErr('通信に失敗しました'); } finally { setSaving(false); }
  }

  // 試算
  const [t, setT] = useState({ kind: 'kaitori', maker: 'トヨタ', makerLabel: '', model: 'ハリアー', year: new Date().getFullYear() - 5, mileageKm: 50000, condition: 'good', accident: 'none', fresh: false, carName: 'ハイエース', run: 'nostart', tableOffer: 20000 });
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<TestResult | null>(null);
  async function runTest() {
    if (!yenInputsOk()) return;
    setBusy(true); setRes(null);
    try {
      const r = await fetch('/api/admin/valuation-ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'test', settings: draft, test: t }) });
      setRes(await r.json());
    } catch { setRes({ error: '通信に失敗しました' }); } finally { setBusy(false); }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="card space-y-4 p-5">
        <h2 className="text-base font-black text-navy-800">表示額の計算</h2>
        <Toggle on={s.enabled} onChange={(v) => set('enabled', v)} label="相場情報での補正を使う（オフなら価格表だけ）" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Num label="係数" value={s.coefficient} step={0.01} onChange={(v) => set('coefficient', v)} help="表示額 ＝ 相場の推定 × 係数 − 諸費用。0.83 が今までと同じ" />
          <Yen label="諸費用" value={s.fixedCost} max={2_000_000} onChange={(v) => set('fixedCost', v)} help="陸送・手続きなど1台あたりの費用" />
          <Num label="表示する幅" value={s.spreadPct} step={1} suffix="±%" onChange={(v) => set('spreadPct', v)} />
          <Num label="お客様を待たせる上限" value={s.timeoutMs / 1000} step={1} suffix="秒" onChange={(v) => set('timeoutMs', Math.round(v * 1000))} help="超えたら価格表の金額で表示（調査は裏で続け、次の同じ車から反映）" />
          <Num label="相場情報の保存期間" value={s.cacheDays} step={1} suffix="日" onChange={(v) => set('cacheDays', v)} />
        </div>
        <p className="rounded-lg bg-navy-50 px-3 py-2 text-sm text-navy-800">
          例：相場の推定が200万円の車 → 表示の目安 <b>{man(sampleEst * (1 - s.spreadPct / 100))}〜{man(sampleEst * (1 + s.spreadPct / 100))}</b>（中心 {man(sampleEst)}）
        </p>

        <h2 className="pt-2 text-base font-black text-navy-800">補正をかける条件</h2>
        <Toggle on={s.alwaysCorrect} onChange={(v) => set('alwaysCorrect', v)} label="すべての車種で補正する" />
        <Toggle on={s.correctImport} onChange={(v) => set('correctImport', v)} label="輸入車は補正する" />
        <Toggle on={s.correctUnlisted} onChange={(v) => set('correctUnlisted', v)} label="価格表にない車種（その他・自由入力）は補正する" />
        <Num label="出品相場と価格表のズレがこれ以上なら補正" value={s.deviationPct} step={5} suffix="%" onChange={(v) => set('deviationPct', v)} help="BUYMOの同条件の出品が3件以上あるときに判定" />
        <label className="block text-sm">
          <span className="font-bold text-navy-800">相場とズレやすい車種（車種名に含まれていれば補正）</span>
          <textarea value={models} onChange={(e) => setModels(e.target.value)} rows={6} className="input mt-1 w-full text-sm" />
          <button type="button" onClick={() => setModels(defaults.volatileModels.join('\n'))} className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-slate-600"><RotateCcw className="h-3 w-3" /> 既定に戻す</button>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Num label="補正後の下限（価格表の何倍）" value={s.minRatio} step={0.05} onChange={(v) => set('minRatio', v)} />
          <Num label="補正後の上限（価格表の何倍）" value={s.maxRatio} step={0.1} onChange={(v) => set('maxRatio', v)} />
        </div>

        <h2 className="pt-2 text-base font-black text-navy-800">廃車LP（車名が入力されたときだけ）</h2>
        <Toggle on={s.haisha.enabled} onChange={(v) => setH('enabled', v)} label="車種の需要（部品・海外）で上乗せする" />
        <div className="grid gap-3 sm:grid-cols-3">
          <Num label="係数" value={s.haisha.coefficient} step={0.01} onChange={(v) => setH('coefficient', v)} />
          <Yen label="諸費用" value={s.haisha.fixedCost} max={1_000_000} onChange={(v) => setH('fixedCost', v)} />
          <Yen label="上乗せの上限" value={s.haisha.maxUplift} max={3_000_000} onChange={(v) => setH('maxUplift', v)} />
        </div>
        <p className="text-xs text-slate-500">廃車は価格表のその場提示額より下げません。相場の推定 × 係数 − 諸費用 が上回るときだけ、上限までの範囲で上乗せします。</p>

        <div className="flex items-center gap-3">
          <button type="button" onClick={save} disabled={saving} className="btn btn-primary inline-flex items-center gap-2">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} 保存する
          </button>
          {savedAt && <span className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700"><CheckCircle2 className="h-4 w-4" /> 保存しました（すぐ反映）</span>}
          {err && <span className="text-sm font-bold text-red-600">{err}</span>}
        </div>
      </div>

      <div className="card space-y-3 p-5">
        <h2 className="flex items-center gap-2 text-base font-black text-navy-800"><FlaskConical className="h-5 w-5" /> 試算（左の下書き設定で計算・保存はしません）</h2>
        {!aiOn && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Claude APIキーが未設定のため、補正は動きません（価格表の金額だけ表示されます）。</p>}
        <div className="flex gap-2">
          {(['kaitori', 'haisha'] as const).map((k) => (
            <button key={k} type="button" onClick={() => setT({ ...t, kind: k })} className={`rounded-lg px-3 py-1.5 text-sm font-bold ${t.kind === k ? 'bg-navy-700 text-white' : 'bg-slate-100 text-slate-600'}`}>{k === 'kaitori' ? '買取' : '廃車'}</button>
          ))}
        </div>
        {t.kind === 'kaitori' ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-sm"><span className="font-bold">価格表の区分</span><select className="input mt-1 w-full" value={t.maker} onChange={(e) => setT({ ...t, maker: e.target.value })}>{MAKERS.map((m) => <option key={m}>{m}</option>)}</select></label>
            <label className="text-sm"><span className="font-bold">メーカー名（輸入車・その他のとき）</span><input className="input mt-1 w-full" value={t.makerLabel} onChange={(e) => setT({ ...t, makerLabel: e.target.value })} placeholder="例：BMW" /></label>
            <label className="text-sm"><span className="font-bold">車種</span><input className="input mt-1 w-full" value={t.model} onChange={(e) => setT({ ...t, model: e.target.value })} /></label>
            <label className="text-sm"><span className="font-bold">年式</span><input type="number" className="input mt-1 w-full" value={t.year} onChange={(e) => setT({ ...t, year: Number(e.target.value) })} /></label>
            <label className="text-sm"><span className="font-bold">走行距離（km）</span><input type="number" step={1000} className="input mt-1 w-full" value={t.mileageKm} onChange={(e) => setT({ ...t, mileageKm: Number(e.target.value) })} /></label>
            <label className="text-sm"><span className="font-bold">状態</span><select className="input mt-1 w-full" value={t.condition} onChange={(e) => setT({ ...t, condition: e.target.value })}><option value="excellent">とても良い</option><option value="good">普通</option><option value="fair">傷・不具合あり</option></select></label>
            <label className="text-sm"><span className="font-bold">修復歴</span><select className="input mt-1 w-full" value={t.accident} onChange={(e) => setT({ ...t, accident: e.target.value })}><option value="none">なし</option><option value="repaired">あり</option></select></label>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-sm"><span className="font-bold">車名</span><input className="input mt-1 w-full" value={t.carName} onChange={(e) => setT({ ...t, carName: e.target.value })} /></label>
            <label className="text-sm"><span className="font-bold">状態</span><select className="input mt-1 w-full" value={t.run} onChange={(e) => setT({ ...t, run: e.target.value })}><option value="nostart">エンジンがかからない</option><option value="norun">かかるが走れない</option><option value="run">自走できる</option><option value="accident">事故で大きく損傷</option></select></label>
            <label className="text-sm"><span className="font-bold">価格表のその場提示額（円）</span><YenInput wrapClassName="mt-1" required value={t.tableOffer} onChange={(v) => { if (v != null) setT({ ...t, tableOffer: v }); }} /></label>
          </div>
        )}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={t.fresh} onChange={(e) => setT({ ...t, fresh: e.target.checked })} /> 保存済みの相場を使わずに調べ直す</label>
        <button type="button" onClick={runTest} disabled={busy} className="btn btn-accent inline-flex items-center gap-2">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FlaskConical className="h-4 w-4" />} {busy ? '調べています（10〜40秒）…' : '試算する'}
        </button>

        {res && (
          <div className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
            {res.error && <p className="font-bold text-red-600">{res.error}</p>}
            {res.kind === 'kaitori' && res.shown && res.tableOnly && res.correction && (
              <>
                <p><b>補正：</b>{res.correction.applied ? `あり（${res.correction.status === 'cached' ? '保存済みの相場' : '今回調べた相場'}）` : `なし（${res.correction.status === 'error' ? `失敗：${res.correction.error}` : res.correction.reason}）`}</p>
                <p className="text-slate-600">理由：{res.correction.reason}</p>
                <table className="w-full text-left">
                  <thead><tr className="text-xs text-slate-500"><th></th><th>相場の推定</th><th>表示の目安</th></tr></thead>
                  <tbody>
                    <tr><th className="py-1">価格表だけ</th><td>{man(res.tableOnly.retailEst)}</td><td>{man(res.tableOnly.lower)}〜{man(res.tableOnly.upper)}</td></tr>
                    <tr className="font-bold text-navy-800"><th className="py-1">補正後（お客様に表示）</th><td>{man(res.shown.retailEst)}</td><td>{man(res.shown.lower)}〜{man(res.shown.upper)}</td></tr>
                  </tbody>
                </table>
                {res.correction.marketMid != null && <p>調べた相場の中央値：{man(res.correction.marketMid)}（確からしさ：{res.correction.confidence}）</p>}
                {res.correction.note && <p className="text-slate-600">根拠：{res.correction.note}</p>}
              </>
            )}
            {res.kind === 'haisha' && res.estimate && (
              <>
                <p>今の状態での買取相場：{yen(res.estimate.retailLow)}〜{yen(res.estimate.retailHigh)}（中央値 {yen(res.estimate.retailMid)}・確からしさ {res.estimate.confidence}{res.cached ? '・保存済み' : ''}）</p>
                <p className="font-bold text-navy-800">その場提示額：価格表 {yen(res.tableOffer)} → 補正後 {yen(res.offer)}</p>
                {res.estimate.note && <p className="text-slate-600">根拠：{res.estimate.note}</p>}
              </>
            )}
            {(res.correction?.sources ?? res.estimate?.sources ?? []).length > 0 && (
              <div>
                <p className="text-xs font-bold text-slate-500">参照したページ</p>
                <ul className="list-disc pl-5 text-xs">
                  {(res.correction?.sources ?? res.estimate?.sources ?? []).map((u) => <li key={u}><a className="text-navy-600 underline break-all" href={u} target="_blank" rel="noopener noreferrer">{u}</a></li>)}
                </ul>
              </div>
            )}
            {res.ms != null && <p className="text-xs text-slate-400">かかった時間：{(res.ms / 1000).toFixed(1)}秒</p>}
          </div>
        )}
      </div>
    </div>
  );
}
