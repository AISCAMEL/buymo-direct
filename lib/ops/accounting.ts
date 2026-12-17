// 車両ごとの会計集計（Preview のモック用・会計ソフトの代わりではない）。
// 仕入・販売・経費・入出金から、粗利・月次/年次・未入金/未払い・在庫日数・CSVを出す。
// 本番のDBにはまだつないでいない。つなぐときは VehicleRecord を在庫・取引テーブルから作る。

export type Channel = 'direct' | 'auction' | 'retail' | 'wholesale' | 'shop';
export const CHANNEL_LABEL: Record<Channel, string> = { direct: 'BUYMO Direct', auction: 'オークション', retail: '店頭販売', wholesale: '業者卸', shop: '掲載店・加盟店へ' };

export type CostKey = 'platformFee' | 'transport' | 'title' | 'repair' | 'auctionFee' | 'other';
export const COST_LABEL: Record<CostKey, string> = { platformFee: '手数料', transport: '陸送費', title: '名義変更費用', repair: '整備・修理', auctionFee: '出品料', other: 'その他' };

export type VehicleRecord = {
  id: string;
  name: string;
  vin?: string;
  acquiredAt: string; // 仕入日 YYYY-MM-DD
  purchasePrice: number; // 仕入額（買取額）
  purchasePaidAt?: string; // お客様への支払日（未払いなら空）
  channel?: Channel; // 出品先
  listedAt?: string;
  soldAt?: string; // 販売日
  salePrice?: number; // 販売額
  saleReceivedAt?: string; // 入金日（未入金なら空）
  costs: Partial<Record<CostKey, number>>;
  costsPaid?: boolean;
};

const yen = (n?: number) => Math.round(n ?? 0);
export const totalCosts = (v: VehicleRecord) => Object.values(v.costs).reduce<number>((a, b) => a + yen(b), 0);
export const grossProfit = (v: VehicleRecord) => (v.salePrice == null ? null : yen(v.salePrice) - yen(v.purchasePrice) - totalCosts(v));

const day = (s: string) => new Date(`${s}T00:00:00+09:00`).getTime();
export function daysInStock(v: VehicleRecord, today: string): number {
  return Math.max(0, Math.round(((v.soldAt ? day(v.soldAt) : day(today)) - day(v.acquiredAt)) / 86_400_000));
}

export type PeriodSummary = {
  period: string; bought: number; purchaseTotal: number; sold: number; salesTotal: number; costTotal: number; grossProfit: number; marginRate: number | null; avgDaysToSell: number | null;
};

function summarize(period: string, list: VehicleRecord[], sold: VehicleRecord[]): PeriodSummary {
  const salesTotal = sold.reduce((a, v) => a + yen(v.salePrice), 0);
  const gp = sold.reduce((a, v) => a + (grossProfit(v) ?? 0), 0);
  const days = sold.map((v) => daysInStock(v, v.soldAt!));
  return {
    period,
    bought: list.length,
    purchaseTotal: list.reduce((a, v) => a + yen(v.purchasePrice), 0),
    sold: sold.length,
    salesTotal,
    costTotal: sold.reduce((a, v) => a + totalCosts(v), 0),
    grossProfit: gp,
    marginRate: salesTotal ? Math.round((gp / salesTotal) * 1000) / 10 : null,
    avgDaysToSell: days.length ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : null,
  };
}

/** 月次（仕入は仕入月、販売・粗利は販売月で数える） */
export function monthly(records: VehicleRecord[], year: number): PeriodSummary[] {
  return Array.from({ length: 12 }, (_, i) => {
    const ym = `${year}-${String(i + 1).padStart(2, '0')}`;
    return summarize(ym, records.filter((v) => v.acquiredAt.startsWith(ym)), records.filter((v) => v.soldAt?.startsWith(ym)));
  });
}
export function yearly(records: VehicleRecord[], year: number): PeriodSummary {
  const y = String(year);
  return summarize(y, records.filter((v) => v.acquiredAt.startsWith(y)), records.filter((v) => v.soldAt?.startsWith(y)));
}

