// 設定（料金単価・上限・税率・契約書の版・電子契約サービス・勘定科目）。管理画面の「設定」で変える。
// 未確定のものは null または「未確定」の印のまま。ここで金額を決めない。
import type { Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  inquiry_unit_price: null,
  monthly_cap: null,
  duplicate_days: 30,
  tax_rate: 0.1,
  contract_template_version: 'draft-未確定',
  contract_provider: 'manual',
  accounts: { receivable: '売掛金', revenue: '売上高', tax: '仮受消費税等' },
};

const nn = (v: unknown, max: number): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[,，円\s]/g, ''));
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n) : null;
};

/** 保存されている値を検証して既定と合わせる（壊れた値は既定に戻す。null は未確定のまま残す） */
export function mergeSettings(raw: Partial<Settings> | null | undefined): Settings {
  const r = raw ?? {};
  const rate = typeof r.tax_rate === 'number' && r.tax_rate >= 0 && r.tax_rate < 1 ? r.tax_rate : DEFAULT_SETTINGS.tax_rate;
  const days = typeof r.duplicate_days === 'number' && r.duplicate_days >= 0 && r.duplicate_days <= 365 ? Math.round(r.duplicate_days) : DEFAULT_SETTINGS.duplicate_days;
  const acc = r.accounts ?? DEFAULT_SETTINGS.accounts;
  const s = (v: unknown, d: string) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 40) : d);
  return {
    inquiry_unit_price: 'inquiry_unit_price' in r ? nn(r.inquiry_unit_price, 1_000_000) : DEFAULT_SETTINGS.inquiry_unit_price,
    monthly_cap: 'monthly_cap' in r ? nn(r.monthly_cap, 100_000) : DEFAULT_SETTINGS.monthly_cap,
    duplicate_days: days,
    tax_rate: rate,
    contract_template_version: s(r.contract_template_version, DEFAULT_SETTINGS.contract_template_version),
    contract_provider: s(r.contract_provider, DEFAULT_SETTINGS.contract_provider),
    accounts: { receivable: s(acc.receivable, '売掛金'), revenue: s(acc.revenue, '売上高'), tax: s(acc.tax, '仮受消費税等') },
  };
}

/** 画面のフォームの値から設定を作る（空欄＝未確定） */
export function settingsFromForm(f: Record<string, string>, before: Settings): Settings {
  return mergeSettings({
    ...before,
    inquiry_unit_price: f.inquiry_unit_price === undefined ? before.inquiry_unit_price : nn(f.inquiry_unit_price, 1_000_000),
    monthly_cap: f.monthly_cap === undefined ? before.monthly_cap : nn(f.monthly_cap, 100_000),
    duplicate_days: f.duplicate_days === undefined ? before.duplicate_days : Number(f.duplicate_days),
    tax_rate: f.tax_rate_pct === undefined ? before.tax_rate : Number(f.tax_rate_pct) / 100,
    contract_template_version: f.contract_template_version ?? before.contract_template_version,
    contract_provider: f.contract_provider ?? before.contract_provider,
    accounts: { receivable: f.acc_receivable ?? before.accounts.receivable, revenue: f.acc_revenue ?? before.accounts.revenue, tax: f.acc_tax ?? before.accounts.tax },
  });
}

/** 未確定の項目（画面と報告で一覧にする） */
export function undecided(s: Settings): { key: string; label: string; note: string }[] {
  const out: { key: string; label: string; note: string }[] = [];
  if (s.inquiry_unit_price == null) out.push({ key: 'inquiry_unit_price', label: '問い合わせ1件の単価', note: '未確定。決まるまで台帳の金額は「未確定」で記録し、請求・仕訳に出さない' });
  if (s.monthly_cap == null) out.push({ key: 'monthly_cap', label: '月の課金上限', note: '未確定（上限なしとして扱う）' });
  if (/未確定|draft/.test(s.contract_template_version)) out.push({ key: 'contract_template_version', label: '契約書の文面', note: '法務の最終確認前。版の名前だけ記録' });
  if (s.contract_provider === 'manual') out.push({ key: 'contract_provider', label: '電子契約サービス', note: '未選定。署名済み書面をアップロードして記録する方式で運用' });
  out.push({ key: 'accounts', label: '仕訳の勘定科目', note: '税理士の確認前の案' });
  out.push({
    key: 'franchise_fees',
    label: '加盟店の費用（出品料・成約手数料）',
    note: '出品料・成約手数料は別途（金額・率は未指定）のため、台帳・請求には含めない。なお加盟金 550,000円（税別）・保証金 100,000円（税込）・月額 55,000円（税別・システム利用料22,000円を含む）は確定済みで、料金設定（/admin/settings）で管理する（この台帳は問い合わせ課金専用のため、加盟店の費用は記録しない）',
  });
  return out;
}

/**
 * 通知の送信モード。live は実際に送る／test は送らずに記録だけ。
 * - 本番（VERCEL_ENV=production）：既定で live。止めたいときだけ OPS_NOTIFY_MODE=test（または off）を設定する
 * - Preview・開発環境：OPS_NOTIFY_MODE の値に関係なく必ず test
 */
export function notifyMode(env: Record<string, string | undefined> = typeof process !== 'undefined' ? process.env : {}): 'test' | 'live' {
  if (env.VERCEL_ENV !== 'production') return 'test';
  const v = (env.OPS_NOTIFY_MODE ?? '').trim().toLowerCase();
  return v === '' || v === 'live' ? 'live' : 'test';
}
