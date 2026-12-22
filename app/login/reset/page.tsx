import { Suspense } from 'react';
import { ResetPasswordForm } from '@/components/PasswordResetForm';

export const metadata = {
  title: '新しいパスワードの設定',
  robots: { index: false },
};

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
