import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { formatDate } from '@/lib/format';
import { adminApproveKyc, adminRejectKyc } from '@/app/admin/actions';
import { KycAutoScoreButton } from '@/components/KycAutoScoreButton';

export const dynamic = 'force-dynamic';

const STATUS_LABEL: Record<string, string> = {
  unverified: '未申請',
  pending: '審査待ち',
  verified: '承認済み',
  rejected: '却下',
};
const STATUS_CLASS: Record<string, string> = {
  pending:  'bg-amber-100 text-amber-700',
  verified: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-red-100 text-red-700',
};

export default async function AdminKycPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireAdmin();
  const { error: notice } = await searchParams;

  const service = createServiceClient();
  const { data: docs, error: loadError } = await service
    .from('kyc_documents')
    .select('*')
    .order('submitted_at', { ascending: true });
  if (loadError) console.error('[admin/kyc] 書類の取得に失敗:', loadError.message);

  // kyc_documents は auth.users に紐づくため profiles を一緒に引けない。氏名・電話は別に取得して合わせる
  const ids = [...new Set(((docs ?? []) as any[]).map((d) => d.user_id))];
  const { data: profs } = ids.length
    ? await service.from('profiles').select('id, display_name, kyc_status, prefecture, created_at').in('id', ids)
    : { data: [] };
  const byId = new Map(((profs ?? []) as any[]).map((p) => [p.id, p]));
  const rows = ((docs ?? []) as any[]).map((d) => ({ ...d, profiles: byId.get(d.user_id) ?? null }));

  // 書類は非公開の保管場所にある。審査待ちの分だけ、10分で切れる閲覧用リンクを作る
  const rowsWithUrls = await Promise.all(
    rows.map(async (row) => {
      if (row.status !== 'pending') return { ...row, idSignedUrl: undefined, selfieSignedUrl: undefined };
      const { data: idUrl } = await service.storage
        .from('kyc-documents')
        .createSignedUrl(row.id_front_url, 600);
      const selfieUrl = row.selfie_url
        ? (await service.storage.from('kyc-documents').createSignedUrl(row.selfie_url, 600)).data
        : null;
      return { ...row, idSignedUrl: idUrl?.signedUrl, selfieSignedUrl: selfieUrl?.signedUrl };
    })
  );

  const pending = rowsWithUrls.filter((r) => r.status === 'pending');
  const others  = rowsWithUrls.filter((r) => r.status !== 'pending');

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-black">本人確認 審査キュー</h1>
      {(notice || loadError) && (
        <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-700">
          {loadError ? '書類の一覧を読み込めませんでした。時間をおいて開き直してください。' : notice}
        </p>
      )}
      <p className="text-sm text-slate-500">
        書類の氏名・有効期限・顔写真と、自撮りの顔が一致するかを目で確認してから承認してください。承認すると、購入・売却の手続きに進めるようになります。書類は本部だけが見られます。
      </p>

      {pending.length === 0 ? (
        <div className="card p-8 text-center text-sm text-slate-500">
          審査待ちの書類はありません。
        </div>
      ) : (
        <ul className="space-y-4">
          {pending.map((row) => (
            <li key={row.id} className="card space-y-4 p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-bold">{row.profiles?.display_name ?? '—'}</p>
                  <p className="text-xs text-slate-400">提出日：{formatDate(row.submitted_at)}</p>
                </div>
                <span className={`badge ${STATUS_CLASS[row.status]}`}>
                  {STATUS_LABEL[row.status]}
                </span>
              </div>

              {/* 書類プレビュー */}
              <div className="grid grid-cols-2 gap-3">
                {row.idSignedUrl && (
                  <div>
                    <p className="mb-1 text-xs font-bold text-slate-500">身分証</p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <a href={row.idSignedUrl} target="_blank" rel="noopener noreferrer">
                      <img
                        src={row.idSignedUrl}
                        alt="身分証"
                        className="h-32 w-full rounded-lg object-cover hover:opacity-80"
                      />
                    </a>
                  </div>
                )}
                {!row.selfie_url && <p className="rounded-lg bg-amber-50 p-3 text-xs font-bold text-amber-800">自撮りの提出がありません。書類だけで本人と確かめられないときは、理由を書いて差し戻してください。</p>}
                {row.selfieSignedUrl && (
                  <div>
                    <p className="mb-1 text-xs font-bold text-slate-500">自撮り</p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <a href={row.selfieSignedUrl} target="_blank" rel="noopener noreferrer">
                      <img
                        src={row.selfieSignedUrl}
                        alt="自撮り"
                        className="h-32 w-full rounded-lg object-cover hover:opacity-80"
                      />
                    </a>
                  </div>
                )}
              </div>

              {/* 参考情報（承認・却下はしない） */}
              <KycAutoScoreButton kycId={row.id} />

              {/* 承認 / 却下 */}
              <div className="flex flex-wrap gap-3">
                <form
                  action={async () => {
                    'use server';
                    await adminApproveKyc(row.user_id, row.id, row.submitted_at);
                  }}
                >
                  <button className="btn-accent px-5">承認する</button>
                </form>

                <form
                  action={async (fd: FormData) => {
                    'use server';
                    const note = String(fd.get('note') ?? '').trim();
                    await adminRejectKyc(row.user_id, row.id, row.submitted_at, note);
                  }}
                  className="flex flex-1 items-center gap-2"
                >
                  <input
                    name="note"
                    className="input flex-1 text-sm"
                    required
                    placeholder="差し戻す理由（ご本人に伝わります）"
                  />
                  <button className="btn-outline text-red-600 hover:bg-red-50">差し戻す</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      {others.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-black">処理済み</h2>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-left">ユーザー</th>
                  <th className="px-4 py-2 text-left">提出日</th>
                  <th className="px-4 py-2 text-left">審査日</th>
                  <th className="px-4 py-2 text-left">ステータス</th>
                  <th className="px-4 py-2 text-left">メモ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {others.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2 font-bold">{row.profiles?.display_name ?? '—'}</td>
                    <td className="px-4 py-2 text-slate-400">{formatDate(row.submitted_at)}</td>
                    <td className="px-4 py-2 text-slate-400">
                      {row.reviewed_at ? formatDate(row.reviewed_at) : '—'}
                    </td>
                    <td className="px-4 py-2">
                      <span className={`badge ${STATUS_CLASS[row.status] ?? ''}`}>
                        {STATUS_LABEL[row.status] ?? row.status}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-slate-500">{row.note ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
