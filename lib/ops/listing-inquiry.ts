// 掲載店の問い合わせの判定（課金対象かどうか）。料金は問い合わせごとの成果課金（2026-12-17決定）。法務確認前の案。
// 単価・金額は持たない（単価は審査後に個別案内。本番の課金処理は未変更）。docs/legal/03-listing-shop.md 3章・7章。

export const INQUIRY_RULES = {
  duplicateWindowDays: { value: 30, status: 'tentative' as const },
  disputeWindowDays: { value: 7, status: 'tentative' as const },
  decisionBusinessDays: { value: 5, status: 'tentative' as const },
};

export type Inquiry = {
  id: string;
  shopId: string;
  channel: 'form' | 'reservation' | 'chat' | 'phone_tap';
  contact: string; // 正規化前のメール or 電話
  body: string;
  at: string; // ISO
  isTest?: boolean;
  contactUnreachable?: boolean;
  isSolicitation?: boolean;
};

export type Verdict = { billable: boolean; reason: 'valid' | 'duplicate' | 'test' | 'invalid_contact' | 'solicitation' | 'empty' | 'phone_tap_pending' };

export const normalizeContact = (c: string) => {
  const s = c.trim().toLowerCase();
  if (s.includes('@')) return s;
  return s.replace(/[^\d]/g, '').replace(/^81/, '0');
};

/** 自動で判定できるもの。申立てによる判定は別（disputeOpen）。 */
export function judge(inq: Inquiry, earlier: Inquiry[]): Verdict {
  if (inq.isTest) return { billable: false, reason: 'test' };
  if (inq.channel === 'phone_tap') return { billable: false, reason: 'phone_tap_pending' }; // 対象にするか判断待ち
  if (inq.body.trim().length < 2) return { billable: false, reason: 'empty' };
  if (inq.contactUnreachable) return { billable: false, reason: 'invalid_contact' };
  if (inq.isSolicitation) return { billable: false, reason: 'solicitation' };
  const key = normalizeContact(inq.contact);
  const t = new Date(inq.at).getTime();
  const win = INQUIRY_RULES.duplicateWindowDays.value * 86_400_000;
  const dup = earlier.some((e) => e.id !== inq.id && e.shopId === inq.shopId && normalizeContact(e.contact) === key && t - new Date(e.at).getTime() >= 0 && t - new Date(e.at).getTime() <= win);
  if (dup) return { billable: false, reason: 'duplicate' };
  return { billable: true, reason: 'valid' };
}

/** 申立てができるか（受け取った日から N 日以内） */
export function disputeOpen(receivedAt: string, now: Date): boolean {
  return now.getTime() - new Date(receivedAt).getTime() <= INQUIRY_RULES.disputeWindowDays.value * 86_400_000;
}

export const VERDICT_LABEL: Record<Verdict['reason'], string> = {
  valid: '有効', duplicate: '重複（課金なし）', test: 'テスト（課金なし）', invalid_contact: '連絡不能（課金なし）', solicitation: '営業・勧誘（課金なし）', empty: '内容なし（課金なし）', phone_tap_pending: '電話タップ（対象にするか判断待ち）',
};
