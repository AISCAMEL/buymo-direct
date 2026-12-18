import type { SellerClass, ShopClass } from '@/lib/shop-class';

// 第1段階モック用のサンプル（実在の店舗・車両ではない）。実データの区分判定には使わない。
export type SampleShop = {
  key: string; cls: ShopClass; name: string; prefecture: string; area: string; tagline: string; description: string; mobile: boolean;
};

export const SAMPLE_SHOPS: SampleShop[] = [
  { key: 'direct', cls: 'direct', name: 'BUYMO 本店（サンプル表示）', prefecture: '福島県', area: 'いわき市', tagline: 'BUYMOを運営するお店です', description: '店舗での買取・販売と、出張査定のご相談を受け付けています。', mobile: false },
  { key: 'franchise', cls: 'franchise', name: 'サンプル加盟店A', prefecture: '宮城県', area: '仙台市', tagline: '出張査定で伺います', description: 'BUYMOの研修を受けた加盟店です（表示確認用のサンプル）。', mobile: true },
  { key: 'franchise-b', cls: 'franchise', name: 'サンプル加盟店B', prefecture: '茨城県', area: '水戸市', tagline: '写真だけのオンライン査定もどうぞ', description: 'BUYMOの研修を受けた加盟店です（表示確認用のサンプル）。', mobile: true },
  { key: 'listing', cls: 'listing', name: 'サンプル掲載店C', prefecture: '栃木県', area: '宇都宮市', tagline: '軽自動車・コンパクトカーが中心', description: 'BUYMO Directに在庫を掲載している販売店です（表示確認用のサンプル）。', mobile: false },
  { key: 'listing-b', cls: 'listing', name: 'サンプル掲載店D', prefecture: '福島県', area: '郡山市', tagline: 'ミニバン・SUVの在庫多数', description: 'BUYMO Directに在庫を掲載している買取・販売店です（表示確認用のサンプル）。', mobile: false },
];

export function sampleShop(key: string): SampleShop | undefined {
  return SAMPLE_SHOPS.find((s) => s.key === key);
}

export type SampleSeller = { cls: SellerClass; sellerName: string; title: string; price: number; businessType?: string; invoice?: string; license?: string };

export const SAMPLE_SELLERS: SampleSeller[] = [
  { cls: 'franchise', sellerName: 'サンプル加盟店A', title: 'サンプル車両（加盟店の出品）', price: 1280000, businessType: '法人', invoice: '登録あり（サンプル）', license: 'サンプル表示' },
  { cls: 'listing', sellerName: 'サンプル掲載店C', title: 'サンプル車両（掲載店の出品）', price: 980000, businessType: '法人', invoice: '登録あり（サンプル）', license: 'サンプル表示' },
  { cls: 'direct', sellerName: 'BUYMO 本店', title: 'サンプル車両（直営の出品）', price: 1450000, businessType: '法人', invoice: '登録あり（サンプル）', license: 'サンプル表示' },
  { cls: 'user', sellerName: '個人のオーナー', title: 'サンプル車両（個人の出品）', price: 690000 },
];
