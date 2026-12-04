import { createServiceClient } from '@/lib/supabase/service';
import { formatDate } from '@/lib/format';
import { testReason } from '@/lib/test-cleanup';
import { deleteTestAccounts } from './actions';

export const dynamic = 'force-dynamic';

type Row = { id: string; email: string; name: string | null; role: string | null; created_at: string; reason: string | null; counts: Record<string, number> };

const MSG: Record<string, string> = {
  confirm: '確認の欄に「削除する」と入力してください。',
  none: '削除するアカウントを選んでください。',
};

export default async function AdminCleanupPage({ searchParams }: { searchParams: Promise<{ q?: string; done?: string; failed?: string; skipped?: string; err?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? '').trim().toLowerCase();
  const svc = createServiceClient();

  const { data: list } = await svc.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const users = (list?.users ?? []) as { id: string; email?: string | null; created_at: string }[];
  const { data: profs } = await svc.from('profiles').select('id, display_name, role');
  const pmap = new Map(((profs ?? []) as { id: string; display_name: string | null; role: string | null }[]).map((p) => [p.id, p]));

  const picked = users
    .map((u) => {
      const p = pmap.get(u.id);
      return { id: u.id, email: u.email ?? '', name: p?.display_name ?? null, role: p?.role ?? null, created_at: u.created_at, reason: testReason(u.email, p?.display_name) };
    })
    .filter((u) => u.role !== 'admin')
    .filter((u) => (q ? u.email.toLowerCase().includes(q) || (u.name ?? '').toLowerCase().includes(q) : !!u.reason))
    .slice(0, 100);

  // それぞれのデータの量（消す前に何が消えるか分かるように）
  const count = async (table: string, col: string, id: string) => {
    try {
      const { count: c } = await svc.from(table).select('*', { count: 'exact', head: true }).eq(col, id);
      return c ?? 0;
    } catch { return 0; }
  };
  const rows: Row[] = await Promise.all(picked.map(async (u) => ({
    ...u,
    counts: {
      出品: await count('listings', 'seller_id', u.id),
      案件: await count('cases', 'user_id', u.id),
      査定依頼: await count('appraisal_requests', 'user_id', u.id),
      取引: (await count('escrow_transactions', 'buyer_id', u.id)) + (await count('escrow_transactions', 'seller_id', u.id)),
      加盟店: await count('dealers', 'owner_id', u.id),
    },
  })));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-black">テスト・デモの掃除</h1>
        <p className="mt-1 text-sm text-slate-600">
          デモで入れたデータや、テストのためにお客様・加盟店になりきって作ったアカウントを、データごと削除します。
          本部（管理者）のアカウントは一覧に出ず、消すこともできません。
        </p>
      </div>

      {sp.done && (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800">
          {sp.done}件のアカウントをデータごと削除しました。
          {Number(sp.failed) > 0 && ` ${sp.failed}件は削除できませんでした（もう一度お試しください）。`}
          {Number(sp.skipped) > 0 && ` ${sp.skipped}件は本部のアカウントのため残しました。`}
        </p>
      )}
      {sp.err && MSG[sp.err] && <p className="rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{MSG[sp.err]}</p>}

      <form className="flex flex-wrap gap-2" action="/admin/cleanup">
        <input name="q" defaultValue={sp.q ?? ''} className="input max-w-sm flex-1" placeholder="メールアドレスか名前で探す（例：buymocars+）" />
        <button className="btn-outline">探す</button>
        {q && <a href="/admin/cleanup" className="btn-outline">テスト・デモの候補に戻す</a>}
      </form>
      <p className="text-xs text-slate-500">
        {q
          ? `「${sp.q}」に当てはまるアカウント（本物のお客様が混ざっていないか、よく確認してください）`
          : 'メールが @buymo-demo.jp、+test などの別名、test・demo を含むもの、名前に「テスト」「デモ」が入っているものを候補にしています。ほかのテスト用アカウントは、上の欄で探してください。'}
      </p>

      {rows.length === 0 ? (
        <div className="card p-8 text-center text-sm text-slate-500">{q ? '当てはまるアカウントはありません。' : 'テスト・デモのアカウントは見つかりませんでした。'}</div>
      ) : (
        <form action={deleteTestAccounts} className="space-y-4">
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr><th className="p-3">消す</th><th className="p-3">アカウント</th><th className="p-3">テストと判断した理由</th><th className="p-3">データ</th><th className="p-3">作成日</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="p-3">
                      <input type="hidden" name="all_uid" value={r.id} />
                      <input type="checkbox" name="uid" value={r.id} defaultChecked={!!r.reason && !q} aria-label={`${r.email}を削除`} />
                    </td>
                    <td className="p-3"><b className="block">{r.name ?? '（名前なし）'}</b><span className="text-xs text-slate-500">{r.email}</span></td>
                    <td className="p-3 text-xs text-slate-600">{r.reason ?? '検索で表示'}</td>
                    <td className="p-3 text-xs text-slate-600">
                      {Object.entries(r.counts).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join('・') || 'なし'}
                    </td>
                    <td className="p-3 text-xs text-slate-500">{formatDate(r.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-4">
            <p className="text-sm font-bold text-red-800">アカウントを、データごと削除します。元には戻せません。</p>
            <p className="mt-1 text-xs text-red-700">そのアカウントの出品・案件・査定依頼・取引・メッセージ・加盟店（オークション・在庫を含む）・紹介なども消えます。</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label htmlFor="confirm" className="text-sm font-bold">確認のため「削除する」と入力</label>
              <input id="confirm" name="confirm" className="input w-40" autoComplete="off" />
              <button name="mode" value="checked" className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700">チェックしたものを削除</button>
              <button name="mode" value="all" className="rounded-lg border-2 border-red-600 bg-white px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-100">表示中の{rows.length}件をすべて削除</button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
