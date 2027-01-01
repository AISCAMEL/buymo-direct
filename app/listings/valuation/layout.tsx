import type { ReactNode } from 'react';

// ページ本体がクライアントコンポーネントで metadata を持てないため、ここで指定する。
export const metadata = {
  title: '買取価格の目安をその場で確認｜約1分・登録不要',
  description: 'メーカー・車種・年式・走行距離などを選ぶだけ、約1分で買取価格の目安が分かります。登録不要・無料。買取のほか、買いたい人へ直接売る個人売買の出品も選べます。',
  alternates: { canonical: '/listings/valuation' },
};

export default function ValuationLayout({ children }: { children: ReactNode }) {
  return children;
}
