// 申込・お問い合わせの完了画面に出す「確認メールのご案内」。画面（React）と自動返信の結果（MailState）をつなぐ。
// 買取LP・廃車LP（静的ページ）は同じ内容を public/lp/chat.js の buymoReceipt で出す。
export type ReceiptMail = 'sent' | 'delayed' | 'none';

export type Receipt = {
  /** 受付番号（例：WB-00012）。まだ番号が付かないときは null */
  caseId: string | null;
  mail: ReceiptMail;
  /** ログインしたまま申し込んだか（マイページを案内してよいか） */
  member: boolean;
};

/** 旧データの受付番号も保持しつつ、画面・メールで同じ表記に正規化する。 */
export function formatReceiptNumber(value: unknown): string | null {
  const raw = String(value ?? '').trim().toUpperCase();
  if (!raw) return null;
  return raw.replace(/\s+/g, '');
}

export function toReceipt(v: unknown): Receipt {
  const d = (v ?? {}) as { caseId?: unknown; mail?: unknown; member?: unknown };
  return {
    caseId: formatReceiptNumber(d.caseId),
    mail: d.mail === 'sent' || d.mail === 'delayed' ? d.mail : 'none',
    member: d.member === true,
  };
}

/** 確認メールの案内文。実際に送れた・まだ送れていない・メール未入力 で書き分ける */
export function mailNote(mail: ReceiptMail): string {
  if (mail === 'sent') return 'ご入力のメールアドレスに、受付内容の確認メールをお送りしました。数分たっても届かないときは、迷惑メールフォルダをご確認ください。';
  if (mail === 'delayed') return '受付は完了しています。確認メールの到着が遅れることがあります。しばらくたっても届かないときは、迷惑メールフォルダをご確認のうえ、お電話またはLINEでお問い合わせください。';
  return 'メールアドレスのご入力がないため、確認メールはお送りしていません。受付番号をお控えください。';
}

/** 申込状況のページで使う照会の控え（同じタブの中だけ。URL には個人情報を入れない） */
export const STATUS_LOOKUP_KEY = 'buymo_status_lookup';

export function statusLookupSeed(email: string, proof: string): { e: string; proof: string } | null {
  const e = email.trim().toLowerCase();
  return e && proof ? { e, proof } : null;
}
