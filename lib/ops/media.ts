// メディア管理（全国比較メディア・記事・店舗情報・ランキング・エリア/ジャンル）。法務確認前の案。
// 公開は「下書き → 確認 → 公開予約 → 公開」。公開の操作は担当者（本番公開はしていない）。
// DB案：docs/setup/proposed/2026-12-17_ops_c_policy.sql の media_items / media_shop_profiles / media_ranking_criteria。

export type MediaKind = 'compare' | 'article' | 'shop' | 'ranking' | 'area' | 'genre';
export const MEDIA_KIND_LABEL: Record<MediaKind, string> = { compare: '比較ページ', article: '記事', shop: '店舗情報', ranking: 'ランキング', area: 'エリアページ', genre: 'ジャンルページ' };

export type MediaState = 'draft' | 'review' | 'scheduled' | 'published' | 'withdrawn';
export const MEDIA_STATE_LABEL: Record<MediaState, string> = { draft: '下書き', review: '確認中', scheduled: '公開予約', published: '公開中', withdrawn: '取り下げ' };

export type ShopClass = 'listing' | 'franchise';
export const SHOP_CLASS_LABEL: Record<ShopClass, string> = { listing: 'BUYMO掲載店', franchise: 'BUYMO加盟店' };

export type MediaItem = {
  id: string;
  kind: MediaKind;
  title: string;
  body: string;
  state: MediaState;
  /** 広告・PRを含むか（含むなら PR 表示が必須） */
  sponsored: boolean;
  prLabel: boolean;
  /** 数字・順位の根拠（出典・基準）。数字や順位を書くなら必須 */
  sources: string[];
  area?: string;
  genre?: string;
  /** 店舗情報のとき */
  shopClass?: ShopClass;
  publishAt?: string;
};

/** 根拠なしに使えない言葉（景表法・誤認の観点） */
export const BANNED: { re: RegExp; label: string }[] = [
  { re: /No\.?\s*1/i, label: 'No.1' }, { re: /ナンバーワン/, label: 'ナンバーワン' }, { re: /業界最高/, label: '業界最高' }, { re: /最高値/, label: '最高値' },
  { re: /日本一/, label: '日本一' }, { re: /必ず高く/, label: '必ず高く' }, { re: /絶対/, label: '絶対' },
];

export function validateMedia(m: MediaItem): string[] {
  const e: string[] = [];
  const t = m.title + '\n' + m.body;
  for (const x of BANNED) if (x.re.test(t)) e.push(`使えない表現「${x.label}」`);
  if (m.sponsored && !m.prLabel) e.push('広告・PRを含むのに「PR」表示がない');
  if (/\d+(位|件|%|％|台)/.test(t) && m.sources.length === 0) e.push('数字・順位の根拠（出典・基準）がない');
  if (m.kind === 'shop' && !m.shopClass) e.push('店舗の区分（掲載店／加盟店）がない');
  if (m.kind === 'shop' && m.shopClass === 'listing' && /加盟店/.test(t)) e.push('掲載店を加盟店と書いている（区分を混ぜない）');
  if (/口コミ/.test(t) && /(作成|代筆|サクラ)/.test(t)) e.push('作った口コミは載せない');
  if (/\b0\d{1,4}-\d{1,4}-\d{3,4}\b/.test(m.body) && m.kind !== 'shop') e.push('記事本文に電話番号（個人情報の恐れ）');
  return e;
}

/** 公開の流れ。確認で問題があれば先に進めない */
export function advance(m: MediaItem, to: MediaState, at?: string): MediaItem {
  const order: MediaState[] = ['draft', 'review', 'scheduled', 'published'];
  if (to === 'withdrawn') return { ...m, state: 'withdrawn' };
  if (order.indexOf(to) !== order.indexOf(m.state) + 1) throw new Error(`${MEDIA_STATE_LABEL[m.state]}から${MEDIA_STATE_LABEL[to]}へは進めない`);
  if (to !== 'review' && validateMedia(m).length) throw new Error('確認の指摘が残っている');
  if (to === 'scheduled' && !at) throw new Error('公開日時が必要');
  return { ...m, state: to, publishAt: at ?? m.publishAt };
}

/** ランキングの基準（公開する）。PR枠はランキングに混ぜない */
export type Criterion = { key: string; label: string; weight: number };
export const RANKING_CRITERIA: Criterion[] = [
  { key: 'area', label: '対応エリアの広さ', weight: 1 },
  { key: 'docs', label: '書類・名義変更の対応', weight: 1 },
  { key: 'response', label: '最初の連絡までの時間', weight: 1 },
  { key: 'verified_reviews', label: '取引確認済みの口コミの数', weight: 1 },
];
export type RankInput = { id: string; name: string; shopClass: ShopClass; sponsored: boolean; scores: Record<string, number> };
export function rank(items: RankInput[], criteria = RANKING_CRITERIA) {
  const score = (x: RankInput) => criteria.reduce((a, c) => a + (x.scores[c.key] ?? 0) * c.weight, 0);
  const ranked = items.filter((x) => !x.sponsored).map((x) => ({ ...x, score: score(x) })).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return { ranked, pr: items.filter((x) => x.sponsored) };
}

export const SAMPLE_MEDIA: MediaItem[] = [
  { id: 'M-01', kind: 'article', title: '車を高く売る方法は？', body: '査定の前に準備できることをまとめました。', state: 'review', sponsored: false, prLabel: false, sources: [] },
  { id: 'M-02', kind: 'compare', title: '車の売り方の比較', body: '買取・個人間売買・掲載店での販売を比べます。', state: 'draft', sponsored: false, prLabel: false, sources: [] },
  { id: 'M-03', kind: 'shop', title: '見本店C', body: 'BUYMO掲載店。軽自動車の在庫が中心です。', state: 'review', sponsored: false, prLabel: false, sources: [], shopClass: 'listing', area: '見本エリア' },
  { id: 'M-04', kind: 'ranking', title: '見本エリアの店舗の並び', body: '公開した基準で並べています。', state: 'draft', sponsored: false, prLabel: false, sources: ['基準：対応エリア・書類の対応・最初の連絡までの時間・取引確認済みの口コミの数'], area: '見本エリア' },
  { id: 'M-05', kind: 'genre', title: '軽自動車を売るとき', body: '軽自動車ならではの書類の注意点。', state: 'draft', sponsored: false, prLabel: false, sources: [], genre: '軽自動車' },
  { id: 'M-06', kind: 'article', title: '業界最高値で買取！', body: 'No.1の買取', state: 'draft', sponsored: true, prLabel: false, sources: [] },
];
