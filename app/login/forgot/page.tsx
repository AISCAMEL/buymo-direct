import { Suspense } from 'react';
import { ForgotPasswordForm } from '@/components/PasswordResetForm';

export const metadata = {
  title: 'パスワードの再設定',
  description: 'BUYMO のパスワードを忘れた方は、ご登録のメールアドレスあてに再設定用のリンクをお送りします。',
  robots: { index: false },
};

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
