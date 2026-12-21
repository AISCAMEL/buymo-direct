// エスクロー購入時の「お客様がやること／BUYMOがやること」の分担（公開ページ・購入手続き・FAQ・特商法で共通の文言）。
// 「BUYMOが全部やってくれる」と誤解されないよう、お客様の作業（とくに車庫証明の取得・送付）を必ず併記する。
import { TITLE_OPTIONS } from '@/lib/constants';
import { PRICING_DEFAULTS, type PricingConfig } from '@/lib/pricing-config';
import { formatYen } from '@/lib/format';

export type RoleLine = { title: string; detail: string };

export function buymoTasks(cfg: PricingConfig = PRICING_DEFAULTS): RoleLine[] {
  return [
    { title: '代金のお預かりと送金（エスクロー）', detail: '買い手の代金をBUYMOがいったんお預かりし、車両の受け渡しと名義変更の完了を確認してから売り手へ送金します。' },
    {
      title: '名義変更代行（エスクロー利用時は必須・買い手負担）',
      detail: `行政書士による書類作成と運輸支局での移転登録を代行します。普通車は遠方前提の遠隔（出張封印・行政書士込み）${formatYen(TITLE_OPTIONS.remote.fee)}が標準、近隣で封印が不要な場合は${formatYen(cfg.transferNormal)}、軽自動車は${formatYen(cfg.transferKei)}です。`,
    },
    { title: '車庫証明の取得代行（任意・ご希望の方のみ）', detail: `ご自身で取得できない方だけ、${formatYen(cfg.garageProofFee)}で取得を代行します（申込時に追加）。` },
  ];
}

export const CUSTOMER_TASKS: RoleLine[] = [
  { title: '車庫証明の取得と本部への送付（買い手・原則お客様）', detail: '自動車保管場所証明書（車庫証明）はお客様ご自身で警察署にて取得し、BUYMO本部へ送付してください。取得できない方だけ代行（任意・有料）をご利用いただけます。軽自動車は地域により保管場所の届出が必要です（お客様）。' },
  { title: '名義変更に必要な書類のご用意・ご返送（買い手・売り手）', detail: '印鑑証明書・委任状・譲渡証明書など、BUYMOがご案内する書類をご用意のうえご返送ください。書類が揃わないと名義変更は進められません。' },
  { title: '任意保険の手配・車両の受け取り（買い手）', detail: '任意保険の切り替え・加入はお客様で行ってください。車両は引き取り、または陸送（別途有料オプション）で受け取ります。' },
];

/** 一文での注意（誤解防止） */
export const ROLES_NOTE = 'BUYMOがすべての手続きを行うわけではありません。車庫証明の取得・送付や書類のご用意はお客様に行っていただきます（車庫証明の代行は任意・有料）。';
