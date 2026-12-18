/**
 * 全体の配色モック（マスタードイエローの差し色）の定義。/mock/theme でだけ使う。本番のページには使わない。
 *
 * 指定色のマスタードイエローは、資料・現行コードで正確なカラーコードが確認できなかった。
 * そのため下の色はすべて「仮置き」。確定色としては扱わない。
 * - mustard：仮置きのマスタードイエロー（一般的なマスタード系の色味から選んだもの）
 * - lp：現行の買取LP（public/lp/kaitori/*.html の --gold）で使っている黄色。比較用の候補
 */
export const YELLOW_CANDIDATES = {
  mustard: { label: '仮置きマスタード', code: '#D4A017', soft: '#FBF3DC', note: '仮置き。指定色の確定待ち' },
  lp: { label: '買取LPの黄色', code: '#F5B82E', soft: '#FFF4D6', note: '現行の買取LP（--gold）で使っている色。比較用' },
} as const;
export type YellowKey = keyof typeof YELLOW_CANDIDATES;

/** イエローの上・淡いイエローの上に置く文字色（白文字は置かない） */
export const ON_YELLOW_TEXT = '#2E2408';
/** 土台の色（現行の BUYMO HP：tailwind.config の navy / accent と同じ値） */
export const BASE_COLORS = [
  { label: '背景（淡いミントグレー）', code: '#F4F8F7' },
  { label: '文字（ダークティール）', code: '#0A2C34' },
  { label: '主ボタン（ティールグリーン）', code: '#0F766E' },
  { label: 'フッター地（濃いティール）', code: '#0C3A44' },
] as const;

export type BadgeStyle = 'outline' | 'soft' | 'solid';
export type CtaSubStyle = 'link' | 'outline' | 'solid';

export type ThemeVariant = {
  key: 'a' | 'b' | 'c';
  name: string;
  summary: string;
  /** ヘッダー下ライン（太さ・濃さ） */
  headerLine: { px: number; opacity: number };
  /** 見出し下ライン（幅×太さ） */
  h2Line: { w: number; px: number };
  /** カード上部ライン（0 は入れない） */
  cardTop: number;
  badge: BadgeStyle;
  ctaSub: CtaSubStyle;
  /** フッター区切り（太さ） */
  footerLine: number;
  /** 手順番号の丸（イエロー地に濃い文字）を使うか */
  stepDot: boolean;
};

export const THEME_VARIANTS: Record<'a' | 'b' | 'c', ThemeVariant> = {
  a: {
    key: 'a',
    name: 'A案：現行に近い',
    summary: '今の見た目をほぼ保ち、ヘッダー下と見出し下に細い線を足すだけ。カードは今のまま。',
    headerLine: { px: 2, opacity: 0.6 },
    h2Line: { w: 28, px: 2 },
    cardTop: 0,
    badge: 'outline',
    ctaSub: 'link',
    footerLine: 1,
    stepDot: false,
  },
  b: {
    key: 'b',
    name: 'B案：細いライン',
    summary: 'ヘッダー下・見出し下・カード上部に細い線をそろえて入れる。バッジは淡いイエロー地。',
    headerLine: { px: 3, opacity: 1 },
    h2Line: { w: 40, px: 3 },
    cardTop: 3,
    badge: 'soft',
    ctaSub: 'outline',
    footerLine: 2,
    stepDot: false,
  },
  c: {
    key: 'c',
    name: 'C案：少し強めのアクセント',
    summary: '線を太くし、バッジ・補助ボタン・手順番号にイエロー地（濃い文字）を使う。主ボタンはティールのまま。',
    headerLine: { px: 4, opacity: 1 },
    h2Line: { w: 56, px: 5 },
    cardTop: 5,
    badge: 'solid',
    ctaSub: 'solid',
    footerLine: 4,
    stepDot: true,
  },
};

export const THEME_KEYS = ['a', 'b', 'c'] as const;
export const themeFrom = (v: unknown): ThemeVariant => {
  // 文字列のときだけ見る
  const s: unknown = Array.isArray(v) ? v[0] : v;
  return s === 'b' || s === 'c' ? THEME_VARIANTS[s] : THEME_VARIANTS.a;
};
export const yellowFrom = (v: unknown): YellowKey => ((Array.isArray(v) ? v[0] : v) === 'lp' ? 'lp' : 'mustard');

const BADGE_LABEL: Record<BadgeStyle, string> = { outline: '白地＋イエローの枠（細）', soft: '淡いイエロー地＋濃い文字', solid: 'イエロー地＋濃い文字' };
const CTA_LABEL: Record<CtaSubStyle, string> = { link: '文字リンク＋イエローの下線', outline: 'イエロー枠のボタン（濃い文字）', solid: 'イエロー地のボタン（濃い文字）' };

/** 「どこに・どの太さ／濃さで入れたか」の一覧（モック上と報告で使う） */
export function variantSpec(v: ThemeVariant): { where: string; how: string }[] {
  return [
    { where: 'ヘッダー下ライン', how: `全幅 ${v.headerLine.px}px・濃さ ${Math.round(v.headerLine.opacity * 100)}%` },
    { where: '見出し下ライン', how: `幅 ${v.h2Line.w}px × 太さ ${v.h2Line.px}px` },
    { where: 'カード上部ライン', how: v.cardTop ? `${v.cardTop}px` : '入れない（今のまま）' },
    { where: 'バッジ', how: BADGE_LABEL[v.badge] },
    { where: 'CTA補助（2番目のボタン）', how: CTA_LABEL[v.ctaSub] },
    { where: 'フッター区切り', how: `${v.footerLine}px` },
    { where: '手順の番号', how: v.stepDot ? 'イエロー地の丸＋濃い文字' : 'ティールの丸＋白文字（今のまま）' },
    { where: '主ボタン', how: 'ティールグリーンのまま（どの案も変えない）' },
  ];
}

/** WCAG のコントラスト比（読みやすさの確認用） */
export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = hex.replace('#', '');
    const [r, g, bl] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return Math.round(((x + 0.05) / (y + 0.05)) * 10) / 10;
}
