import { Eye } from 'lucide-react';

/** 確認用モックであることを示す帯。公開前の画面にだけ置く。 */
export function MockNotice({ children }: { children?: React.ReactNode }) {
  return (
    <div data-mock-notice role="note" className="flex items-start gap-2 rounded-2xl border-2 border-dashed border-coral-500 bg-coral-50 px-4 py-3 text-sm text-slate-700">
      <Eye className="mt-0.5 h-4 w-4 shrink-0 text-coral-500" aria-hidden />
      <p>
        <b className="text-navy-800">確認用のモックです（公開前）。</b>
        {children ?? '申込・送信はできません。表示されている店舗・車両はサンプルです。'}
      </p>
    </div>
  );
}
