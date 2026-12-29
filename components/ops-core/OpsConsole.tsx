'use client';
// 申込・事業者区分・課金台帳・契約・口コミ・会計・通知・設定をひとつにまとめた運営画面。
// mode="sandbox"：社内テスト（ブラウザ内だけ。本番DBに書かない・通知を送らない）
// mode="live"：本番（管理者だけ。/api/ops 経由）
import { mailErrorJa } from '@/lib/email-error';
import { YenInput } from '@/components/YenInput';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Snapshot } from '@/lib/ops-core/rpc';
import {
  APPLICATION_KIND_LABEL, CHANNEL_LABEL, CONTRACT_STATUS_LABEL, CONTRACT_TYPE_LABEL, NOTIFY_STATUS_LABEL, PARTNER_CLASS_LABEL,
  REVIEW_STATUS_LABEL, SCREENING_LABEL, nextStatuses, statusLabel,
  type ContractType, type Screening,
} from '@/lib/ops-core/types';
import { PERMISSION_LABEL, monthOf } from '@/lib/ops-core/service';
import { liveCaller, sandboxCaller, sha256Hex, type Caller } from './caller';

type Tab = 'apps' | 'partners' | 'ledger' | 'contracts' | 'reviews' | 'accounting' | 'notify' | 'settings';
const TABS: { key: Tab; label: string }[] = [
  { key: 'apps', label: '申込' }, { key: 'partners', label: '事業者区分' }, { key: 'ledger', label: '課金台帳' },
  { key: 'contracts', label: '契約' }, { key: 'reviews', label: '口コミ' }, { key: 'accounting', label: '会計' },
  { key: 'notify', label: '通知' }, { key: 'settings', label: '設定' },
];
const LEDGER_KIND: Record<string, string> = { charge: '課金', excluded: '課金なし', adjustment: '取消・調整' };
const fmt = (s: string | null | undefined) => (s ? new Date(s).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const yen = (n: number | null | undefined) => (n == null ? '未確定' : `${n.toLocaleString('ja-JP')}円`);

const btn = 'inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-50';
const btnMain = `${btn} bg-navy-700 text-white hover:bg-navy-800`;
const btnSub = `${btn} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`;
const input = 'w-full min-w-0 rounded-lg border border-slate-300 px-2 py-1.5 text-sm';
const card = 'rounded-xl border border-slate-200 bg-white p-4';
const th = 'whitespace-nowrap px-2 py-1.5 text-left text-xs font-semibold text-slate-500';
const td = 'px-2 py-1.5 align-top text-sm';

function Pill({ children, tone = 'slate' }: { children: React.ReactNode; tone?: 'slate' | 'green' | 'amber' | 'red' | 'blue' }) {
  const c = { slate: 'bg-slate-100 text-slate-700', green: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-800', red: 'bg-red-50 text-red-700', blue: 'bg-sky-50 text-sky-800' }[tone];
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${c}`}>{children}</span>;
}
const Undecided = () => <Pill tone="amber">未確定</Pill>;

function Table({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full min-w-[560px] bg-white">
        <thead className="bg-slate-50"><tr>{head.map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
      {empty ? <p className="p-3 text-sm text-slate-500">まだありません。</p> : null}
    </div>
  );
}

export function OpsConsole({ mode }: { mode: 'sandbox' | 'live' }) {
  const call: Caller = useMemo(() => (mode === 'sandbox' ? sandboxCaller() : liveCaller()), [mode]);
  const [tab, setTab] = useState<Tab>('apps');
  const [month, setMonth] = useState(() => monthOf(new Date()));
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try { setSnap((await call('snapshot', { month })) as Snapshot); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
  }, [call, month]);
  useEffect(() => { void reload(); }, [reload]);

  const run = async (method: string, args: Record<string, unknown>, done: string) => {
    setBusy(true); setMsg(null);
    try { const r = await call(method, args); await reload(); setMsg({ ok: true, text: done }); return r; }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); return null; }
    finally { setBusy(false); }
  };
  const download = async (method: 'ledgerCsv' | 'journalCsv', name: string) => {
    const csv = (await call(method, { month })) as string;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `${name}_${month}.csv`; a.click(); URL.revokeObjectURL(url);
  };

  if (!snap) return <p className="text-sm text-slate-500">読み込み中…</p>;
  const partnerName = (id: string | null) => snap.partners.find((p) => p.id === id)?.name ?? '—';
  const appOf = (id: string | null) => snap.applications.find((a) => a.id === id);

  return (
    <div className="space-y-4">
      <div className={`rounded-xl px-4 py-3 text-sm ${mode === 'sandbox' ? 'bg-sky-50 text-sky-900' : 'bg-slate-100 text-slate-800'}`}>
        {mode === 'sandbox'
          ? 'テストモードです。データはこのブラウザの中だけに保存され、本番のデータベースには書き込みません。通知は送らずに「テスト」として記録します。'
          : snap.mode === 'live' ? '本番の運営画面です。おまかせ出品の状況を変えると、お客様へのお知らせメールが実際に送信されます。買取査定の状況を変えてもお客様へは送りません（査定額のご案内は「査定依頼」の画面から送ります。（受付時の通知は既存の受付の仕組みが送るため、ここでは送りません）。' : '本番の運営画面です。通知は現在テストモード（送らずに記録だけ）です。環境変数 OPS_NOTIFY_MODE の設定で止めています。'}
      </div>

      {snap.undecided.length ? (
        <details className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <summary className="cursor-pointer font-semibold">未確定の項目（{snap.undecided.length}件）：設定で後から変更できます</summary>
          <ul className="mt-2 space-y-1">{snap.undecided.map((u) => <li key={u.key}><b>{u.label}</b>：{u.note}</li>)}</ul>
        </details>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <nav className="flex flex-wrap gap-1" aria-label="運営メニュー">
          {TABS.map((t) => (
            <button key={t.key} type="button" onClick={() => setTab(t.key)} aria-pressed={tab === t.key}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${tab === t.key ? 'bg-navy-700 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'}`}>{t.label}</button>
          ))}
        </nav>
        <label className="ml-auto flex items-center gap-1 text-sm text-slate-600">対象月
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1 text-sm" />
        </label>
        {mode === 'sandbox' ? <button type="button" className={btnSub} disabled={busy} onClick={() => run('reset', {}, 'テストデータを初期状態に戻しました')}>テストデータを初期化</button> : null}
      </div>

      {msg ? <p role="status" className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{msg.text}</p> : null}

      {tab === 'apps' && <AppsTab mode={mode} snap={snap} busy={busy} run={run} partnerName={partnerName} />}
      {tab === 'partners' && <PartnersTab snap={snap} busy={busy} run={run} />}
      {tab === 'ledger' && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold">問い合わせ課金台帳（{month}）</h2>
            <span className="text-sm text-slate-600">単価：{snap.settings.inquiry_unit_price == null ? <Undecided /> : yen(snap.settings.inquiry_unit_price)}</span>
            <div className="ml-auto flex flex-wrap gap-2">
              <button type="button" className={btnSub} disabled={busy || snap.settings.inquiry_unit_price == null} onClick={() => run('applyUnitPrice', { month }, '未確定の記録に今の単価を入れました')}>未確定の記録に単価を入れる</button>
              <button type="button" className={btnSub} onClick={() => download('ledgerCsv', '問い合わせ課金台帳')}>CSVを書き出す</button>
            </div>
          </div>
          <p className="text-sm text-slate-600">申込の担当店をBUYMO掲載店に決めたときだけ記録します（車両への問い合わせチャット・見積相談・店舗への相談は、まだこの台帳に入りません）。同じ問い合わせは1回だけ、重複・テスト・上限超えは「課金なし」として残します。取り消しは記録を消さず、打ち消しの記録を足します。</p>
          <Table head={['事業者', '課金', '課金なし', '取消', '差し引き件数', '金額（税抜）']} empty={!snap.monthly.length}>
            {snap.monthly.map((m) => (
              <tr key={m.partner_id}><td className={td}>{m.partner_name}</td><td className={td}>{m.charges}</td><td className={td}>{m.excluded}</td><td className={td}>{m.adjustments}</td><td className={td}>{m.net_count}</td><td className={`${td} whitespace-nowrap`}>{m.amount == null ? <Undecided /> : yen(m.amount)}</td></tr>
            ))}
          </Table>
          <Table head={['日時', '事業者', '種類', '金額', '理由', '操作']} empty={!snap.ledger.filter((l) => l.month === month).length}>
            {snap.ledger.filter((l) => l.month === month).map((l) => {
              const reversed = snap.ledger.some((x) => x.reverses_id === l.id);
              return (
                <tr key={l.id}>
                  <td className={`${td} whitespace-nowrap`}>{fmt(l.created_at)}</td><td className={td}>{partnerName(l.partner_id)}</td>
                  <td className={td}><Pill tone={l.kind === 'charge' ? 'blue' : l.kind === 'adjustment' ? 'amber' : 'slate'}>{LEDGER_KIND[l.kind]}</Pill></td>
                  <td className={`${td} whitespace-nowrap`}>{l.amount == null && l.kind !== 'excluded' ? <Undecided /> : l.kind === 'excluded' ? '—' : yen(l.amount)}</td>
                  <td className={td}>{l.reason}</td>
                  <td className={td}>{l.kind === 'charge' && !reversed ? (
                    <button type="button" className={btnSub} disabled={busy} onClick={() => { const r = prompt('取り消す理由（例：連絡先が不通）'); if (r) void run('adjust', { id: l.id, reason: r }, '取消の記録を足しました'); }}>取り消す</button>
                  ) : reversed ? <span className="text-xs text-slate-500">取消済み</span> : null}</td>
                </tr>
              );
            })}
          </Table>
        </section>
      )}
      {tab === 'contracts' && <ContractsTab snap={snap} busy={busy} run={run} mode={mode} partnerName={partnerName} appOf={appOf} />}
      {tab === 'reviews' && <ReviewsTab snap={snap} busy={busy} run={run} partnerName={partnerName} />}
      {tab === 'accounting' && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold">会計（{month}・仕訳の案）</h2>
            <button type="button" className={`${btnSub} ml-auto`} onClick={() => download('journalCsv', '仕訳')}>CSVを書き出す</button>
          </div>
          <p className="text-sm text-slate-600">課金台帳から作る仕訳の案です。勘定科目は税理士の確認前の案で、設定から変えられます。{snap.journal.unpriced ? `単価が未確定の${snap.journal.unpriced}件は仕訳に入れていません。` : ''}</p>
          <dl className="grid grid-cols-3 gap-2 text-sm">
            {[['税抜', snap.journal.totals.net], ['消費税', snap.journal.totals.tax], ['税込', snap.journal.totals.gross]].map(([k, v]) => (
              <div key={k as string} className={card}><dt className="text-xs text-slate-500">{k}</dt><dd className="mt-1 font-bold tabular-nums">{yen(v as number)}</dd></div>
            ))}
          </dl>
          <Table head={['日付', '借方', '貸方', '税抜', '消費税', '取引先', '摘要']} empty={!snap.journal.lines.length}>
            {snap.journal.lines.map((l) => (
              <tr key={l.ref}><td className={`${td} whitespace-nowrap`}>{l.date}</td><td className={td}>{l.debit}</td><td className={td}>{l.credit}</td><td className={`${td} tabular-nums`}>{l.net.toLocaleString()}</td><td className={`${td} tabular-nums`}>{l.tax.toLocaleString()}</td><td className={td}>{l.partner}</td><td className={td}>{l.memo}</td></tr>
            ))}
          </Table>
        </section>
      )}
      {tab === 'notify' && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold">通知（送信予定と送信履歴）</h2>
            <button type="button" className={`${btnMain} ml-auto`} disabled={busy} onClick={() => run('dispatch', {}, '送信待ちの通知を処理しました')}>送信待ちを処理する</button>
          </div>
          <p className="text-sm text-slate-600">申込の受付と状況の変更で通知を作ります。テストモードとテストデータは送らずに記録だけ残します。同じ通知は二重に作りません。</p>
          <Table head={['作成', '宛先', '内容', '状態']} empty={!snap.notifications.length}>
            {snap.notifications.map((n) => (
              <tr key={n.id}>
                <td className={`${td} whitespace-nowrap`}>{fmt(n.created_at)}</td>
                <td className={td}><span className="whitespace-nowrap">{CHANNEL_LABEL[n.channel]}</span><div className="break-all text-xs text-slate-500">{n.to_address ?? '—'}</div></td>
                <td className={td}><div className="font-medium">{n.subject}</div><details><summary className="cursor-pointer text-xs text-slate-500">本文</summary><pre className="whitespace-pre-wrap text-xs">{n.body}</pre></details></td>
                <td className={td}><Pill tone={n.status === 'sent' ? 'green' : n.status === 'failed' ? 'red' : n.status === 'test' ? 'blue' : 'slate'}>{NOTIFY_STATUS_LABEL[n.status]}</Pill>{n.last_error ? <div className="mt-1 text-xs text-slate-500">{mailErrorJa(n.last_error)}</div> : null}</td>
              </tr>
            ))}
          </Table>
        </section>
      )}
      {tab === 'settings' && <SettingsTab snap={snap} busy={busy} run={run} />}
    </div>
  );
}

