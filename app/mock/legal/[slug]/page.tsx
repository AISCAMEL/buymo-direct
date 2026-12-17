import Link from 'next/link';
import { notFound } from 'next/navigation';
import { OpsFrame } from '@/components/OpsMock';
import { Markdown } from '@/lib/ops/md';
import { legalSlugs, readLegal } from '@/lib/ops/legal-docs';

export const dynamicParams = false;
export const generateStaticParams = () => legalSlugs().map((slug) => ({ slug }));
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const d = readLegal((await params).slug);
  return { title: `${d?.title ?? ''}｜BUYMO（法務確認前）`, robots: { index: false, follow: false } };
}

export default async function LegalDoc({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = readLegal(slug);
  if (!doc) notFound();
  const slugs = legalSlugs();
  const i = slugs.indexOf(slug);
  return (
    <OpsFrame current="/mock/legal" title={doc.title}>
      <article className="card p-5 sm:p-7" data-legal-doc={slug}><Markdown source={doc.body.replace(/^#\s+.*\n/, '')} /></article>
      <nav className="flex flex-wrap justify-between gap-2 text-sm font-bold">
        {i > 0 ? <Link href={`/mock/legal/${slugs[i - 1]}`} className="btn-outline">← {slugs[i - 1]}</Link> : <span />}
        <Link href="/mock/legal" className="btn-mustard">目次</Link>
        {i < slugs.length - 1 ? <Link href={`/mock/legal/${slugs[i + 1]}`} className="btn-outline">{slugs[i + 1]} →</Link> : <span />}
      </nav>
    </OpsFrame>
  );
}
