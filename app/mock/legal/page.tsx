import { OpsFrame } from '@/components/OpsMock';
import { Markdown } from '@/lib/ops/md';
import { readLegal } from '@/lib/ops/legal-docs';

export const dynamic = 'force-static';
export const metadata = { title: '契約・規約の文書（法務確認前）｜BUYMO', robots: { index: false, follow: false } };

export default function LegalIndex() {
  const doc = readLegal('README')!;
  return (
    <OpsFrame current="/mock/legal" title="契約・規約・手続きの文書" lead="docs/legal/ の内容をそのまま表示しています。すべて法務最終確認前の案です。">
      <article className="card p-5 sm:p-7"><Markdown source={doc.body.replace(/^#\s+.*\n/, '')} /></article>
    </OpsFrame>
  );
}
