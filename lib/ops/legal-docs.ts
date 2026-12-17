// docs/legal/*.md の一覧と読み込み（ビルド時に読む。Preview の閲覧用）
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.join(process.cwd(), 'docs', 'legal');

export function legalSlugs(): string[] {
  return fs.readdirSync(DIR).filter((f) => f.endsWith('.md') && f !== 'README.md').map((f) => f.replace(/\.md$/, '')).sort();
}

export function readLegal(slug: string): { title: string; body: string } | null {
  if (!/^[\w-]+$/.test(slug)) return null;
  const file = path.join(DIR, slug === 'README' ? 'README.md' : `${slug}.md`);
  if (!fs.existsSync(file)) return null;
  const body = fs.readFileSync(file, 'utf8');
  const title = body.match(/^#\s+(.+)$/m)?.[1] ?? slug;
  return { title, body };
}
