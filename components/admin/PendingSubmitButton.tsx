'use client';

import { useFormStatus } from 'react-dom';

/**
 * サーバーアクションのフォーム用の送信ボタン。押した直後から終わるまで「処理中…」にして押せなくする（二重押し防止）。
 * 終わると画面が読み込み直され、結果のメッセージが出る。
 */
export function PendingSubmitButton({ children, className = '', pendingText = '処理中…' }: { children: React.ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className={`${className} disabled:cursor-wait disabled:opacity-60`}>
      {pending ? pendingText : children}
    </button>
  );
}
