// 申込の一元管理（一覧・詳細）で使う表示名

export const KIND: Record<string, string> = { kaitori: '車買取', haisha: '廃車買取', contact: 'お問い合わせ' };
export const JOB: Record<string, string> = {
  gas: '案件ボード登録', gas_note: '案件ボードへメモ', autoreply_email: '自動返信メール', autoreply_line: '自動返信LINE',
  ops_email: '社内メール', slack: 'Slack通知', followup_email: '声かけメール', digest: '社内リマインド',
};
export const JOB_CLS: Record<string, string> = {
  sent: 'bg-emerald-50 text-emerald-700', pending: 'bg-slate-100 text-slate-600', skipped: 'bg-slate-100 text-slate-500',
  failed: 'bg-amber-50 text-amber-700', dead: 'bg-red-50 text-red-700',
};
export const JOB_LABEL: Record<string, string> = { sent: '送信済み', pending: '送信待ち', skipped: '送らず', failed: '再送待ち', dead: '要確認' };
export const fmt = (s: string) => new Date(s).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
