// 申込の一元管理（/admin/inquiries）：操作の結果を画面に出すための URL（?r=ok:… / ng:…）。
// lead= があると、その申込のカード（または詳細）にも結果を出す。

export type InquiryOutcome = { msg: string; ok: boolean; anchor?: string };

const isId = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** 操作のあとに戻る先。back="detail" で申込の詳細へ、それ以外は一覧のそのカードへ */
export function inquiryResultUrl(o: InquiryOutcome, back?: string | null): string {
  const r = `r=${encodeURIComponent(`${o.ok ? 'ok' : 'ng'}:${o.msg}`)}`;
  if (o.anchor && isId(o.anchor)) {
    if (back === 'detail') return `/admin/inquiries/${o.anchor}?${r}`;
    return `/admin/inquiries?${r}&lead=${o.anchor}#${o.anchor}`;
  }
  return `/admin/inquiries?${r}`;
}

/** ?r= を読む（長すぎる文は切る） */
export function parseInquiryResult(r?: string | null): { ok: boolean; msg: string } | null {
  if (!r) return null;
  return { ok: r.startsWith('ok:'), msg: r.replace(/^(ok|ng):/, '').slice(0, 200) };
}

/** 削除済み一覧（/admin/inquiries?deleted=1）に結果を出して戻る */
export function deletedResultUrl(o: InquiryOutcome): string {
  return `/admin/inquiries?deleted=1&r=${encodeURIComponent(`${o.ok ? 'ok' : 'ng'}:${o.msg}`)}`;
}

/** ブロック一覧（/admin/inquiries/blocks）に結果を出して戻る */
export function blocksResultUrl(o: InquiryOutcome): string {
  return `/admin/inquiries/blocks?r=${encodeURIComponent(`${o.ok ? 'ok' : 'ng'}:${o.msg}`)}`;
}
