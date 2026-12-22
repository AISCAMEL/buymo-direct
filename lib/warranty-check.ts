// 取引に保存する故障保証の金額が、料金表にある金額かをサーバー側で確かめる（ブラウザから届く金額をそのまま使わない）。
import { applyWarrantyAdjust } from '@/lib/pricing-config';
import { isImportMaker } from '@/lib/warranty';
import { DISPLACEMENTS, WARRANTY_PLANS, WARRANTY_CUSTOMER_MARKUP_EXCL, domesticWarrantyFee } from '@/lib/warranty-domestic';
import {
  IMPORT_CLASSES, IMPORT_DISPLACEMENTS, WARRANTY_IMPORT_CUSTOMER_MARKUP_EXCL, importWarrantyFee, isImportWarrantyIneligible,
} from '@/lib/warranty-import';

const TAX = 1.1;

export type WarrantyVehicle = { year?: number | null; mileageKm?: number | null; maker?: string | null; bodyType?: string | null };

/** この車で選べる保証料（税込）の一覧。対象外の車は空。components/WarrantyPicker.tsx と同じ計算。 */
export function warrantyFeesFor(v: WarrantyVehicle, adjustPercent = 0): Set<number> {
  const out = new Set<number>();
  const add = (excl: number | null, markup: number) => {
    if (excl != null) out.add(applyWarrantyAdjust(Math.round((excl + markup) * TAX), adjustPercent));
  };
  if (isImportMaker(v.maker)) {
    if (isImportWarrantyIneligible(v.maker)) return out;
    for (const cls of IMPORT_CLASSES)
      for (const d of IMPORT_DISPLACEMENTS)
        for (const m of [6, 12]) add(importWarrantyFee(cls, d.key, v.year, v.mileageKm, m), WARRANTY_IMPORT_CUSTOMER_MARKUP_EXCL);
    return out;
  }
  const isKei = !!v.bodyType && v.bodyType.includes('軽');
  for (const d of DISPLACEMENTS) {
    if (isKei && d.key !== 'kei') continue;
    for (const p of WARRANTY_PLANS)
      for (const m of [12, 24]) add(domesticWarrantyFee(d.key, v.year, v.mileageKm, p.key, m), WARRANTY_CUSTOMER_MARKUP_EXCL);
  }
  return out;
}
