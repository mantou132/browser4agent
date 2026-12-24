import { languages, localizePath } from '$gemkit/i18n';
import { SITE_ORIGIN } from '../lib/extension-store';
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
  const urls: string[] = [];

  for (const lang of languages) {
    urls.push(`${SITE_ORIGIN}${localizePath(lang, '/')}`);
    urls.push(`${SITE_ORIGIN}${localizePath(lang, '/compare')}`);
    urls.push(`${SITE_ORIGIN}${localizePath(lang, '/market')}`);
    for (const ts of toolsets) {
      urls.push(`${SITE_ORIGIN}${localizePath(lang, `/market/${encodeURIComponent(ts.name)}`)}`);
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((loc) => `  <url><loc>${escapeXml(loc)}</loc></url>`).join('\n')}
</urlset>
`;

  return new Response(xml, {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=3600',
      'vercel-cdn-cache-control': 's-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