type Run = (method: string, args: Record<string, unknown>, done: string) => Promise<unknown>;
type P = { snap: Snapshot; busy: boolean; run: Run };

function AppsTab({ snap, busy, run, partnerName, mode }: P & { mode: 'sandbox' | 'live'; partnerName: (id: string | null) => string }) {
  const [kind, setKind] = useState<'all' | 'kaitori' | 'omakase'>('all');
  const receivers = snap.partners.filter((p) => p.perms.includes('receive_inquiries'));
  const apps = snap.applications.filter((a) => kind === 'all' || a.kind === kind);
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-bold">申込管理</h2>
        {(['all', 'kaitori', 'omakase'] as const).map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)} className={`rounded-full px-3 py-1 text-xs font-semibold ${kind === k ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700'}`}>{k === 'all' ? 'すべて' : APPLICATION_KIND_LABEL[k]}</button>
        ))}
      </div>
      {!apps.length ? <p className="text-sm text-slate-500">まだありません。</p> : null}
      <ul className="space-y-3">
        {apps.map((a) => {
          const events = snap.appEvents.filter((e) => e.application_id === a.id);
          return (
            <li key={a.id} className={card}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-500">No.{a.no}</span>
                <Pill tone={a.kind === 'omakase' ? 'blue' : 'slate'}>{APPLICATION_KIND_LABEL[a.kind]}</Pill>
                <Pill tone="green">{statusLabel(a.kind, a.status)}</Pill>
                {a.is_test ? <Pill tone="amber">テストデータ</Pill> : null}
                <span className="ml-auto text-xs text-slate-500">{fmt(a.created_at)}</span>
              </div>
              <p className="mt-2 font-semibold">{a.name}</p>
              <p className="text-sm text-slate-600">{a.vehicle.maker} {a.vehicle.model}{a.vehicle.year ? `（${a.vehicle.year}年）` : ''}{a.vehicle.mileage_km ? ` ${a.vehicle.mileage_km.toLocaleString()}km` : ''}{a.prefecture ? `／${a.prefecture}` : ''}</p>
              {a.kind === 'omakase' && (a.detail.timing || a.detail.wish) ? <p className="text-sm text-slate-600">売りたい時期：{a.detail.timing || '—'}{a.detail.wish ? `／ご希望：${a.detail.wish}` : ''}</p> : null}
              <p className="text-sm text-slate-600">担当店：{partnerName(a.partner_id)}</p>
              {a.kind === 'omakase' && mode === 'live' ? <p className="text-sm"><a href={`/admin/omakase/${a.id}`} className="font-semibold text-sky-800 underline">会員・受付・出品を確認する</a></p> : null}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {nextStatuses(a.kind, a.status).map((s) => (
                  <button key={s} type="button" className={btnSub} disabled={busy} onClick={() => run('setApplicationStatus', { id: a.id, to: s }, `「${statusLabel(a.kind, s)}」にしました（お知らせの結果は「通知」タブ）`)}>{statusLabel(a.kind, s)}へ</button>
                ))}
                {receivers.length ? (
                  <select className="min-w-0 max-w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" defaultValue="" disabled={busy}
                    onChange={(e) => { const v = e.target.value; e.target.value = ''; if (v) void run('sendToPartner', { id: a.id, partnerId: v }, '担当店を記録しました（事業者への通知は送っていません。別途ご連絡ください）'); }}>
                    <option value="">担当店を決める（記録のみ・通知なし）…</option>
                    {receivers.map((p) => <option key={p.id} value={p.id}>{p.name}（{PARTNER_CLASS_LABEL[p.cls]}）</option>)}
                  </select>
                ) : null}
              </div>
              {events.length ? (
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer text-xs text-slate-500">履歴（{events.length}）</summary>
                  <ul className="mt-1 space-y-0.5 text-xs text-slate-600">{events.map((e) => <li key={e.id}>{fmt(e.at)} {e.from_status ? `${statusLabel(a.kind, e.from_status)} → ` : ''}{statusLabel(a.kind, e.to_status)}（{e.actor}）{e.note ? `：${e.note}` : ''}</li>)}</ul>
                </details>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function PartnersTab({ snap, busy, run }: P) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'shop' | 'individual' | 'direct'>('shop');
  return (
    <section className="space-y-3">
      <h2 className="text-base font-bold">事業者区分</h2>
      <p className="text-sm text-slate-600">区分は手で選ばず、審査の結果と締結済みの契約から決まります。掲載店の料金表への同意で「BUYMO掲載店」、加盟店契約で「BUYMO加盟店」になります。外部の販売店・買取店は掲載店として扱い、加盟店とは混ぜません。</p>
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; void run('createPartner', { name, kind: kind === 'individual' ? 'individual' : 'shop', is_direct: kind === 'direct' }, '登録しました').then(() => setName('')); }}>
        <input className={`${input} max-w-xs flex-1`} placeholder="事業者名" value={name} onChange={(e) => setName(e.target.value)} aria-label="事業者名" />
        <select className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="種類">
          <option value="shop">販売店・買取店</option><option value="direct">直営</option><option value="individual">個人</option>
        </select>
        <button className={btnMain} disabled={busy}>登録</button>
      </form>
      <ul className="grid gap-3 md:grid-cols-2">
        {snap.partners.map((p) => (
          <li key={p.id} className={card}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{p.name}</span>
              <Pill tone={p.cls === 'registered' ? 'slate' : 'blue'}>{PARTNER_CLASS_LABEL[p.cls]}</Pill>
              <Pill tone={p.screening === 'approved' ? 'green' : p.screening === 'suspended' || p.screening === 'rejected' ? 'red' : 'amber'}>{SCREENING_LABEL[p.screening]}</Pill>
            </div>
            <p className="mt-2 text-xs text-slate-500">できること</p>
            <p className="text-sm">{p.perms.length ? p.perms.map((x) => PERMISSION_LABEL[x]).join('・') : 'なし'}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(['approved', 'suspended', 'rejected'] as Screening[]).filter((s) => s !== p.screening).map((s) => (
                <button key={s} type="button" className={btnSub} disabled={busy} onClick={() => run('setScreening', { id: p.id, screening: s }, `${SCREENING_LABEL[s]}にしました`)}>{SCREENING_LABEL[s]}にする</button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ContractsTab({ snap, busy, run, mode, partnerName, appOf }: P & { mode: 'sandbox' | 'live'; partnerName: (id: string | null) => string; appOf: (id: string | null) => Snapshot['applications'][number] | undefined }) {
  const [type, setType] = useState<ContractType>('listing_fee_consent');
  const [party, setParty] = useState('');
  const forApp = type === 'kaitori_sale' || type === 'omakase_listing';
  const parties = forApp ? snap.applications.map((a) => ({ id: a.id, label: `No.${a.no} ${a.name}` })) : snap.partners.filter((p) => p.kind === 'shop').map((p) => ({ id: p.id, label: p.name }));
  const sign = async (id: string, file: File) => {
    const sha256 = await sha256Hex(file);
    let path = `テスト保管/${file.name}`;
    if (mode === 'live') {
      const fd = new FormData(); fd.append('file', file); fd.append('contract_id', id);
      const r = await fetch('/api/ops/contract-doc', { method: 'POST', body: fd });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; path?: string; sha256?: string; error?: string };
      if (!r.ok || !j.ok || !j.path) { alert(j.error || '書面を保存できませんでした'); return; }
      path = j.path;
    }
    await run('markSigned', { id, name: file.name, sha256, path }, '締結済みにしました（書面とハッシュを記録）');
  };
  return (
    <section className="space-y-3">
      <h2 className="text-base font-bold">契約</h2>
      <p className="text-sm text-slate-600">電子契約は<a className="underline" href="/admin/contracts">「電子契約」の画面</a>で作って送ります。ここは、紙などで交わした契約書（PDFなど）をアップロードして記録するところです。契約書の版：<b>{snap.settings.contract_template_version}</b>{/未確定|draft/.test(snap.settings.contract_template_version) ? <> <Undecided /></> : null}</p>
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (party) void run('createContract', { type, party_type: forApp ? 'application' : 'partner', party_id: party }, '契約の下書きを作りました'); }}>
        <select className="min-w-0 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" value={type} onChange={(e) => { setType(e.target.value as ContractType); setParty(''); }} aria-label="契約の種類">
          {(Object.keys(CONTRACT_TYPE_LABEL) as ContractType[]).map((k) => <option key={k} value={k}>{CONTRACT_TYPE_LABEL[k]}</option>)}
        </select>
        <select className="min-w-0 max-w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" value={party} onChange={(e) => setParty(e.target.value)} aria-label="相手">
          <option value="">相手を選ぶ…</option>{parties.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <button className={btnMain} disabled={busy || !party}>下書きを作る</button>
      </form>
      {!snap.contracts.length ? <p className="text-sm text-slate-500">まだありません。</p> : null}
      <ul className="space-y-3">
        {snap.contracts.map((k) => {
          const who = k.party_type === 'partner' ? partnerName(k.party_id) : (() => { const a = appOf(k.party_id); return a ? `No.${a.no} ${a.name}` : '—'; })();
          const ev = snap.contractEvents.filter((e) => e.contract_id === k.id);
          return (
            <li key={k.id} className={card}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{CONTRACT_TYPE_LABEL[k.type]}</span>
                <Pill tone={k.status === 'signed' ? 'green' : k.status === 'sent' ? 'amber' : k.status === 'draft' ? 'slate' : 'red'}>{CONTRACT_STATUS_LABEL[k.status]}</Pill>
                <span className="text-sm text-slate-600">{who}</span>
              </div>
              {k.document_name ? <p className="mt-1 break-all text-xs text-slate-500">書面：{k.document_name}（SHA-256 {k.document_sha256?.slice(0, 12)}…）</p> : null}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {k.status === 'draft' ? <button type="button" className={btnSub} disabled={busy} onClick={() => run('sendContract', { id: k.id }, '署名待ちにしました')}>署名依頼を出した</button> : null}
                {k.status === 'sent' ? (
                  <label className={`${btnMain} cursor-pointer`}>署名済み書面を登録
                    <input type="file" accept=".pdf,image/*" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void sign(k.id, f); }} />
                  </label>
                ) : null}
                {k.status === 'sent' ? <button type="button" className={btnSub} disabled={busy} onClick={() => run('declineContract', { id: k.id, note: '相手が辞退' }, '辞退にしました')}>辞退</button> : null}
                {k.status === 'draft' || k.status === 'sent' ? <button type="button" className={btnSub} disabled={busy} onClick={() => run('cancelContract', { id: k.id, note: '取消' }, '取消にしました')}>取消</button> : null}
              </div>
              {ev.length ? <details className="mt-2"><summary className="cursor-pointer text-xs text-slate-500">履歴（{ev.length}）</summary><ul className="mt-1 text-xs text-slate-600">{ev.map((e) => <li key={e.id}>{fmt(e.at)} {CONTRACT_STATUS_LABEL[e.to_status as keyof typeof CONTRACT_STATUS_LABEL] ?? e.to_status}（{e.actor}）{e.note ? `：${e.note}` : ''}</li>)}</ul></details> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ReviewsTab({ snap, busy, run, partnerName }: P & { partnerName: (id: string | null) => string }) {
  const done = snap.applications.filter((a) => a.status === 'completed' && a.partner_id && !snap.reviews.some((r) => r.application_id === a.id));
  const [app, setApp] = useState(''); const [rating, setRating] = useState('5'); const [body, setBody] = useState(''); const [author, setAuthor] = useState('');
  return (
    <section className="space-y-3">
      <h2 className="text-base font-bold">口コミ</h2>
      <p className="text-sm text-slate-600">取引が完了したお客様の口コミだけを受け付けます。公開前に必ず確認し、非公開・掲載しない場合は理由を残します。口コミの見返りに特典を渡す運用は、法務確認が済むまで行いません。</p>
      <details className={card}>
        <summary className="cursor-pointer text-sm font-semibold">お客様から届いた口コミを登録する</summary>
        {!done.length ? <p className="mt-2 text-sm text-slate-500">完了した取引で、まだ口コミがないものはありません。</p> : (
          <form className="mt-2 grid gap-2" onSubmit={(e) => { e.preventDefault(); void run('submitReview', { application_id: app, rating: Number(rating), body, author_name: author }, '口コミを登録しました（審査待ち）').then((r) => { if (r) { setBody(''); setApp(''); } }); }}>
            <select className={input} value={app} onChange={(e) => setApp(e.target.value)} aria-label="取引"><option value="">取引を選ぶ…</option>{done.map((a) => <option key={a.id} value={a.id}>No.{a.no} {a.name}（{partnerName(a.partner_id)}）</option>)}</select>
            <div className="flex gap-2"><select className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" value={rating} onChange={(e) => setRating(e.target.value)} aria-label="評価">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)}</option>)}</select>
              <input className={input} placeholder="お名前（表示名）" value={author} onChange={(e) => setAuthor(e.target.value)} aria-label="お名前" /></div>
            <textarea className={input} rows={3} placeholder="口コミの本文" value={body} onChange={(e) => setBody(e.target.value)} aria-label="本文" />
            <button className={`${btnMain} justify-self-start`} disabled={busy || !app}>登録</button>
          </form>
        )}
      </details>
      {!snap.reviews.length ? <p className="text-sm text-slate-500">まだありません。</p> : null}
      <ul className="space-y-3">
        {snap.reviews.map((r) => (
          <li key={r.id} className={card}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-amber-500" aria-label={`評価${r.rating}`}>{'★'.repeat(r.rating)}<span className="text-slate-300">{'★'.repeat(5 - r.rating)}</span></span>
              <Pill tone={r.status === 'published' ? 'green' : r.status === 'pending' ? 'amber' : 'slate'}>{REVIEW_STATUS_LABEL[r.status]}</Pill>
              <span className="text-sm text-slate-600">{partnerName(r.partner_id)}／{r.author_name || '匿名'}</span>
            </div>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm">{r.body}</p>
            {r.flags.length ? <p className="mt-1 text-xs text-amber-800">確認：{r.flags.join('・')}</p> : null}
            {r.moderation_note ? <p className="mt-1 text-xs text-slate-500">理由：{r.moderation_note}</p> : null}
            {r.reply ? <p className="mt-2 rounded-lg bg-slate-50 p-2 text-sm"><span className="text-xs text-slate-500">お店からの返信：</span>{r.reply}</p> : null}
            <div className="mt-2 flex flex-wrap gap-2">
              {r.status !== 'published' ? <button type="button" className={btnSub} disabled={busy} onClick={() => run('moderateReview', { id: r.id, status: 'published', note: '' }, '公開しました')}>公開する</button> : null}
              {r.status !== 'hidden' ? <button type="button" className={btnSub} disabled={busy} onClick={() => { const n = prompt('非公開にする理由'); if (n) void run('moderateReview', { id: r.id, status: 'hidden', note: n }, '非公開にしました'); }}>非公開にする</button> : null}
              {r.status === 'pending' ? <button type="button" className={btnSub} disabled={busy} onClick={() => { const n = prompt('掲載しない理由'); if (n) void run('moderateReview', { id: r.id, status: 'rejected', note: n }, '掲載しないにしました'); }}>掲載しない</button> : null}
              {!r.reply ? <button type="button" className={btnSub} disabled={busy} onClick={() => { const t = prompt('返信（500文字まで・1回だけ）'); if (t) void run('replyReview', { id: r.id, reply: t }, '返信しました'); }}>返信する</button> : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SettingsTab({ snap, busy, run }: P) {
  const s = snap.settings;
  const [f, setF] = useState<Record<string, string>>({
    inquiry_unit_price: s.inquiry_unit_price?.toString() ?? '', monthly_cap: s.monthly_cap?.toString() ?? '', duplicate_days: String(s.duplicate_days),
    tax_rate_pct: String(Math.round(s.tax_rate * 1000) / 10), contract_template_version: s.contract_template_version, contract_provider: s.contract_provider,
    acc_receivable: s.accounts.receivable, acc_revenue: s.accounts.revenue, acc_tax: s.accounts.tax,
  });
  const field = (k: string, label: string, hint?: string, type = 'text') => (
    <label key={k} className="grid gap-1 text-sm"><span className="font-semibold">{label}</span>
      <input className={input} type={type} inputMode={type === 'number' ? 'numeric' : undefined} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
      {hint ? <span className="text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
  return (
    <section className="space-y-3">
      <h2 className="text-base font-bold">設定</h2>
      <p className="text-sm text-slate-600">未確定のものは空欄のままにしてください。空欄の間は「未確定」と表示し、請求・仕訳に金額を出しません。変更しても過去の台帳の記録は変わりません。</p>
      <form className="grid gap-3 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void run('saveSettings', { form: f }, '設定を保存しました'); }}>
        <label className="grid content-start gap-1 text-sm"><span className="font-semibold">問い合わせ1件の単価（税抜・円）</span>
          <YenInput className={input} max={1_000_000} value={f.inquiry_unit_price === '' ? null : Number(f.inquiry_unit_price)} onChange={(v) => setF({ ...f, inquiry_unit_price: v == null ? '' : String(v) })} />
          <span className="text-xs text-slate-500">空欄＝未確定</span>
        </label>
        {field('monthly_cap', '月の課金上限（件）', '空欄＝上限なし（未確定）', 'number')}
        {field('duplicate_days', '重複とみなす日数', '同じ電話番号・メールからの問い合わせをこの日数内は課金しない', 'number')}
        {field('tax_rate_pct', '消費税率（%）', undefined, 'number')}
        {field('contract_template_version', '契約書の版', '法務の確認が済んだら版の名前を変える')}
        <label className="grid gap-1 text-sm"><span className="font-semibold">電子契約サービス</span>
          <select className={input} value={f.contract_provider} onChange={(e) => setF({ ...f, contract_provider: e.target.value })}><option value="manual">BUYMOの電子契約／紙の契約書を記録</option></select>
          <span className="text-xs text-slate-500">外部のサービスは使わず、「電子契約」の画面で送ります</span>
        </label>
        {field('acc_receivable', '勘定科目：売掛金', '税理士の確認前の案')}
        {field('acc_revenue', '勘定科目：売上')}
        {field('acc_tax', '勘定科目：消費税')}
        <div className="md:col-span-2"><button className={btnMain} disabled={busy}>保存</button></div>
      </form>
    </section>
  );
}
