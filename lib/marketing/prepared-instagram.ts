// Instagram の投稿9本（1案に絞った版）。連携・投稿・アーカイブはしていない。
// 画像は public/images/instagram/（このブランチの Preview にだけある。本番に置くにはマージの承認が必要）。
// 投稿は /admin/marketing の予約投稿（IG_USER_ID・IG_ACCESS_TOKEN を本人が Vercel に登録した後）で行う。

export type PreparedPost = { n: number; kind: 'photo' | 'text'; headline: string; caption: string; image: string };

export const IG_HASHTAGS = '#BUYMO #バイモ #車買取 #車査定 #中古車 #個人売買 #福島 #いわき';
export const IG_CLOSING = 'くわしくはプロフィールのリンクから。';

const P = (n: number, kind: PreparedPost['kind'], headline: string, caption: string): PreparedPost => ({ n, kind, headline, caption, image: `/images/instagram/post-0${n}.jpg` });

export const PREPARED_INSTAGRAM: PreparedPost[] = [
  P(1, 'photo', '車を売る・買うを、わかりやすく。', 'BUYMO（バイモ）の公式アカウントを始めました。車の買取・個人売買のこと、売る前に知っておきたいことを発信します。'),
  P(2, 'text', 'かんたん査定は約1分', '7つの項目を選ぶだけで、いまの売値の目安が分かります。お名前・電話番号の入力はいりません。迷う項目はチャットで担当者に聞けます。'),
  P(3, 'photo', '修復歴ってなに？', '修復歴は、車の骨格部分の大きな損傷を修理した記録のことです。査定額が下がる理由のひとつなので、分かる範囲で先に伝えておくと説明がスムーズです。'),
  P(4, 'text', '査定額は何で決まる？', '走行距離・修復歴・内外装の状態・その車の需要で変わります。同じ車種でも、状態や時期で目安は上下します。'),
  P(5, 'photo', '売る前に、ネットで目安を。', '売るかどうか決める前に、ネットの査定で目安を知っておくのがおすすめです。ネットの目安は標準的な状態が前提なので、実際の査定で上下することがあります。'),
  P(6, 'text', '売るときに必要な書類', '主な書類は、車検証・自賠責保険証明書・印鑑登録証明書（普通車）など。そろわない書類があっても、まずは担当者にご相談ください。'),
  P(7, 'photo', 'チャット・LINEで相談できます', '写真を送って相談したいときはLINEへ。入力で迷うことはチャットで担当者がお答えします。'),
  P(8, 'text', '買取と、自分で出品。どう選ぶ？', '早く手放したいなら買取、時間をかけて買い手を探すなら個人売買（BUYMOダイレクト）。迷ったら担当者に相談してください。'),
  P(9, 'photo', 'BUYMO 福島いわき本店', 'お電話 050-1721-5674。LINE・チャットでも受け付けています。'),
];

/** 投稿本文（写真は「※写真はイメージです」を付ける） */
export const fullCaption = (p: PreparedPost) => [p.caption, p.kind === 'photo' ? '※写真はイメージです' : '', IG_CLOSING, IG_HASHTAGS].filter(Boolean).join('\n\n');

/** 表現の確認（AI・本部・言い切り・金額を使わない。2,200字以内） */
export function lintPost(p: PreparedPost): string[] {
  const t = fullCaption(p) + p.headline;
  const e: string[] = [];
  if (/AI|本部/.test(t)) e.push('「AI」「本部」を使わない');
  if (/最高値|No\.?1|必ず|絶対|日本一/.test(t)) e.push('言い切り・最上級');
  if (/\d[\d,]*円/.test(t)) e.push('金額を載せない');
  if (fullCaption(p).length > 2200) e.push('2,200字を超える');
  return e;
}