/** 未入金（売ったがまだ入っていない）・未払い（買ったがまだ払っていない・経費未払い） */
export function outstanding(records: VehicleRecord[]) {
  const receivables = records.filter((v) => v.soldAt && !v.saleReceivedAt).map((v) => ({ id: v.id, name: v.name, amount: yen(v.salePrice), since: v.soldAt! }));
  const payables = [
    ...records.filter((v) => !v.purchasePaidAt).map((v) => ({ id: v.id, name: v.name, kind: '買取代金', amount: yen(v.purchasePrice), since: v.acquiredAt })),
    ...records.filter((v) => !v.costsPaid && totalCosts(v) > 0).map((v) => ({ id: v.id, name: v.name, kind: '経費', amount: totalCosts(v), since: v.acquiredAt })),
  ];
  return { receivables, payables, receivableTotal: receivables.reduce((a, r) => a + r.amount, 0), payableTotal: payables.reduce((a, r) => a + r.amount, 0) };
}

/** 在庫（未販売）の一覧と在庫日数、回転（年間販売台数 ÷ 平均在庫台数の簡易版） */
export function stock(records: VehicleRecord[], today: string) {
  const inStock = records.filter((v) => !v.soldAt).map((v) => ({ ...v, days: daysInStock(v, today) })).sort((a, b) => b.days - a.days);
  const soldCount = records.filter((v) => v.soldAt).length;
  const turnover = inStock.length ? Math.round((soldCount / inStock.length) * 10) / 10 : null;
  return { inStock, stockValue: inStock.reduce((a, v) => a + yen(v.purchasePrice) + totalCosts(v), 0), turnover, over60: inStock.filter((v) => v.days > 60).length };
}

/** CSV（会計ソフトの取込み用の汎用形式：取引日,区分,勘定科目,金額,取引先・車両,摘要） */
export function toJournalCsv(records: VehicleRecord[]): string {
  const rows: (string | number)[][] = [['取引日', '区分', '勘定科目（案）', '金額', '車両', '摘要']];
  for (const v of records) {
    rows.push([v.acquiredAt, '仕入', '仕入高', yen(v.purchasePrice), v.name, `買取 ${v.id}${v.vin ? ` 車台番号${v.vin}` : ''}`]);
    for (const [k, amt] of Object.entries(v.costs)) if (amt) rows.push([v.acquiredAt, '経費', k === 'platformFee' || k === 'auctionFee' ? '支払手数料' : k === 'transport' ? '荷造運賃' : k === 'repair' ? '修繕費' : '租税公課・その他', yen(amt), v.name, COST_LABEL[k as CostKey]]);
    if (v.soldAt && v.salePrice != null) rows.push([v.soldAt, '売上', '売上高', yen(v.salePrice), v.name, `販売 ${v.channel ? CHANNEL_LABEL[v.channel] : ''}`]);
  }
  const esc = (c: string | number) => { const s = String(c); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return rows.map((r) => r.map(esc).join(',')).join('\r\n');
}

/** 見本データ（モック用・実在の取引ではない） */
export const SAMPLE_RECORDS: VehicleRecord[] = [
  { id: 'S-01', name: 'サンプル 軽自動車A', acquiredAt: '2026-10-03', purchasePrice: 420_000, purchasePaidAt: '2026-10-10', channel: 'direct', listedAt: '2026-10-12', soldAt: '2026-11-02', salePrice: 560_000, saleReceivedAt: '2026-11-05', costs: { transport: 18_000, title: 12_000, platformFee: 16_800 }, costsPaid: true },
  { id: 'S-02', name: 'サンプル ミニバンB', acquiredAt: '2026-10-15', purchasePrice: 980_000, purchasePaidAt: '2026-10-22', channel: 'auction', soldAt: '2026-11-08', salePrice: 1_120_000, saleReceivedAt: '2026-11-15', costs: { transport: 25_000, auctionFee: 11_000, repair: 30_000 }, costsPaid: true },
  { id: 'S-03', name: 'サンプル SUV C', acquiredAt: '2026-11-04', purchasePrice: 1_650_000, purchasePaidAt: '2026-11-12', channel: 'direct', soldAt: '2026-12-06', salePrice: 1_890_000, costs: { transport: 30_000, title: 12_000, platformFee: 56_700 }, costsPaid: false },
  { id: 'S-04', name: 'サンプル コンパクトD', acquiredAt: '2026-11-20', purchasePrice: 360_000, purchasePaidAt: '2026-11-27', channel: 'direct', listedAt: '2026-11-28', costs: { transport: 15_000 }, costsPaid: true },
  { id: 'S-05', name: 'サンプル 軽トラE', acquiredAt: '2026-09-10', purchasePrice: 280_000, purchasePaidAt: '2026-09-15', channel: 'wholesale', costs: { transport: 12_000 }, costsPaid: true },
  { id: 'S-06', name: 'サンプル セダンF', acquiredAt: '2026-12-10', purchasePrice: 520_000, costs: {}, costsPaid: true },
];
