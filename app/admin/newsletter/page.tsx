import Link from 'next/link';
import { requireAdmin } from '@/lib/admin';
import { PendingSubmitButton } from '@/components/admin/PendingSubmitButton';
import { formatDateTime } from '@/lib/format';
import { NEWSLETTER_CATEGORIES, categoryLabel, renderNewsletterHtml } from '@/lib/newsletter/core';
import { getCampaign, listCampaigns, listSubscribers, newsletterSiteUrl } from '@/lib/newsletter/server';
import {
  createNewsletterDraft,
  deleteNewsletterDraft,
  saveNewsletterDraft,
  sendNewsletterNow,
  sendNewsletterTest,
} from './actions';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
export const metadata = { title: 'メールマガジン' };

const STATUS_LABEL: Record<string, string> = {
  draft: '下書き',
  sending: '送信中',
  sent: '送信済み',
  partial: '一部失敗',
  failed: '送信失敗',
};

export default async function AdminNewsletterPage({
  searchParams,
}: {
  searchParams: Promise<{ r?: string; id?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const [subscribers, campaigns] = await Promise.all([listSubscribers(), listCampaigns()]);
  const selected = sp.id ? await getCampaign(sp.id) : (campaigns.find((c) => c.status === 'draft') ?? null);
  const reachable = subscribers.filter((s) => s.email).length;
  const [kind, ...rest] = (sp.r ?? '').split(':');
  const message = rest.join(':');
  const site = newsletterSiteUrl();

  return (
    <div className="space-y-4 text-sm">
      <h1 className="text-xl font-bold">メールマガジン</h1>
      <p className="text-slate-600">
        マイページで購読を希望した会員へ、週1回ほど新着車両・値下げ・コラム・加盟店募集・キャンペーンをお届けします。
        まずテスト送信で文面を確認してから、本送信してください。
      </p>
      {message && (
        <p role="status" className={`rounded-lg p-3 font-bold ${kind === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>
          {message}
        </p>
      )}

      <section className="card space-y-3 p-4">
        <h2 className="font-bold">購読者（{subscribers.length}人／送れる宛先 {reachable}件）</h2>
        {subscribers.length === 0 ? (
          <p className="text-slate-500">
            まだ購読者はいません（またはデータベースの更新が未適用です）。
            会員がマイページの「通知・メール設定」でメールマガジンをオンにすると、ここに並びます。
          </p>
        ) : (
          <ul className="divide-y">
            {subscribers.slice(0, 200).map((s) => (
              <li key={s.userId} className="flex flex-wrap gap-x-3 py-1.5">
                <b>{s.displayName ?? '会員'}</b>
                <span className="text-slate-600">{s.email ?? 'メールアドレスなし（送信対象外）'}</span>
              </li>
            ))}
          </ul>
        )}
        {subscribers.length > 200 && <p className="text-slate-500">ほか {subscribers.length - 200}人</p>}
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-bold">新しい号を作る</h2>
        <p className="text-slate-600">
          件名と本文を空のまま作ると、新着車両と最新コラムを入れた週刊テンプレートが自動で入ります。
        </p>
        <form action={createNewsletterDraft} className="space-y-3">
          <label className="block">
            <span className="font-bold">種類</span>
            <select name="category" defaultValue="weekly" className="mt-1 block w-full rounded-lg border px-3 py-2">
              {NEWSLETTER_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="font-bold">件名（空欄なら週刊テンプレート）</span>
            <input name="subject" className="mt-1 block w-full rounded-lg border px-3 py-2" placeholder="【BUYMO】今週のお知らせ" />
          </label>
          <label className="block">
            <span className="font-bold">本文</span>
            <textarea name="body" rows={6} className="mt-1 block w-full rounded-lg border px-3 py-2" placeholder="本文を書いてください。URLは自動でリンクになります。" />
          </label>
          <PendingSubmitButton className="btn-primary">下書きを作る</PendingSubmitButton>
        </form>
      </section>

      {selected && (
        <section className="card space-y-3 p-4">
          <h2 className="font-bold">
            {selected.status === 'draft' ? '下書きの編集・送信' : '号の内容'}：
            {categoryLabel(selected.category)}／{STATUS_LABEL[selected.status] ?? selected.status}
          </h2>
          {selected.status === 'draft' ? (
            <>
              <form action={saveNewsletterDraft} className="space-y-3">
                <input type="hidden" name="id" value={selected.id} />
                <label className="block">
                  <span className="font-bold">種類</span>
                  <select name="category" defaultValue={selected.category} className="mt-1 block w-full rounded-lg border px-3 py-2">
                    {NEWSLETTER_CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>{c.label}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="font-bold">件名</span>
                  <input name="subject" defaultValue={selected.subject} className="mt-1 block w-full rounded-lg border px-3 py-2" />
                </label>
                <label className="block">
                  <span className="font-bold">本文</span>
                  <textarea name="body" defaultValue={selected.body_text} rows={16} className="mt-1 block w-full rounded-lg border px-3 py-2" />
                </label>
                <PendingSubmitButton className="btn-outline">保存する</PendingSubmitButton>
              </form>

              <div>
                <p className="font-bold">見た目の確認</p>
                <div
                  className="mt-2 overflow-x-auto rounded-lg border bg-slate-50 p-3"
                  dangerouslySetInnerHTML={{
                    __html: renderNewsletterHtml({
                      subject: selected.subject,
                      body: selected.body_text,
                      siteUrl: site,
                      unsubscribeUrl: `${site}/newsletter/unsubscribe`,
                    }),
                  }}
                />
              </div>

              <form action={sendNewsletterTest}>
                <input type="hidden" name="id" value={selected.id} />
                <PendingSubmitButton className="btn-outline" pendingText="送っています…">
                  テスト送信（運営の通知先だけ）
                </PendingSubmitButton>
                {selected.test_sent_at && (
                  <span className="ml-2 text-slate-500">前回テスト：{formatDateTime(selected.test_sent_at)}</span>
                )}
              </form>

              <form action={sendNewsletterNow} className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3">
                <input type="hidden" name="id" value={selected.id} />
                <label className="flex items-start gap-2 font-bold text-red-800">
                  <input type="checkbox" name="confirm" className="mt-1" />
                  購読者全員（送れる宛先 {reachable}件）に送ることを確認しました。送信後は取り消せません。
                </label>
                <PendingSubmitButton className="btn-primary" pendingText="送信しています…">
                  購読者全員に本送信する
                </PendingSubmitButton>
              </form>

              <form action={deleteNewsletterDraft}>
                <input type="hidden" name="id" value={selected.id} />
                <PendingSubmitButton className="text-red-700 underline">この下書きを消す</PendingSubmitButton>
              </form>
            </>
          ) : (
            <>
              <p>件名：<b>{selected.subject}</b></p>
              <p className="text-slate-600">
                宛先 {selected.recipient_count}件／成功 {selected.sent_count}件／失敗 {selected.failed_count}件
                {selected.sent_at && `（${formatDateTime(selected.sent_at)}）`}
              </p>
              <pre className="whitespace-pre-wrap rounded-lg border bg-slate-50 p-3">{selected.body_text}</pre>
            </>
          )}
        </section>
      )}

      <section className="card p-4">
        <h2 className="font-bold">号の一覧（新しい順）</h2>
        {campaigns.length === 0 ? (
          <p className="mt-2 text-slate-500">まだありません。</p>
        ) : (
          <ul className="divide-y">
            {campaigns.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold">{STATUS_LABEL[c.status] ?? c.status}</span>
                <Link href={`/admin/newsletter?id=${c.id}`} className="font-bold underline">{c.subject}</Link>
                <span className="text-xs text-slate-500">
                  {categoryLabel(c.category)}・{formatDateTime(c.created_at)}
                  {c.status !== 'draft' && `・成功 ${c.sent_count}／失敗 ${c.failed_count}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
