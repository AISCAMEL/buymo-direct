import type { ReactNode } from 'react';

export const metadata = {
  title: 'お問い合わせ',
  description: 'BUYMO ダイレクトへのお問い合わせはこちら。サービス・加盟・取引に関するご相談を承ります。',
  alternates: { canonical: '/contact' },
};

export default function ContactLayout({ children }: { children: ReactNode }) {
  return children;
}
