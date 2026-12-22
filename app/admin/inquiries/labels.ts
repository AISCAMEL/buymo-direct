// 申込の一元管理（一覧・詳細）で使う表示名
import { mailErrorJa } from '@/lib/email-error';

export const KIND: Record<string, string> = { kaitori: '車買取', haisha: '廃車買取', contact: 'お問い合わせ' };
export const JOB: Record<string, string> = {
  gas: '案件ボード登録', gas_note: '案件ボードへメモ', autoreply_email: '自動返信メール', autoreply_line: '自動返信LINE',
  ops_email: '社内メール', slack: 'Slack通知', followup_email: '声かけメール', digest: '社内リマインド', step_mail: 'ステップメール',
};
export const JOB_CLS: Record<string, string> = {
  sent: 'bg-emerald-50 text-emerald-700', pending: 'bg-slate-100 text-slate-600', skipped: 'bg-slate-100 text-slate-500',
  failed: 'bg-amber-50 text-amber-700', dead: 'bg-red-50 text-red-700',
};
export const JOB_LABEL: Record<string, string> = { sent: '送信済み', pending: '送信待ち', skipped: '送らず', failed: '再送待ち', dead: '要確認' };
export const fmt = (s: string) => new Date(s).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

/** 送信の記録に添える説明。設定名などの内部の言葉を、画面では平易な案内にする */
export function jobNote(j: { kind: string; last_error: string | null }): string | null {
  const e = j.last_error;
  if (!e) return null;
  if (e.includes('SLACK_KAITORI_WEBHOOK_URL')) return 'Slack通知は未設定です（案件ボードの通知で代替）';
  if (e.includes('OPS_EMAIL 未設定')) return '社内メールの宛先が未設定のため送っていません';
  if (e.includes('RESEND_API_KEY')) return 'メール送信が未設定のため送っていません';
  if (e.includes('LINE_MESSAGING_ACCESS_TOKEN')) return '公式LINEが未設定のため送っていません';
  if (e.includes('GAS_LEAD_URL')) return '案件ボードへの登録は止めています';
  return mailErrorJa(e);
}
/** 赤字にするのは本当の失敗だけ（「送らない」は灰色の案内） */
export const jobNoteCls = (status: string): string => (status === 'failed' || status === 'dead' ? 'text-red-700' : 'text-slate-600');
