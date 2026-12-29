import type { ReactNode } from 'react';

// ページ本体がクライアントコンポーネントで metadata を持てないため、ここで指定する。
export const metadata = {
  title: '無料の買取査定｜約3分の入力で買取価格をご提示',
  description: 'メーカー・車種・年式などを約3分入力するだけ。プロが買取価格をご提示します。査定は無料です。',
  alternates: { canonical: '/listings/valuation' },
};

export default function ValuationLayout({ children }: { children: ReactNode }) {
  return children;
}
