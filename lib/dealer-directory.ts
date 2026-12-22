// 全国の加盟店ページ用の定義。クライアント/サーバー両用。

export const CONSULT_TOPICS = ['買取査定（いくらで売れる？）', '出張査定の予約', 'オンライン査定（写真で査定）', '車の売り方の相談', 'その他'] as const;

/** 地方ごとの都道府県（表示順） */
export const REGIONS: { name: string; prefs: string[] }[] = [
  { name: '北海道・東北', prefs: ['北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県'] },
  { name: '関東', prefs: ['茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県'] },
  { name: '中部', prefs: ['新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県', '静岡県', '愛知県'] },
  { name: '近畿', prefs: ['三重県', '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県'] },
  { name: '中国・四国', prefs: ['鳥取県', '島根県', '岡山県', '広島県', '山口県', '徳島県', '香川県', '愛媛県', '高知県'] },
  { name: '九州・沖縄', prefs: ['福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県'] },
];

export function regionOf(pref: string | null | undefined): string | null {
  if (!pref) return null;
  return REGIONS.find((r) => r.prefs.includes(pref))?.name ?? null;
}

export function dealerEmptyMessage(prefecture?: string, region?: string): string {
  if (prefecture) return `${prefecture}の掲載店・加盟店は、まだありません。`;
  if (region) return `${region}の掲載店・加盟店は、まだありません。`;
  return '現在、掲載店・加盟店はありません。';
}

export function filterDealersByArea<T extends { prefecture: string | null }>(rows: T[], prefecture?: string, region?: string): T[] {
  return rows.filter((dealer) => {
    if (prefecture) return dealer.prefecture === prefecture;
    if (region) return regionOf(dealer.prefecture) === region;
    return true;
  });
}

/** 加盟店を地方 → 都道府県の順に並べてグループ化（都道府県が未設定の店は「その他」） */
export function groupByRegion<T extends { prefecture: string | null }>(rows: T[]): { region: string; items: T[] }[] {
  const order = REGIONS.flatMap((r) => r.prefs);
  const sorted = [...rows].sort((a, b) => {
    const ia = a.prefecture ? order.indexOf(a.prefecture) : 999;
    const ib = b.prefecture ? order.indexOf(b.prefecture) : 999;
    return (ia < 0 ? 998 : ia) - (ib < 0 ? 998 : ib);
  });
  const out: { region: string; items: T[] }[] = [];
  for (const row of sorted) {
    const region = regionOf(row.prefecture) ?? 'その他';
    const g = out.find((x) => x.region === region);
    if (g) g.items.push(row);
    else out.push({ region, items: [row] });
  }
  return out;
}
