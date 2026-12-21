// 廃車買取の提示額：LPで見せた金額と、申込で保存・自動返信・マイページに出す金額をそろえる。
// 金額はサーバーで計算した候補（価格表の額・相場で上乗せした額）の中からだけ選び、画面から届いた金額そのものは使わない。

/**
 * 申込で使う提示額を選ぶ。
 * - お客様が見た額が「上乗せ後」と同じなら上乗せ後、それ以外は価格表の額（相場の調査が間に合わず、価格表の額を見せたときも同じになる）
 * - どちらとも違うときは mismatch=true（社内通知に見せた額を書いて、担当者が確認する）
 */
export function pickHaishaOffer(tableOffer: number, uplifted: number | null, shown: number | null): { offer: number; mismatch: boolean } {
  if (shown == null || shown === tableOffer) return { offer: tableOffer, mismatch: false };
  if (uplifted != null && shown === uplifted) return { offer: uplifted, mismatch: false };
  return { offer: tableOffer, mismatch: true };
}
