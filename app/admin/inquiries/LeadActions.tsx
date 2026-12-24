import Link from 'next/link';
import { blockedMark } from '@/lib/leads/blocks';
import { OPEN_STATUSES, STATUS_LABEL, isDeletedLead, type Lead, type LeadStatus } from '@/lib/leads/types';
import { followupsStopped } from '@/lib/leads/pipeline';
import { PendingSubmitButton } from '@/components/admin/PendingSubmitButton';
import { restoreInquiry, setInquiryFollowups, setInquiryStatus } from './actions';

const NEXT: LeadStatus[] = ['contacted', 'in_review', 'quoted', 'won', 'lost', 'closed'];
const BTN = 'min-h-9 rounded border px-2.5 py-1.5 text-xs hover:bg-slate-50';

/** 申込1件の状態変更ボタン（一覧・詳細で共通）。back="detail" なら、終わったあと詳細に戻る */
export function LeadActions({ lead, back }: { lead: Lead; back?: 'detail' }) {
  // 削除済みは状態を変えず、戻すだけ（誤操作で状態が変わらないように）
  if (isDeletedLead(lead)) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded bg-red-50 px-2 py-1 text-xs font-bold text-red-700">削除済み</span>
        <form action={restoreInquiry}>
          <input type="hidden" name="id" value={lead.id} />
          {back && <input type="hidden" name="back" value={back} />}
          <PendingSubmitButton className={`${BTN} border-teal-300 font-bold text-teal-800 hover:bg-teal-50`} pendingText="戻しています…">申込を戻す</PendingSubmitButton>
        </form>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {NEXT.filter((s) => s !== lead.status).map((s) => (
        <form key={s} action={setInquiryStatus}>
          <input type="hidden" name="id" value={lead.id} /><input type="hidden" name="status" value={s} />
          {back && <input type="hidden" name="back" value={back} />}
          <PendingSubmitButton className={BTN} pendingText="変更しています…">{STATUS_LABEL[s]}にする</PendingSubmitButton>
        </form>
      ))}
      {OPEN_STATUSES.includes(lead.status) && (
        <form action={setInquiryFollowups} className="ml-auto">
          <input type="hidden" name="id" value={lead.id} /><input type="hidden" name="stop" value={followupsStopped(lead) ? '0' : '1'} />
          {back && <input type="hidden" name="back" value={back} />}
          <PendingSubmitButton className={`${BTN} border-slate-300 text-slate-700`} pendingText="変更しています…">{followupsStopped(lead) ? '後追いメールを再開' : '後追いメールを止める'}</PendingSubmitButton>
        </form>
      )}
      {/* 業者の営業などをブロックする（確認画面で対象・影響範囲を確かめてから登録） */}
      <Link href={`/admin/inquiries/${lead.id}/block`} data-part="lead-block"
        className={`${BTN} inline-flex items-center border-red-200 text-red-700 hover:bg-red-50 ${OPEN_STATUSES.includes(lead.status) ? '' : 'ml-auto'}`}>
        {blockedMark(lead) ? 'ブロックの対象を追加' : 'ブロックする'}
      </Link>
      {/* 削除（確認画面で対象を確かめてから。論理削除で「削除済み」から戻せる） */}
      <Link href={`/admin/inquiries/${lead.id}/delete${back ? '?back=detail' : ''}`} data-part="lead-delete"
        className={`${BTN} inline-flex items-center border-red-300 font-bold text-red-700 hover:bg-red-50`}>
        削除する
      </Link>
    </div>
  );
}
