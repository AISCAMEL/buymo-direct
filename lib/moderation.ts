// プラットフォーム外への連絡先・直接取引誘導の検知とマスキング（ルールベース）。
// AIキー不要で動作。将来 AI スコアリングと併用する土台。

export interface ModerationResult {
  level: 0 | 1 | 2 | 3;   // 0=問題なし 1=注意 2=違反疑い 3=重大
  reasons: string[];      // 検知理由（本部確認用）
  masked: string;         // 相手に表示する用にマスクした本文
  flagged: boolean;       // level>=1
}

const MASK = '〔連絡先は安全のため運営が保護しました〕';

// メール
const RE_EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// URL
const RE_URL = /((https?:\/\/)|(www\.))[^\s　]+/gi;
// 電話番号（日本／ハイフン・全角対応、数字10〜11桁相当）
const RE_PHONE = /(\+?81|0)[\d\-‐ー－―\s()]{8,14}\d/g;
// LINE / SNS ID 誘導
// 「スカイライン」「オンライン」「ラインナップ」「AMG Line」「S-Line」などの車の言葉は対象にせず、
// 前後が独立した LINE で、ID・交換・連絡などの誘導が続くときだけ検知する
const RE_LINE = /(?<![a-zァ-ヶー])(?<!(?<![a-z])(?:amg|[a-z])[\s\-・]?)(?:line|ライン)(?!(?!id|アカウント)[a-zァ-ヶー])[\s:：]*[でのをには]?[\s:：]*(?:(?:id|アカウント|@)(?:[\s:：はを]*[a-z0-9_.\-]+)?|交換|追加|登録|教え|送|連絡|やり取り|やりとり|つなが|繋が|お願い|(?<=[:：は]\s*)[a-z0-9_.\-]{4,})[^\s。、]*/gi;
const RE_HANDLE = /(?<![A-Za-z0-9._%+-])@[A-Za-z0-9_.]{3,}/g; // @handle（メール以外）
const RE_SNS = /(instagram|insta|インスタ|twitter|ツイッター|ｘ（旧twitter）|tiktok|telegram|whatsapp|カカオ|kakao)/gi;

// 手数料回避・直接取引の誘導表現（重大）
const RE_FEE_AVOID = /(手数料[^。\n]{0,6}(かからない|払わ|不要|節約|浮く))|(buymo|バイモ)[^。\n]{0,10}(通さ|使わ|外)[^。\n]{0,4}(ず|ない|で)|(直接[^。\n]{0,4}(取引|やり|連絡|お願い|振込|現金))|(現金[^。\n]{0,4}(直接|手渡し))|(こちら[^。\n]{0,6}(連絡|電話|メール))/gi;

// 詐欺でよくある支払いの誘導（重大）。取引のお金はBUYMOの決済だけで動くため、個人の口座・前払い・電子マネーの依頼は止める
const RE_SCAM_PAY = /((アマゾン|amazon|アマギフ|itunes|アイチューンズ|google\s?play|グーグルプレイ|アップル|apple)\s?(ギフト|カード)|ギフト(カード|券|コード)|プリペイド(カード|番号)|電子マネー[^。\n]{0,10}(送|買|番号|コード)|ビットコイン|仮想通貨|暗号資産)|((私|わたし|僕|こちら|個人|下記|以下)[^。\n]{0,8}口座[^。\n]{0,12}(振|送金|入金))|((先に|先払い|前払い|前金|手付金)[^。\n]{0,12}(振込|振り込|送金|入金)(んで|して|を?お願い|ください|下さい))|((paypay|ペイペイ|メルペイ|楽天ペイ)[^。\n]{0,8}(で|に|へ)[^。\n]{0,8}(送|払|支払))/gi;
// 暗証番号・ログイン情報を聞き出す表現（重大）
const RE_SECRET = /(暗証番号|パスワード|認証コード|ワンタイム|セキュリティコード)[^。\n]{0,12}(教え|送っ|送り|知らせ|伝え|入力)/gi;
// 銀行口座の番号らしき記載
const RE_BANK = /(普通|当座|口座(番号)?)[\s:：]*[0-9０-９]{7}(?![0-9０-９])/g;

function count(re: RegExp, text: string): number {
  const m = text.match(re);
  return m ? m.length : 0;
}

/** 本文を解析し、レベル・理由・マスク済み本文を返す。 */
export function analyzeMessage(text: string): ModerationResult {
  const reasons: string[] = [];
  let level: 0 | 1 | 2 | 3 = 0;

  const hasEmail = count(RE_EMAIL, text) > 0;
  const hasUrl = count(RE_URL, text) > 0;
  const hasPhone = count(RE_PHONE, text) > 0;
  const hasLine = count(RE_LINE, text) > 0;
  const hasHandle = count(RE_HANDLE, text) > 0;
  const hasSns = count(RE_SNS, text) > 0;
  const hasFeeAvoid = count(RE_FEE_AVOID, text) > 0;

  if (hasEmail) reasons.push('メールアドレスの送信');
  if (hasUrl) reasons.push('外部URLの送信');
  if (hasPhone) reasons.push('電話番号らしき記載');
  if (hasLine) reasons.push('LINEの誘導');
  if (hasSns) reasons.push('SNSの誘導');
  if (hasHandle) reasons.push('外部アカウント(@)の記載');
  if (hasFeeAvoid) reasons.push('プラットフォーム外・手数料回避の誘導表現');

  const hasScamPay = count(RE_SCAM_PAY, text) > 0;
  const hasSecret = count(RE_SECRET, text) > 0;
  const hasBank = count(RE_BANK, text) > 0;
  if (hasScamPay) reasons.push('前払い・ギフトカード・個人口座などの支払いの誘導');
  if (hasSecret) reasons.push('暗証番号・認証コードなどの聞き出し');
  if (hasBank) reasons.push('口座番号らしき記載');

  if (hasFeeAvoid || hasScamPay || hasSecret) level = 3;                                   // 重大：手数料回避/直接取引
  else if (hasEmail || hasUrl || hasPhone || hasLine || hasSns || hasBank) level = 2; // 明確な外部連絡先
  else if (hasHandle) level = 1;                               // 軽微：@表記のみ

  const masked = maskContacts(text);
  return { level, reasons, masked, flagged: level >= 1 };
}

// 純正品番（例：04465-12345、08152-12345-A0）。携帯の番号（070・080・090）は含めない
const RE_PART_NO = /(?<![\d-])(?!0[789]0)\d{5}-[0-9A-Z]{5}(?:-[0-9A-Z]{2})?(?![0-9A-Z-])/g;

/** 部品の出品文の連絡先を伏せ字化（電話番号に似た純正品番は残す）。 */
export function maskPartText(text: string): string {
  const nos: string[] = [];
  const kept = text.replace(RE_PART_NO, (m) => `\uE000${nos.push(m) - 1}\uE001`);
  return maskContacts(kept).replace(/\uE000(\d+)\uE001/g, (_, i) => nos[Number(i)] ?? '');
}

/** 外部連絡先を伏せ字化。 */
export function maskContacts(text: string): string {
  return text
    .replace(RE_EMAIL, MASK)
    .replace(RE_URL, MASK)
    .replace(RE_PHONE, MASK)
    .replace(RE_LINE, MASK)
    .replace(RE_HANDLE, MASK)
    .replace(RE_BANK, MASK)
    .trim();
}
