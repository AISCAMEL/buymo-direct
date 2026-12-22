import { SITE_BASE } from '@/lib/seo';
export function GET() {
  const BASE = SITE_BASE;
  const txt = `User-agent: *
Allow: /
Disallow: /admin/
Disallow: /api/
Disallow: /dashboard/
Disallow: /escrow/
Disallow: /messages/
Disallow: /dealer/
Disallow: /demo/
Disallow: /contracts/
Disallow: /deal/
Disallow: /mail-stop/

Sitemap: ${BASE}/sitemap.xml`;

  return new Response(txt, {
    headers: { 'Content-Type': 'text/plain' },
  });
}
