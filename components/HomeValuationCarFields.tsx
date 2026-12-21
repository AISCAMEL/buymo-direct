'use client';

import { useState } from 'react';
import { CarPicker, type CarPick } from '@/components/CarPicker';

// トップページの買取査定フォーム（GET /listings/valuation?maker=&model=&year=）のメーカー・車名。
// 査定ページ本体・チャット査定と同じ車種カタログ（lib/car-catalog.ts）・同じ選び方（メーカー → 車名の一覧、一覧にない車名は自由入力）。
export function HomeValuationCarFields() {
  const [pick, setPick] = useState<CarPick>({ maker: '', model: '', otherModel: false });
  return (
    <div className="sm:col-span-2" data-home-car-fields>
      <CarPicker value={pick} onChange={setPick} search={false} required={false}
        names={{ maker: 'maker', model: 'model' }} labelClassName="mb-1 block text-xs font-bold" />
    </div>
  );
}
