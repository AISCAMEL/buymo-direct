import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { lineUserIdFromEmail } from '@/lib/line';
import { LoginEmailForm, PasswordForm } from '@/components/LoginMethodForms';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'ログイン方法 | マイページ' };

export default async function LoginMethodPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { saved } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/dashboard/login');
  const lineOnly = !!lineUserIdFromEmail(user.email);

  return (
    <div className="mx-auto max-w-xl space-y-5 py-6">
      <h1 className="text-2xl font-black">ログイン方法</h1>
      {saved && !lineOnly && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-bold text-emerald-700">
          登録しました。次回から、下のメールアドレスとパスワードでもログインできます。
        </p>
      )}
      <div className="card p-5">
        <h2 className="font-black text-slate-800">メールアドレスとパスワード</h2>
        {lineOnly ? (
          <>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              いまはLINEでのログインだけです。メールアドレスとパスワードを登録すると、どちらの方法でもログインできます。LINEでのログインも、これまでどおり使えます。
            </p>
            <LoginEmailForm />
          </>
        ) : (
          <>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              ログイン用のメールアドレス：<span className="break-all font-bold">{user.email}</span><br />
              パスワードを設定すると、このメールアドレスでもログインできます。LINE・Googleでのログインも、これまでどおり使えます。
            </p>
            <PasswordForm />
          </>
        )}
      </div>
    </div>
  );
}
