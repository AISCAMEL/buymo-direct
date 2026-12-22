'use client';

import { useState } from 'react';
import { Flag, CheckCircle2 } from 'lucide-react';
import { reportConversation } from '@/app/messages/[id]/report-actions';
import { CHAT_REPORT_REASONS } from '@/lib/report-reasons';

export function ReportButton({ conversationId }: { conversationId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [detail, setDetail] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!reason || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await reportConversation(conversationId, reason, detail);
      if (res.error) { setError(res.error); return; }
      setDone(true);
      setOpen(false);
    } catch {
      setError('通報を送信できませんでした。通信の状態を確認して、もう一度お試しください。');
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5" /> 本部に通報しました
      </div>
    );
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-500 hover:border-red-300 hover:text-red-600 transition-colors"
      >
        <Flag className="h-3.5 w-3.5" /> 本部に通報
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4"
          onClick={() => !submitting && setOpen(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-black text-navy-800 mb-1">本部に通報する</h3>
            <p className="text-xs text-slate-500 mb-4">
              通報内容は本部スタッフのみが確認します。不正・詐欺・規約違反を発見した場合にご利用ください。
            </p>
            <div className="space-y-2 mb-4">
              {CHAT_REPORT_REASONS.map(r => (
                <label key={r} className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" name="reason" value={r} className="text-navy-700"
                    checked={reason === r} onChange={() => setReason(r)} />
                  <span className="text-sm text-slate-700">{r}</span>
                </label>
              ))}
            </div>
            <textarea
              value={detail} onChange={e => setDetail(e.target.value)} maxLength={1000} rows={3}
              className="input mb-3" placeholder="くわしい状況（任意）" aria-label="くわしい状況"
            />
            {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-2 text-sm font-bold text-red-700">{error}</p>}
            <div className="space-y-2">
              <button
                onClick={submit}
                disabled={!reason || submitting}
                className="w-full rounded-xl bg-red-500 py-2.5 text-sm font-bold text-white hover:bg-red-600 disabled:opacity-40 transition-colors"
              >
                {submitting ? '送信中...' : '通報する'}
              </button>
              <button onClick={() => setOpen(false)} disabled={submitting}
                className="w-full py-2 text-sm text-slate-400 hover:text-slate-600">キャンセル</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
