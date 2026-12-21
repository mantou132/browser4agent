import { SITE_ORIGIN } from '../lib/constants';
import { fetchToolsetList } from '../lib/market';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export async function GET() {
  const toolsets = await fetchToolsetList();
  const urls = [
    `${SITE_ORIGIN}/`,
    `${SITE_ORIGIN}/install`,
    `${SITE_ORIGIN}/market`,
    ...toolsets.map((ts) => `${SITE_ORIGIN}/market/${encodeURIComponent(ts.name)}`),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((loc) => `  <url><loc>${escapeXml(loc)}</loc></url>`).join('\n')}
</urlset>
`;

  return new Response(xml, {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
}
